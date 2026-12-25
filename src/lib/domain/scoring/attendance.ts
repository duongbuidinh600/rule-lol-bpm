import { toCents } from "../points";
import type { Match, SessionStanding } from "../types";

const COEFFICIENT = 10;
export const ATTENDANCE_RULE = `Phạt thiếu trận ×${COEFFICIENT}`;

type Closing = Pick<Match, "date" | "scoringRule">;

export function usesAttendance(closing: Closing): boolean {
  return closing.date >= "2026-12-25" || closing.scoringRule.includes(ATTENDANCE_RULE);
}

/** Count regulars before rounding the reference, including anyone exactly at 80%. */
export function referenceGames(games: number[], total: number): number {
  const regulars = games.filter(n => n * 5 >= total * 4);
  if (!regulars.length) return 0;
  return Math.round(regulars.reduce((sum, n) => sum + n, 0) / regulars.length);
}

export function attendancePenalty(games: number, reference: number): number {
  if (games >= reference || !reference) return 0;
  // Round the deduction once, in cents, without rounding the shortfall ratio.
  return Math.round(100 * COEFFICIENT * (reference - games) ** 2 / reference ** 2) / 100;
}

/** Rebuild the derived figures from the raw score, including when reading Postgres. */
export function withAttendance(rows: SessionStanding[], closing: Closing): SessionStanding[] {
  if (!rows.length || !usesAttendance(closing)) return rows;
  // Every finalized 5v5 contributes ten appearances. Sequence numbers can have gaps.
  const total = rows.reduce((sum, row) => sum + (row.games ?? 0), 0) / 10;
  const invalid = rows.some(r =>
    r.games == null || r.games < 0 || r.games > total ||
    !Number.isInteger(r.games) || r.score == null,
  );
  if (!Number.isInteger(total) || !total || invalid) {
    throw new Error("Thiếu hoặc sai số trận khi tính điểm BXH");
  }
  const reference = referenceGames(rows.map(r => r.games!), total);
  return rows.map(row => {
    const penalty = attendancePenalty(row.games!, reference);
    const finalScore = (toCents(row.score!) - toCents(penalty)) / 100;
    return { ...row, attendance: { reference, penalty, finalScore } };
  });
}

export function rankingScore(row: SessionStanding): number {
  return row.attendance?.finalScore ?? row.score!;
}
