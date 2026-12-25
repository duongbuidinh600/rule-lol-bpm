import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import { audit } from "@/lib/domain/analysis/scoring";

const ledger = readFileSync("lich-su-bang-xep-hang-lol.md", "utf8");

describe("December corrections", () => {
  it("uses the original Dec 22 ranks for scoring but the amended totals for closing", () => {
    const { matches } = parseLedgerMarkdown(ledger);
    const games = matches.filter(m => ["2026-12-22", "2026-12-24"].includes(m.date));
    expect(games.map(m => m.standings.length)).toEqual([0, 12, 0, 13]);
    expect(games.every(m => m.players.every(p => audit(p).agrees))).toBe(true);
    const [, day22, , day24] = games;
    expect(day22.standings.map(s => s.attendance?.finalScore)).toEqual([
      5.50, 4.96, 4.63, 4.49, 4.34, 3.18, 1.25, -0.43, -1.31, -3.32, -6.40, -8.09,
    ]);
    expect(day22.standings.every(s => s.attendance?.reference === 8)).toBe(true);
    const scores = (id: string) => games.slice(2).map(m => m.players.find(p => p.id === id)!);
    // Old Dec 22 ranks: HAShinichi #4 vs Đạt #11. The gap of 7 takes precedence.
    expect(scores("HAShinichi#9193").map(p => p.scoreParts?.rankGap)).toEqual([
      { places: 7, multiplier: 0.65 }, { places: 7, multiplier: 0.65 },
    ]);
    expect(scores("duongdayroyy#1838").map(p => p.matchup)).toEqual([0, 0]);
    expect(scores("duongdayroyy#1838").map(p => p.delta)).toEqual([1.29, 1.65]);
    expect(day24.standings[1]).toMatchObject({
      id: "HAShinichi#9193", rankBefore: 5, scoreBefore: 4.97, score: 6.95,
      attendance: { reference: 9, penalty: 0.12, finalScore: 6.83 },
    });
    expect(day24.standings[7]).toMatchObject({
      id: "dangcapso1bpm#4648", rankBefore: 11, scoreBefore: -0.77, score: 4.01,
      attendance: { reference: 9, penalty: 3.09, finalScore: 0.92 },
    });
    expect(day24.standings.map(s => s.attendance?.finalScore)).toEqual([
      7.43, 6.83, 4.22, 3.06, 2.66, 2.19, 1.19, 0.92, -0.91, -2.05, -3.43, -5.65, -8.21,
    ]);
  });

  it("rejects a stale attendance deduction or rank", () => {
    expect(() => parseLedgerMarkdown(ledger.replace("| -3,09 | +0,92 |", "| -3,08 | +0,92 |")))
      .toThrow("sau phạt thiếu trận");
    expect(() => parseLedgerMarkdown(ledger.replace("| 8 | 11 | dangcapso1bpm", "| 4 | 11 | dangcapso1bpm")))
      .toThrow("sau phạt thiếu trận");
  });

  it("rejects a missing reference instead of silently using the amended table", () => {
    const missing = ledger.replace("#### Mốc chấm riêng cho buổi 24/12/2026", "#### Khác");
    expect(() => parseLedgerMarkdown(missing)).toThrow("Thiếu mốc chấm 24/12");
  });
});
