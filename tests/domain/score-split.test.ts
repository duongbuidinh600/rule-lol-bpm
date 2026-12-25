import { describe, expect, it } from "vitest";
import {
  computeBalancedSplit,
  isThursday,
  precedingTuesday,
} from "@/lib/domain/score-split";
import {
  confirmationRequest,
  splitTeams,
  swapMembers,
  type LineupDraft,
} from "@/components/team-split/lineup-draft";
import type { RankedMember } from "@/lib/domain/types";

const ranked: RankedMember[] = [
  7.43, 6.83, 4.22, 2.66, 2.19, 1.19, 0.92, -2.05, -3.43, -5.65,
].map((score, i) => ({
  id: "p" + i,
  name: "Member " + i,
  rank: i + 1,
  estimated: false,
  tag: "",
  games: 6,
  score,
}));
const ids = ranked.map((m) => m.id);
const draft: LineupDraft = {
  open: true,
  step: "arrange",
  selectedIds: [...ids].reverse(),
  blueIds: ids.slice(0, 5),
  seen: { date: "2026-12-31", revision: 0 },
};

describe("Thursday score balance", () => {
  it("uses Vietnam calendar dates, including across years", () => {
    expect(isThursday("2026-12-29")).toBe(false);
    expect(isThursday("2026-12-31")).toBe(true);
    expect(precedingTuesday("2026-01-01")).toBe("2025-12-30");
  });

  it("finds the closest partition without forcing 1 and 10 together", () => {
    const split = computeBalancedSplit(ranked)!;
    expect(split.blueSlots).toEqual([1, 3, 7, 8, 9]);
    expect(split.balance).toMatchObject({
      blueTotal: 7.09,
      redTotal: 7.22,
      gap: 0.13,
    });
    expect(split.balance.players.map((p) => p.slot)).toEqual([
      ...split.blueSlots,
      ...split.redSlots,
    ]);
    const tuesday = [...split.blue, ...split.red].map((m) => m.id);
    expect(computeBalancedSplit(ranked, tuesday)?.balance.gap).toBe(0.13);
  });

  it("checks exactly 126 splits and breaks score ties by returning pairs only", () => {
    const zero = ranked.map((m) => ({ ...m, score: 0 }));
    const tied = computeBalancedSplit(zero, ids)!;
    expect(tied.balance).toMatchObject({
      gap: 0,
      tiedSplits: 126,
      repeatedPairs: 8,
    });
    expect(computeBalancedSplit(zero)?.blueSlots).toEqual([1, 2, 3, 4, 5]);
    expect(
      computeBalancedSplit(zero, [
        ...ids.slice(0, 2),
        ...ids.slice(2).map((id) => "other" + id),
      ])?.balance.repeatedPairs,
    ).toBe(0);
    expect(splitTeams(zero, draft, ids)?.balance).toEqual(tied.balance);
  });

  it("ignores saved swaps and pick order and sends the exact scores shown", () => {
    expect(swapMembers(ranked, draft, ids[0], ids[1])).toBe(draft);
    const teams = splitTeams(ranked, draft)!;
    expect(teams.blue.map((p) => p.slot)).toEqual([1, 3, 7, 8, 9]);
    expect(confirmationRequest(ranked, draft)).toMatchObject({
      scores: teams.balance!.players.map((p) => p.score),
      blue: teams.blue.map((p) => p.id),
    });
  });

  it("requires 10 distinct Members with official scores", () => {
    for (const invalid of [
      { score: null },
      { estimated: true },
      { rank: null },
      { score: NaN },
      { id: ids[1] },
    ]) {
      expect(
        splitTeams([{ ...ranked[0], ...invalid }, ...ranked.slice(1)], draft),
      ).toBeNull();
    }
    expect(computeBalancedSplit(ranked.slice(1))).toBeNull();
  });
});
