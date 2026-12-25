import type { Grade } from "./grades";

/** Use the match date even when recording a replay later. */
export const TOP_THREE_RULE_FROM = "2026-12-25";

const BALANCED: Record<Grade, number> = {
  "S+": 1.85, S: 1.6, "A+": 1.2, A: 0.8, B: 0, C: -0.75, D: -1.5,
};
const RANK_8_TO_10: Partial<Record<Grade, number>> = {
  "S+": 2.1, S: 1.85, "A+": 1.5, A: 1.1,
};
const TOP_THREE_PENALTIES = [0.75, 0.5, 0.25] as const;

export function basePoints(rank: number | null, grade: Grade, date: string): number {
  const base = BALANCED[grade];
  if (rank === null) return base;
  if (rank >= 8 && rank <= 10) return RANK_8_TO_10[grade] ?? base;
  if (rank >= 1 && rank <= 3 && (grade === "B" || grade === "C" || grade === "D")) {
    if (date < TOP_THREE_RULE_FROM) return grade === "B" ? base : base - 0.5;
    return base - TOP_THREE_PENALTIES[rank - 1];
  }
  return base;
}
