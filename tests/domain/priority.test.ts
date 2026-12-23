import { describe, expect, it } from "vitest";
import { priorityPosition, priorityScore } from "@/lib/domain/priority";

describe("Bottom-Three Priority rules (ported legacy tests 1–3)", () => {
  it("Dùng BXH đầu buổi kể cả người nghỉ, không xét hạng dự kiến hay tự phá hòa", () => {
    const opening = new Map(
      [9, 10, 11, 12].map((rank) => [rank, { id: rank, rank }]),
    );
    expect([9, 10, 11, 12, 13].map((id) => priorityPosition(opening, id))).toEqual([
      0, 3, 2, 1, 0,
    ]);
    opening.get(10)!.rank = 9;
    expect(priorityPosition(opening, 9)).toBeNull();
    expect(priorityPosition(opening, 10)).toBeNull();
    expect(priorityPosition(opening, 11)).toBe(2);
  });

  it("Từng mức ưu tiên, theo thứ tự từ thứ ba từ cuối đến cuối bảng", () => {
    const scores = (grade: string, result: number, matchupVal: number) =>
      [3, 2, 1].map((pos) =>
        priorityScore(pos, 15 - pos, grade, {
          result,
          matchup: matchupVal,
          multiplier: 1.05,
        }),
      );
    expect(scores("S+", 0.25, 0.4)).toEqual([3.02, 3.41, 3.94]);
    expect(scores("S", 0.25, 0.4)).toEqual([2.72, 3.07, 3.54]);
    expect(scores("A+", 0.25, 0)).toEqual([1.67, 1.9, 2.13]);
    expect(scores("A", 0.25, 0)).toEqual([1.21, 1.32, 1.43]);
    expect(scores("B", -0.25, 0)).toEqual([-0.15, -0.1, 0]);
    expect(scores("C", -0.25, 0)).toEqual([-0.85, -0.75, -0.6]);
    expect(scores("D", -0.25, 0.25)).toEqual([-1.43, -1.28, -1.13]);
  });

  it("Trùng hạng 8–10 chọn cách tốt hơn, không nhân chồng", () => {
    const parts = { result: 0.25, matchup: 0, multiplier: 1.05 };
    expect(priorityScore(3, 10, "A", parts)).toBe(1.42);
    expect(priorityScore(1, 10, "S", parts)).toBe(2.91);
    expect(priorityScore(3, 10, "S+", { ...parts, matchup: 0.4 })).toBe(3.02);
    expect(priorityScore(1, 12, "B", { ...parts, multiplier: 0.8 })).toBe(0.45);
    expect(priorityScore(1, 12, "C", { ...parts, matchup: 0.6 })).toBe(0.11);
    expect(priorityScore(2, 11, "A", { ...parts, result: -0.25, matchup: -0.6 })).toBe(-0.05);
  });
});
