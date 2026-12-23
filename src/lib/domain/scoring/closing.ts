/* The Leaderboard after a Session: section 5 of luat-cham-diem-lol.md. */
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
  const rows = refs.map((ref) => {
    const before = opening.get(ref);
    const cents = toCents(before?.score ?? initialScores.get(ref) ?? 0);
    return { ref, before, cents, total: cents + (points.get(ref) ?? 0) };
  });
  const ordered = [...rows].sort(
    (a, b) =>
      b.total - a.total ||
      (a.before?.rank ?? Infinity) - (b.before?.rank ?? Infinity) ||
      a.ref.localeCompare(b.ref, "vi"),
  );
  return ordered.map(({ ref, before, cents, total }) => ({
    id: ref,
    name: before?.name ?? ref,
    rank: 1 + rows.filter((other) => other.total > total).length,
    rankBefore: before?.rank ?? null,
    initial: null,
    scoreBefore: cents / 100,
    score: total / 100,
    games: (before?.games ?? 0) + played(ref, session),
    pending: false,
  }));
}
