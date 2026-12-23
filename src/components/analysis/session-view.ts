import {
  audit,
  matchCommentary,
  participants,
  report,
  resolveItemSource,
  scoreExplanation,
  scoreRows,
  sessionCommentary,
  sourceFingerprint,
  type AnalysisParticipant,
  type AnalysisParticipantEntry,
} from "@/lib/domain/analysis";
import type {
  ItemSource,
  Match,
  Roster,
  SessionBuildReview,
  SessionReview,
  TeamSide,
} from "@/lib/domain/types";

export interface MatchResultView {
  id: string;
  number: number;
  winner: TeamSide | undefined;
  killsBlue: number | null;
  killsRed: number | null;
  duration: number | null;
}

export type MatchOutcome = "win" | "loss" | "unknown";

/** `unverified` means the saved score parts are too incomplete to check. */
export type AuditStatus = "match" | "mismatch" | "unverified";

export interface PersonMatchView {
  matchId: string;
  number: number;
  champion: string;
  portrait: string | undefined;
  role: string;
  duration: number | null;
  outcome: MatchOutcome;
  grade: string;
  delta: number | null;
  /** Authored by the Session Review. Null when there is none, or when it is stale. */
  commentary: { title: string; text: string } | null;
  build: (SessionBuildReview & { source: ItemSource | null }) | null;
  /** Computed from the stats, shown when there is no commentary. */
  observations: string[];
  opponentName: string | null;
  opponentChampion: string | null;
  /** Label, this person, lane opponent. */
  rows: Array<[string, string, string]>;
  audit: {
    status: AuditStatus;
    rows: Array<[string, string]>;
    explanation: string;
    scoringRule: string;
  };
  missing: string[];
}

export interface PersonView {
  /** Member ID, or the participant reference for someone who is not a Member. */
  id: string;
  name: string;
  tag: string;
  /** Participant references this person played under in the Session. */
  refs: string[];
  total: number | null;
  wins: number;
  losses: number;
  /** False when a Match lacks the parts needed to check its score. */
  scoreDataComplete: boolean;
  story: { title: string; summary: string; review: string } | null;
  matches: PersonMatchView[];
}

export interface SessionView {
  date: string;
  matches: MatchResultView[];
  /** Paragraphs of the authored Session overview. */
  overview: string[];
  people: PersonView[];
}

function outcomeOf({ match, person }: AnalysisParticipantEntry): MatchOutcome {
  if (!match.winner || !person.team) return "unknown";
  return match.winner === person.team ? "win" : "loss";
}

function auditStatus(agrees: boolean | null): AuditStatus {
  if (agrees === null) return "unverified";
  return agrees ? "match" : "mismatch";
}

/**
 * The Session Review as it may be shown. The domain already drops the commentary
 * of a changed Match; the overview speaks about the whole Session, so it stays
 * only while every reviewed Match is unchanged.
 */
export function currentReview(
  matches: Match[],
  review: SessionReview | null,
): SessionReview | null {
  if (!review) return null;
  const fingerprints = new Map(
    matches.map((match) => [match.id, sourceFingerprint(match)]),
  );
  const reviewed = Object.entries(review.reviewedMatches);
  const unchanged =
    reviewed.length > 0 &&
    reviewed.every(
      ([matchId, fingerprint]) => fingerprints.get(matchId) === fingerprint,
    );
  return unchanged ? review : { ...review, overview: undefined };
}

function toMatchView(
  entry: AnalysisParticipantEntry,
  review: SessionReview | null,
): PersonMatchView {
  const { match, person, index } = entry;
  const computed = report(match, person);
  const spoken = matchCommentary(match, person, review);
  return {
    matchId: match.id,
    number: index + 1,
    champion: person.champion,
    portrait: person.portrait,
    role: person.role,
    duration: match.duration,
    outcome: outcomeOf(entry),
    grade: person.grade,
    delta: person.delta,
    commentary: spoken ? { title: spoken.title, text: spoken.text } : null,
    build: spoken?.build
      ? { ...spoken.build, source: resolveItemSource(match, review) }
      : null,
    observations: computed.remarks,
    opponentName: computed.opponent?.name ?? null,
    opponentChampion: computed.opponent?.champion ?? null,
    rows: computed.rows,
    audit: {
      status: auditStatus(computed.audit.agrees),
      rows: scoreRows(person),
      explanation: scoreExplanation(person),
      scoringRule: match.scoringRule,
    },
    missing: computed.missing,
  };
}

function toPersonView(
  participant: AnalysisParticipant,
  review: SessionReview | null,
): PersonView {
  const { id, name, tag, total, entries } = participant;
  const outcomes = entries.map(outcomeOf);
  const story = sessionCommentary(participant, review);
  return {
    id,
    name,
    tag,
    refs: [...new Set(entries.map((e) => e.person.id))],
    total,
    wins: outcomes.filter((outcome) => outcome === "win").length,
    losses: outcomes.filter((outcome) => outcome === "loss").length,
    scoreDataComplete: entries.every(({ person }) => {
      const check = audit(person);
      return check.complete && check.performance !== null;
    }),
    story: story
      ? { title: story.title, summary: story.summary, review: story.review }
      : null,
    matches: entries.map((entry) => toMatchView(entry, review)),
  };
}

/** Everything the personal analysis page shows for one Session. */
export function buildSessionView(
  matches: Match[],
  roster: Roster,
  review: SessionReview | null,
): SessionView | null {
  if (!matches.length) return null;
  const shown = currentReview(matches, review);
  return {
    date: matches[0].date,
    matches: matches.map((game, index) => ({
      id: game.id,
      number: index + 1,
      winner: game.winner,
      killsBlue: game.kills.blue,
      killsRed: game.kills.red,
      duration: game.duration,
    })),
    overview: shown?.overview ?? [],
    people: participants(matches, roster).map((participant) =>
      toPersonView(participant, shown),
    ),
  };
}
