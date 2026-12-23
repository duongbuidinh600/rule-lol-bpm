/* From the Matches of the open Session to the next Leaderboard. */
import { renderClosedEntry } from "@/lib/domain/ledger/render";
import { parseMatchBlock } from "@/lib/domain/ledger/match-block";
import { closeStandings, tallyHistory } from "@/lib/domain/ledger/session";
import { findActiveMember } from "@/lib/domain/member-identity";
import { closingStandings } from "@/lib/domain/scoring/closing";
import { RecordingRefusal } from "@/lib/domain/scoring/refusal";
import type { SessionStanding } from "@/lib/domain/types";
import { type History, openingStandings, openSessionMatches } from "./prepare-match";

export interface InitialScore {
  /** Participant reference of someone new to the Leaderboard. */
  participant: string;
  score: number;
}

export interface PreparedClosing {
  date: string;
  /** The last Match of the Session, which carries the closing Leaderboard. */
  matchId: string;
  matchIds: string[];
  standings: SessionStanding[];
  entry: string;
}

function checkInitialScores(
  initialScores: InitialScore[],
  newcomers: Set<string>,
): Map<string, number> {
  const stray = initialScores.find(({ participant }) => !newcomers.has(participant));
  if (stray) {
    throw new RecordingRefusal(
      `${stray.participant} is not new to the Leaderboard in this Session, so an initial score cannot be set.`,
    );
  }
  return new Map(initialScores.map(({ participant, score }) => [participant, score]));
}

/** What closing the open Session would record. */
export function prepareClosing(
  history: History,
  initialScores: InitialScore[] = [],
): PreparedClosing {
  const { matches, roster, entries } = history;
  const session = openSessionMatches(matches);
  const last = session.at(-1);
  if (!last) {
    throw new RecordingRefusal("No Session is open. Record its Matches first.");
  }
  const lastEntry = entries.get(last.id);
  if (lastEntry === undefined) {
    throw new RecordingRefusal(
      `${last.id}, the last Match of this Session, came from the Markdown ledger. Close the Session there.`,
    );
  }
  const opening = openingStandings(matches);
  const newcomers = new Set(
    session.flatMap((m) => m.players.map((p) => p.id)).filter((ref) => !opening.has(ref)),
  );
  const tally = tallyHistory(matches);
  const computed = closingStandings(
    tally,
    session,
    checkInitialScores(initialScores, newcomers),
  );
  const entry = renderClosedEntry(lastEntry, computed);
  // Reads the entry back, and checks the sums on their own.
  const standings = closeStandings(tally, parseMatchBlock(entry, last.id, last.seq!));
  return {
    date: last.date,
    matchId: last.id,
    matchIds: session.map((match) => match.id),
    standings: standings.map((standing) => ({
      ...standing,
      playerId: findActiveMember(standing, roster.members)?.id ?? null,
    })),
    entry,
  };
}
