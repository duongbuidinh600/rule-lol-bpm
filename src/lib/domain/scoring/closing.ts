/* The Leaderboard after a Session: section 5 of luat-cham-diem-lol.md. */
import { rankingScore, withAttendance } from "./attendance";
import type { Tally } from "../ledger/session";
import { toCents } from "../points";
import type { Match, SessionStanding } from "../types";

function played(ref: string, session: Match[]): number {
  return session.filter((match) => match.players.some((p) => p.id === ref)).length;
}

/**
 * The closing standings of the open Session: everyone of the opening Leaderboard and
 * everyone who played. Equal scores share a rank, and keep their opening order.
 */
export function closingStandings(
  tally: Tally,
  session: Match[],
  initialScores: Map<string, number> = new Map(),
): SessionStanding[] {
  const { opening, points } = tally;
  const refs = [...new Set([...opening.keys(), ...points.keys()])];
  const raw = refs.map((ref) => {
    const before = opening.get(ref);
    const cents = toCents(before?.score ?? initialScores.get(ref) ?? 0);
    return {
      id: ref,
      name: before?.name ?? ref,
      rank: null,
      rankBefore: before?.rank ?? null,
      initial: null,
      scoreBefore: cents / 100,
      score: (cents + (points.get(ref) ?? 0)) / 100,
      games: (before?.games ?? 0) + played(ref, session),
      pending: false,
    };
  });
  const last = session.at(-1);
  return rankStandings(last ? withAttendance(raw, last) : raw);
}

export function rankStandings(rows: SessionStanding[]): SessionStanding[] {
  const ordered = [...rows].sort(
    (a, b) =>
      rankingScore(b) - rankingScore(a) ||
      (a.rankBefore ?? Infinity) - (b.rankBefore ?? Infinity) ||
      a.id.localeCompare(b.id, "vi"),
  );
  let rank = 0;
  return ordered.map((row, i) => {
    if (!i || rankingScore(row) !== rankingScore(ordered[i - 1])) rank = i + 1;
    return { ...row, rank };
  });
}
