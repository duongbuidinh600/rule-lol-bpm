import { TOP_THREE_RULE_FROM } from "./base-points";

export const RANK_GAP_FROM = "2026-12-25";
export const TOP_FOUR_RESPONSIBILITY_FROM = "2026-12-25";
const RESPONSIBILITY = [20, 15, 10, 5] as const;

function gapPercent(gap: number): number {
  if (gap >= 9) return 40;
  if (gap >= 7) return 35;
  if (gap >= 5) return 25;
  if (gap >= 3) return 15;
  return 0;
}

/** Responsibility follows each player. Only the higher rank faces a gap adjustment. */
export function rankAdjustment(
  date: string,
  rank: number | null,
  opponentRank: number | null,
  subtotal: number,
  topThreeDate = date,
): { factor: number; gap?: number } {
  if (rank == null || opponentRank == null || rank === opponentRank || subtotal === 0) {
    return { factor: 1 };
  }
  // The Dec 22/24 corrections only adjusted ranks 1–3 against opponents ranked 5+.
  const legacy = topThreeDate >= TOP_THREE_RULE_FROM && rank <= 3 && opponentRank >= 5;
  const eligible = date >= TOP_FOUR_RESPONSIBILITY_FROM || legacy;
  const responsibility = eligible ? RESPONSIBILITY[rank - 1] ?? 0 : 0;
  const gap = Math.max(0, opponentRank - rank);
  const byGap = date >= RANK_GAP_FROM ? gapPercent(gap) : 0;
  const percent = Math.max(responsibility, byGap);
  const factor = (100 - Math.sign(subtotal) * percent) / 100;
  return byGap > responsibility ? { factor, gap } : { factor };
}
