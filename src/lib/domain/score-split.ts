import { toCents } from "./points";
import { assembleSplit } from "./team-split";
import type { BalanceSnapshot, RankedMember, ReferenceSplit } from "./types";

/** The input is already a Vietnam calendar date. Avoid the viewer's timezone. */
export function isThursday(date: string): boolean {
  return new Date(date + "T00:00:00Z").getUTCDay() === 4;
}

export function precedingTuesday(thursday: string): string {
  const day = new Date(thursday + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() - 2);
  return day.toISOString().slice(0, 10);
}

export function hasOfficialScore(
  member: RankedMember,
): member is RankedMember & {
  rank: number;
  score: number;
} {
  return (
    !member.estimated && member.rank !== null && Number.isFinite(member.score)
  );
}

// Fix only the first Member's color to avoid counting a color reversal twice.
// Combinations are enumerated in Slot order, independent of selection order.
function combinations(blue = [1]): number[][] {
  if (blue.length === 5) return [blue];
  const choices: number[][] = [];
  const lastPossible = 10 - (5 - blue.length - 1);
  for (let slot = blue[blue.length - 1] + 1; slot <= lastPossible; slot++) {
    choices.push(...combinations([...blue, slot]));
  }
  return choices;
}
const partitions = combinations();

export function computeBalancedSplit(
  picked: RankedMember[],
  tuesdayIds: readonly string[] = [],
): (ReferenceSplit & { balance: BalanceSnapshot }) | null {
  if (
    picked.length !== 10 ||
    new Set(picked.map((m) => m.id)).size !== 10 ||
    !picked.every(hasOfficialScore)
  )
    return null;
  const points = picked.map((m) => toCents(m.score));
  const total = points.reduce((sum, n) => sum + n, 0);
  const previous = picked.map((m) => tuesdayIds.indexOf(m.id));
  let bestGap = Infinity;
  let bestPairs = Infinity;
  let bestBlue = 0;
  let tiedSplits = 0;
  let bestSlots = partitions[0];
  for (const slots of partitions) {
    const blue = slots.reduce((sum, slot) => sum + points[slot - 1], 0);
    const gap = Math.abs(2 * blue - total);
    if (gap > bestGap) continue;
    tiedSplits = gap === bestGap ? tiedSplits + 1 : 1;
    // Each group shares a team on both days. Count unordered pairs once.
    const groups = [0, 0, 0, 0];
    let pairs = 0;
    previous.forEach((index, i) => {
      if (index < 0) return;
      const group = (index < 5 ? 0 : 2) + Number(slots.includes(i + 1));
      pairs += groups[group]++;
    });
    if (gap === bestGap && pairs >= bestPairs) continue;
    bestGap = gap;
    bestBlue = blue;
    bestPairs = pairs;
    bestSlots = slots;
  }

  const split = assembleSplit(picked, bestSlots);
  return {
    ...split,
    balance: {
      players: [...split.blue, ...split.red].map(({ slot }) => ({
        slot,
        rank: picked[slot - 1].rank,
        score: points[slot - 1] / 100,
      })),
      blueTotal: bestBlue / 100,
      redTotal: (total - bestBlue) / 100,
      gap: bestGap / 100,
      tiedSplits,
      repeatedPairs: tuesdayIds.length === 10 ? bestPairs : null,
    },
  };
}
