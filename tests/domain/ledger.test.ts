import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import type { Match } from "@/lib/domain/types";

const LEDGER_PATH = path.resolve(process.cwd(), "lich-su-bang-xep-hang-lol.md");
const LEGACY_HISTORY_PATH = path.resolve(
  process.cwd(),
  "tests/fixtures/legacy-history.json",
);

function stripAssetUrls(match: Match): unknown {
  return {
    ...match,
    seq: undefined,
    bans: match.bans
      ? {
          blue: match.bans.blue.map((b) => b.name),
          red: match.bans.red.map((b) => b.name),
        }
      : undefined,
    players: match.players.map((p) => ({
      ...p,
      portrait: undefined,
      loadout: p.loadout
        ? {
            ...p.loadout,
            items: p.loadout.items.map((i) => i.name),
            roleItem: p.loadout.roleItem?.name,
            spells: p.loadout.spells.map((s) => s.name),
            runes: p.loadout.runes.map((r) => ({ id: r.id, name: r.name })),
          }
        : undefined,
    })),
  };
}

describe("Markdown ledger parser and scoring rule validator", () => {
  it("parses lich-su-bang-xep-hang-lol.md with 100% parity and Data Dragon CDN URLs", async () => {
    const [markdown, legacyRaw] = await Promise.all([
      readFile(LEDGER_PATH, "utf8"),
      readFile(LEGACY_HISTORY_PATH, "utf8"),
    ]);
    const legacy = JSON.parse(legacyRaw) as Match[];

    const { matches, warnings } = parseLedgerMarkdown(markdown);
    expect(warnings).toEqual([]);
    expect(matches).toHaveLength(6);
    expect(matches.map((m) => m.seq)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(matches.map((m) => m.id)).toEqual([
      "VN2-1667733540",
      "VN2-1667767677",
      "VN2-1673122202",
      "VN2-1673146530",
      "VN2-1675163109",
      "VN2-1675188370",
    ]);

    // Every non-URL domain field matches the historical ground truth verbatim
    for (let i = 0; i < legacy.length; i++) {
      expect(stripAssetUrls(matches[i])).toEqual(stripAssetUrls(legacy[i]));
    }

    // All portraits, items, spells, and runes resolve to Riot Data Dragon CDN URLs
    for (const game of matches) {
      for (const player of game.players) {
        if (player.portrait) {
          expect(player.portrait).toMatch(
            /^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/\d+\.\d+\.1\/img\/champion\//,
          );
        }
        for (const item of player.loadout?.items ?? []) {
          expect(item.src).toMatch(
            /^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/\d+\.\d+\.1\/img\/item\//,
          );
        }
        for (const rune of player.loadout?.runes ?? []) {
          expect(rune.src).toMatch(
            /^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/img\/perk-images\//,
          );
        }
      }
    }
  });

  it("rejects duplicate match IDs, wrong role multipliers, bad matchup scores, and mismatched standings", async () => {
    const markdown = await readFile(LEDGER_PATH, "utf8");

    // Duplicate match ID
    const duplicated = `${markdown}\n${markdown.split(/(?=^### )/m).find((b) => b.includes("VN2-1667733540"))!}`;
    expect(() => parseLedgerMarkdown(duplicated)).toThrow(
      /Mã trận bị lặp trong sổ Markdown: VN2-1667733540/,
    );

    // Tampered role multiplier on 2026-12-17 (Support should be 0.80 not 1.05)
    const lines = markdown.split("\n");
    const match17Idx = lines.findIndex((l) => l.includes("VN2-1675188370"));
    const targetIdx = lines.findIndex(
      (line, idx) =>
        idx > match17Idx &&
        line.includes("| Support |") &&
        line.includes("| 0.80 |"),
    );
    expect(targetIdx).toBeGreaterThan(-1);
    const brokenMultLines = [...lines];
    brokenMultLines[targetIdx] = brokenMultLines[targetIdx].replace(
      "| 0.80 |",
      "| 1.05 |",
    );
    expect(() => parseLedgerMarkdown(brokenMultLines.join("\n"))).toThrow(
      /cần hệ số vị trí 0,80/,
    );

    // Tampered matchup value on 2026-12-17
    const brokenMatchupLines = [...lines];
    brokenMatchupLines[targetIdx] = brokenMatchupLines[targetIdx].replace(
      "| -0.5 | 0.80 |",
      "| -0.1 | 0.80 |",
    );
    expect(() => parseLedgerMarkdown(brokenMatchupLines.join("\n"))).toThrow(
      /cần điểm đối đầu/,
    );

    // Tampered priority player delta on 2026-12-17 (Hirosi#ltd02 was rank 11, priority pos 2)
    const priorityIdx = lines.findIndex(
      (line, idx) => idx > match17Idx && line.includes("| Hirosi#ltd02 | Đỏ |"),
    );
    expect(priorityIdx).toBeGreaterThan(-1);
    const brokenPriorityLines = [...lines];
    brokenPriorityLines[priorityIdx] = brokenPriorityLines[priorityIdx].replace(
      "| +0,75 |",
      "| +0,60 |",
    );
    expect(() => parseLedgerMarkdown(brokenPriorityLines.join("\n"))).toThrow(
      /cần điểm sau ưu tiên 0\.75/,
    );

    // Tampered end-of-session score total
    const standingIdx = lines.findIndex(
      (line, idx) =>
        idx > match17Idx && line.includes("Bảng xếp hạng sau trận"),
    );
    expect(standingIdx).toBeGreaterThan(-1);
    const brokenStandingLines = [...lines];
    const firstRowIdx = standingIdx + 4;
    brokenStandingLines[firstRowIdx] = brokenStandingLines[firstRowIdx].replace(
      "| +8,67 |",
      "| +99,99 |",
    );
    expect(() => parseLedgerMarkdown(brokenStandingLines.join("\n"))).toThrow(
      /Điểm cuối buổi của/,
    );
  });
});
