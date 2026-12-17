import { describe, expect, it } from "vitest";
import { matchup } from "@/lib/domain/matchup";

describe("matchup adjustment rules", () => {
  it("returns 0 when either player lacks an Official Rank", () => {
    expect(matchup(undefined, { rank: 1, score: 5 }, "S", "B")).toBe(0);
    expect(matchup({ rank: 1, score: 5 }, undefined, "S", "B")).toBe(0);
    expect(matchup({ rank: null, score: 0 }, { rank: 5, score: 1 }, "A", "C")).toBe(0);
  });

  it("enforces exact bracket caps and symmetry across all rank gaps", () => {
    // Gap 0-2: score difference / 1.25 clamped to [-2, 2], floor -0.4, ceiling +0.4
    expect(matchup({ rank: 1, score: 2.5 }, { rank: 2, score: 1.25 }, "S", "A")).toBeCloseTo(0.2, 10);
    expect(matchup({ rank: 2, score: 1.25 }, { rank: 1, score: 2.5 }, "A", "S")).toBeCloseTo(-0.2, 10);

    // Gap 3-4: expected 1, floor -0.4, ceiling +0.2
    expect(matchup({ rank: 1, score: 5 }, { rank: 4, score: 1 }, "S+", "D")).toBeCloseTo(0.2, 10);
    expect(matchup({ rank: 4, score: 1 }, { rank: 1, score: 5 }, "D", "S+")).toBeCloseTo(-0.2, 10);
    expect(matchup({ rank: 1, score: 5 }, { rank: 4, score: 1 }, "B", "A+")).toBeCloseTo(-0.4, 10);

    // Gap 5-7: expected 2, floor -0.5, ceiling 0
    expect(matchup({ rank: 1, score: 5 }, { rank: 6, score: 0 }, "S+", "D")).toBe(0);
    expect(matchup({ rank: 6, score: 0 }, { rank: 1, score: 5 }, "D", "S+")).toBe(0);
    expect(matchup({ rank: 1, score: 5 }, { rank: 6, score: 0 }, "B", "A")).toBeCloseTo(-0.5, 10);
    expect(matchup({ rank: 6, score: 0 }, { rank: 1, score: 5 }, "A", "B")).toBeCloseTo(0.5, 10);

    // Gap >= 8: expected 3, floor -0.6, ceiling 0
    expect(matchup({ rank: 1, score: 5 }, { rank: 10, score: -2 }, "S+", "D")).toBe(0);
    expect(matchup({ rank: 1, score: 5 }, { rank: 10, score: -2 }, "B", "B")).toBeCloseTo(-0.6, 10);
    expect(matchup({ rank: 10, score: -2 }, { rank: 1, score: 5 }, "B", "B")).toBeCloseTo(0.6, 10);
  });

  it("avoids -0 on symmetric zero results and rejects invalid grades", () => {
    expect(Object.is(matchup({ rank: 10, score: -2 }, { rank: 1, score: 5 }, "D", "S+"), 0)).toBe(true);
    expect(() => matchup({ rank: 1, score: 1 }, { rank: 2, score: 1 }, "X", "A")).toThrow(
      "Hạng chữ không hợp lệ",
    );
  });
});
