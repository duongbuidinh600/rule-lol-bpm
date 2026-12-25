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
    expect(games[1].standings.slice(0, 4).map(s => s.score)).toEqual([5.57, 5.5, 5.11, 4.77]);
    const jungle = games.slice(2).map(m => m.players.find(p => p.id === "penaldo#haild")!);
    expect(jungle.map(p => p.scoreParts?.topThreeMultiplier)).toEqual([1.1, 1.1]);
    expect(jungle.map(p => p.delta)).toEqual([-2.5, -0.77]);
    expect(games[3].standings[6]).toMatchObject({
      id: "penaldo#haild", rankBefore: 2, scoreBefore: 5.5, score: 2.23,
    });
    expect(games[3].standings.map(s => s.score)).toEqual([
      8.98, 8.15, 4.22, 4.01, 3.67, 3.18, 2.23, 1.71, 0.4, 0.2, -1.83, -2.32, -8.09,
    ]);
  });

  it("rejects a missing reference instead of silently using the amended table", () => {
    const missing = ledger.replace("#### Mốc chấm riêng cho buổi 24/12/2026", "#### Khác");
    expect(() => parseLedgerMarkdown(missing)).toThrow("Thiếu mốc chấm 24/12");
  });
});
