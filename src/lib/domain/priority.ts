import { SCORE_LIMIT } from "./points";

export interface PriorityStandingRow<TId = string> {
  id: TId;
  rank: number | null;
}

export interface PriorityPartsInput {
  result: number | null;
  matchup: number | null;
  multiplier: number | null;
}

export interface PriorityBreakdownResult {
  base: number;
  priority: number;
  value: number;
}

// Columns: base, ranks 8–10 base, then adjustments for last (1), second last (2), and third last (3).
const PRIORITY_RULES = new Map<string, readonly [number, number, number, number, number]>([
  ["S+", [1.85, 2.1, 1.5, 1.3, 1.15]],
  ["S", [1.6, 1.85, 1.5, 1.3, 1.15]],
  ["A+", [1.2, 1.5, 1.4, 1.25, 1.1]],
  ["A", [0.8, 1.1, 1.3, 1.2, 1.1]],
  ["B", [0, 0, 0.25, 0.15, 0.1]],
  ["C", [-0.75, -0.75, 0.6, 0.75, 0.85]],
  ["D", [-1.5, -1.5, 0.75, 0.85, 0.95]],
]);

/**
 * Counts position from the bottom of the full opening Leaderboard (including absent Members),
 * starting at 1 (last), 2 (second last), 3 (third last).
 * Returns 0 if not in bottom three, or null if tied on Official Rank.
 */
export function priorityPosition<TId>(
  opening: Map<TId, PriorityStandingRow<TId>>,
  id: TId,
): 0 | 1 | 2 | 3 | null {
  const player = opening.get(id);
  if (!player || player.rank == null) return 0;
  const rows = [...opening.values()].filter(
    (row): row is { id: TId; rank: number } => row.rank != null,
  );
  const position = 1 + rows.filter((row) => row.rank > player.rank!).length;
  if (position > 3) return 0;
  // No tie-break rule has been agreed for these places.
  if (rows.some((row) => row.id !== id && row.rank === player.rank)) return null;
  return position as 1 | 2 | 3;
}

export function priorityBreakdown(
  position: number,
  rank: number,
  grade: string,
  { result, matchup, multiplier }: PriorityPartsInput,
): PriorityBreakdownResult {
  const rule = PRIORITY_RULES.get(grade);
  if (
    !(position === 1 || position === 2 || position === 3) ||
    !rule ||
    typeof result !== "number" ||
    !Number.isFinite(result) ||
    typeof matchup !== "number" ||
    !Number.isFinite(matchup) ||
    typeof multiplier !== "number" ||
    !Number.isFinite(multiplier)
  ) {
    throw new Error("Thiếu dữ liệu tính điểm ưu tiên cuối bảng");
  }

  const [base, boosted, adj1, adj2, adj3] = rule;
  const adjust = [adj1, adj2, adj3][position - 1];
  const score = (points: number) => {
    const sum = points + result + matchup;
    return sum > 0 ? sum * multiplier : sum;
  };

  const subtotal = score(base);
  let value = subtotal;
  if (grade === "B") value += adjust;
  else if (base * value > 0) value *= adjust;

  if (rank >= 8 && rank <= 10 && score(boosted) > value) {
    return { base: boosted, priority: 0, value: score(boosted) };
  }
  return { base, priority: value - subtotal, value };
}

export function priorityScore(
  position: number,
  rank: number,
  grade: string,
  parts: PriorityPartsInput,
): number {
  const { value } = priorityBreakdown(position, rank, grade, parts);
  // Round halves away from zero, including negative scores such as -1.125.
  const cents = Math.round(Math.abs(value) * 100 + 1e-9);
  return Math.max(-SCORE_LIMIT, (Math.sign(value) * cents) / 100);
}
