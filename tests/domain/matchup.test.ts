import { describe, expect, it } from "vitest";
import { matchup } from "@/lib/domain/matchup";

describe("matchup adjustment rules", () => {
  it("returns 0 when either player lacks an Official Rank", () => {
    expect(matchup(undefined, { rank: 1, score: 5 }, "S", "B", "2026-12-24")).toBe(0);
    expect(matchup({ rank: 1, score: 5 }, undefined, "S", "B", "2026-12-24")).toBe(0);
    expect(matchup({ rank: null, score: 0 }, { rank: 5, score: 1 }, "A", "C", "2026-12-24")).toBe(0);
  });

  it("preserves the original caps and symmetry before December 25", () => {
    // Gap 0-2: score difference / 1.25 clamped to [-2, 2], floor -0.4, ceiling +0.4
    expect(matchup({ rank: 1, score: 2.5 }, { rank: 2, score: 1.25 }, "S", "A", "2026-12-24")).toBeCloseTo(0.2, 10);
    expect(matchup({ rank: 2, score: 1.25 }, { rank: 1, score: 2.5 }, "A", "S", "2026-12-24")).toBeCloseTo(-0.2, 10);

    // Gap 3-4: expected 1, floor -0.4, ceiling +0.2
    expect(matchup({ rank: 1, score: 5 }, { rank: 4, score: 1 }, "S+", "D", "2026-12-24")).toBeCloseTo(0.2, 10);
    expect(matchup({ rank: 4, score: 1 }, { rank: 1, score: 5 }, "D", "S+", "2026-12-24")).toBeCloseTo(-0.2, 10);
    expect(matchup({ rank: 1, score: 5 }, { rank: 4, score: 1 }, "B", "A+", "2026-12-24")).toBeCloseTo(-0.4, 10);

    // Gap 5-7: expected 2, floor -0.5, ceiling 0
    expect(matchup({ rank: 1, score: 5 }, { rank: 6, score: 0 }, "S+", "D", "2026-12-24")).toBe(0);
    expect(matchup({ rank: 6, score: 0 }, { rank: 1, score: 5 }, "D", "S+", "2026-12-24")).toBe(0);
    expect(matchup({ rank: 1, score: 5 }, { rank: 6, score: 0 }, "B", "A", "2026-12-24")).toBeCloseTo(-0.5, 10);
    expect(matchup({ rank: 6, score: 0 }, { rank: 1, score: 5 }, "A", "B", "2026-12-24")).toBeCloseTo(0.5, 10);

    // Gap >= 8: expected 3, floor -0.6, ceiling 0
    expect(matchup({ rank: 1, score: 5 }, { rank: 10, score: -2 }, "S+", "D", "2026-12-24")).toBe(0);
    expect(matchup({ rank: 1, score: 5 }, { rank: 10, score: -2 }, "B", "B", "2026-12-24")).toBeCloseTo(-0.6, 10);
    expect(matchup({ rank: 10, score: -2 }, { rank: 1, score: 5 }, "B", "B", "2026-12-24")).toBeCloseTo(0.6, 10);
  });

  it("avoids -0 on symmetric zero results and rejects invalid grades", () => {
    expect(Object.is(matchup({ rank: 10, score: -2 }, { rank: 1, score: 5 }, "D", "S+", "2026-12-24"), 0)).toBe(true);
    expect(() => matchup({ rank: 1, score: 1 }, { rank: 2, score: 1 }, "X", "A", "2026-12-24")).toThrow(
      "Hạng chữ không hợp lệ",
    );
  });
});

describe("Top 4 matchup bonus from December 25", () => {
  const standing = (rank: number) => ({ rank, score: 10 - rank });
  const grades = ["D", "C", "B", "A", "A+", "S", "S+"];

  it("removes only bonuses in either direction, including ties and the rank 4 boundary", () => {
    for (const rank of [1, 2, 3, 4, 5]) {
      for (const opponent of [1, 2, 3, 4, 5]) {
        for (const grade of grades) {
          for (const other of grades) {
            const points = (date: string) =>
              matchup(standing(rank), standing(opponent), grade, other, date);
            const old = points("2026-12-24");
            expect(points("2026-12-25")).toBe(rank <= 4 && opponent <= 4 ? Math.min(old, 0) : old);
          }
        }
      }
    }
  });

  it("keeps the lower player's penalty even when the higher player's bonus is zero", () => {
    expect(matchup(standing(1), standing(4), "S+", "D", "2026-12-26")).toBe(0);
    expect(matchup(standing(4), standing(1), "D", "S+", "2026-12-26")).toBe(-0.2);
    expect(matchup(standing(4), undefined, "D", "S+", "2026-12-26")).toBe(0);
  });
});
