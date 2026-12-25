/* From the statistics of a replay to a scored Match and its ledger entry. */
import { audit } from "@/lib/domain/analysis/scoring";
import { parseMatchBlock } from "@/lib/domain/ledger/match-block";
import { renderEntry, type EntryPlayer } from "@/lib/domain/ledger/render";
import { PRIORITY_RULE_FROM, scorePlayer } from "@/lib/domain/ledger/scoring";
import { matchup } from "@/lib/domain/matchup";
import { parseObjectives, parseReplay, type ReplayParticipant } from "@/lib/domain/replay";
import { bestGraded, gradeFor } from "@/lib/domain/scoring/grades";
import { matchScore } from "@/lib/domain/scoring/match-score";
import { performanceScores } from "@/lib/domain/scoring/performance";
import { RecordingRefusal } from "@/lib/domain/scoring/refusal";
import { formatVietnamDate } from "@/lib/domain/time";
import type { Match, Roster, SessionStanding } from "@/lib/domain/types";
import { identifyParticipants, type IdentifiedParticipant, type IdentityInput } from "./identify";

export interface MatchInput extends IdentityInput {
  matchId: string;
  date: string;
  gameVersion: string;
  gameLength: number;
  participants: ReplayParticipant[];
}

export interface History {
  /** Every stored Match in the order played; player detail is not needed. */
  matches: Match[];
  roster: Roster;
  /** Ledger entries of Matches that are not in the Markdown ledger yet, by Match ID. */
  entries: Map<string, string>;
  today: string;
}

export interface PreparedMatch {
  match: Match;
  entry: string;
  /** The stored Match of the open Session that this one replaces. */
  replaces: boolean;
}

type Opening = Map<string, SessionStanding>;

export const openingStandings = (matches: Match[]): Opening =>
  new Map(
    (matches.findLast((m) => m.sessionStandings)?.standings ?? []).map((s) => [s.id, s]),
  );

/** The Matches of the Session that has no closing Leaderboard yet. */
export const openSessionMatches = (matches: Match[]): Match[] =>
  matches.slice(matches.findLastIndex((match) => match.sessionStandings) + 1);

function assertRecordable({ matchId, date }: MatchInput, history: History): void {
  const { matches, entries, today } = history;
  const open = openSessionMatches(matches);
  const day = formatVietnamDate(date);
  const stored = matches.find((match) => match.id === matchId);
  if (stored && !open.includes(stored)) {
    throw new RecordingRefusal(
      `${matchId} is already recorded, in the closed Session of ${formatVietnamDate(stored.date)}. A Match counts once. Corrections to a closed Session go through the Markdown ledger.`,
    );
  }
  if (stored && !entries.has(matchId)) {
    throw new RecordingRefusal(
      `${matchId} is already recorded from the Markdown ledger. Correct it there.`,
    );
  }
  if (date > today) throw new RecordingRefusal(`${day} is in the future.`);
  if (date < PRIORITY_RULE_FROM) {
    throw new RecordingRefusal(
      `Only the rules in force since ${formatVietnamDate(PRIORITY_RULE_FROM)} are supported.`,
    );
  }
  const others = open.filter((match) => match !== stored);
  if (others.length > 0 && others[0].date !== date) {
    throw new RecordingRefusal(
      `The Session of ${formatVietnamDate(others[0].date)} is still open. Close it before you record a Match of ${day}. If its date is wrong, remove its Matches and record them again.`,
    );
  }
  const closed = matches.findLast((match) => match.sessionStandings);
  if (closed && date <= closed.date) {
    throw new RecordingRefusal(
      `The Leaderboard is already closed up to ${formatVietnamDate(closed.date)}, so a Match of ${day} cannot be added here. It goes through the Markdown ledger.`,
    );
  }
}

function scorePeople(
  input: MatchInput,
  identities: IdentifiedParticipant[],
  opening: Opening,
): EntryPlayer[] {
  const people = parseReplay(input.participants);
  const performances = performanceScores(people, input.gameLength);
  const graded = people.map((person, i) => ({
    ...person,
    ref: identities[i].ref,
    name: identities[i].name,
    performance: performances[i],
    grade: gradeFor(person.role, performances[i]),
  }));
  return graded.map((person) => {
    const other = graded.find((o) => o.team !== person.team && o.role === person.role)!;
    // Rounded to what the ledger keeps, so that reading it back gives the same score.
    const matchupPoints = Number(
      matchup(
        opening.get(person.ref), opening.get(other.ref), person.grade, other.grade, input.date,
      ).toFixed(10),
    );
    const score = matchScore({
      ...person, date: input.date, id: person.ref, matchup: matchupPoints, opening,
      opponentRank: opening.get(other.ref)?.rank ?? null,
    });
    return { ...person, ...score, matchup: matchupPoints };
  });
}

/**
 * Reads the entry back the way the history import will. Its checks and the score audit
 * work out the points on their own, so a mistake in the calculation stops here.
 */
function readBack(
  entry: string,
  id: string,
  seq: number,
  opening: Opening,
  playerIds: Map<string, string | null>,
): Match {
  const match = parseMatchBlock(entry, id, seq);
  const players = match.players.map((parsed) => {
    const { player } = scorePlayer({ match, opening }, parsed);
    if (!audit(player).agrees) {
      throw new Error(`${id}: the score of ${player.name} does not match its parts`);
    }
    return { ...player, playerId: playerIds.get(player.id) ?? null };
  });
  return { ...match, players };
}

export function prepareMatch(input: MatchInput, history: History): PreparedMatch {
  assertRecordable(input, history);
  const { matches, roster } = history;
  const stored = matches.find((match) => match.id === input.matchId);
  const opening = openingStandings(matches);
  const known = [
    ...opening.values(),
    ...openSessionMatches(matches)
      .filter((match) => match !== stored)
      .flatMap((match) => match.players),
  ];
  const riotIds = parseReplay(input.participants).map((person) => person.riotId);
  const identities = identifyParticipants(riotIds, input, {
    members: roster.members,
    known,
  });
  const players = scorePeople(input, identities, opening);
  const borrowed = identities.flatMap((who, i) =>
    who.borrowed ? [`${who.ref} chơi ${riotIds[i]}.`] : [],
  );
  const entry = renderEntry({
    id: input.matchId,
    date: input.date,
    gameVersion: input.gameVersion,
    gameLengthMs: input.gameLength,
    players,
    objectives: parseObjectives(input.participants),
    mvp: bestGraded(players.filter((p) => p.won)).name,
    ace: bestGraded(players.filter((p) => !p.won)).name,
    notes: [
      "Ghi qua MCP từ thống kê cuối trận của replay.",
      ...borrowed,
      "Lượt tham gia hạ gục sau phút 15 của Rừng và Support được ước tính từ thống kê trước phút 15.",
    ],
  });
  const seq = stored?.seq ?? (matches.at(-1)?.seq ?? 0) + 1;
  const playerIds = new Map(identities.map((who) => [who.ref, who.playerId]));
  return {
    match: readBack(entry, input.matchId, seq, opening, playerIds),
    entry,
    replaces: Boolean(stored),
  };
}
