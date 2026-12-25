import { TOP_THREE_RULE_FROM } from "./base-points";

const ADJUSTMENT_PERCENT = [20, 15, 10] as const;

/** Both ranks are official opening ranks. Role multipliers never change the sign. */
export function topThreeMultiplier(
  date: string,
  rank: number | null,
  opponentRank: number | null,
  subtotal: number,
): number {
  if (date < TOP_THREE_RULE_FROM || rank == null || opponentRank == null || opponentRank < 5) {
    return 1;
  }
  const percent = ADJUSTMENT_PERCENT[rank - 1];
  if (percent == null || subtotal === 0) return 1;
  return (100 - Math.sign(subtotal) * percent) / 100;
}
