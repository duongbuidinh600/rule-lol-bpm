import { readFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  buildLineupClipboardTable,
  computeReferenceSplit,
  DEFAULT_BLUE_SLOTS,
  LEGACY_BLUE_SLOTS,
  matchAttendeeInputs,
  rankMembers,
} from "@/lib/domain/team-split";
import type { Match, Member, Roster } from "@/lib/domain/types";

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures");

let history: Match[];
let roster: Roster;

beforeAll(async () => {
  const [historyRaw, playersRaw] = await Promise.all([
    readFile(path.join(FIXTURES_DIR, "legacy-history.json"), "utf8"),
    readFile(path.join(FIXTURES_DIR, "legacy-players.json"), "utf8"),
  ]);
  history = JSON.parse(historyRaw) as Match[];
  roster = JSON.parse(playersRaw) as Roster;
});

describe("rankMembers, computeReferenceSplit, clipboard, and matchAttendeeInputs", () => {
  it("ranks Official Rank before Estimated Rank, ignores estimatedRank once officially ranked, and sorts Vietnamese ties", () => {
    const latestStandings = history.at(-1)!.standings;
    const ranked = rankMembers(latestStandings, roster.members, {
      includeEstimates: true,
    });

    // Only 20 active members (2 archived excluded)
    expect(ranked).toHaveLength(20);
    expect(ranked.some((m) => m.id === "manual-huynq")).toBe(false);
    expect(ranked.some((m) => m.id === "manual-nguyen-duc-anh")).toBe(false);

    // DũngPV (estimatedRank 7) has Official Rank 9 -> MUST appear as Official Rank 9, NOT Estimated 7
    const dung = ranked.find((m) => m.id === "manual-vdungx-4648")!;
    expect(dung.rank).toBe(9);
    expect(dung.estimated).toBe(false);

    // Vương (estimatedRank 8) has Official Rank 8 -> MUST appear as Official Rank 8, NOT Estimated 8
    const vuong = ranked.find(
      (m) => m.id === "manual-nguyen-dinh-vuong-mr-ryze-0505",
    )!;
    expect(vuong.rank).toBe(8);
    expect(vuong.estimated).toBe(false);

    // Official Rank 5 (Sơn) precedes Estimated Rank 5 (Đức Anh, Tấn)
    const idxSon = ranked.findIndex((m) => m.name === "Sơn");
    const idxDucAnh = ranked.findIndex((m) => m.name === "Đức Anh");
    const idxTan = ranked.findIndex((m) => m.name === "Tấn");
    expect(idxSon).toBeLessThan(idxDucAnh);
    expect(idxDucAnh).toBeLessThan(idxTan); // Vietnamese alphabetical: Đức Anh < Tấn

    // Official Rank 8 (Vương) precedes Estimated Rank 8 (HuyNQ)
    const idxVuong = ranked.findIndex((m) => m.name === "Vương");
    const idxHuyNQ = ranked.findIndex((m) => m.name === "HuyNQ");
    expect(idxVuong).toBeLessThan(idxHuyNQ);

    // Tied Estimated Rank 9: Chức < Lê Hồng Sơn
    const idxChuc = ranked.findIndex((m) => m.name === "Chức");
    const idxLHS = ranked.findIndex((m) => m.name === "Lê Hồng Sơn");
    expect(idxChuc).toBeLessThan(idxLHS);
  });

  it("preserves Leaderboard order on tied Official Ranks and sorts unranked active Members last in Vietnamese", () => {
    const members: Member[] = [
      { id: "m1", name: "Zed", sourceName: "Zed", tag: "", accounts: [], roles: [], archived: false },
      { id: "m2", name: "An", sourceName: "An", tag: "", accounts: [], roles: [], archived: false },
      { id: "m3", name: "Đức", sourceName: "Đức", tag: "", accounts: [], roles: [], archived: false },
      { id: "m4", name: "Bảo", sourceName: "Bảo", tag: "", accounts: [], roles: [], archived: false },
    ];
    const standings = [
      { id: "m1", name: "Zed", rank: 1, rankBefore: null, initial: 0, scoreBefore: 0, score: 2, games: 2, pending: false },
      { id: "m2", name: "An", rank: 1, rankBefore: null, initial: 0, scoreBefore: 0, score: 2, games: 2, pending: false },
    ];
    const ranked = rankMembers(standings, members, { includeEstimates: true });
    // Tied Official Rank 1 keeps standings order (Zed before An), unranked sorted Vietnamese (Bảo before Đức)
    expect(ranked.map((r) => r.name)).toEqual(["Zed", "An", "Bảo", "Đức"]);
  });

  it("computes Reference Split for default [1,3,6,8,10] and legacy [1,4,6,7,10] plus HTML & Markdown clipboard tables", () => {
    const ten = Array.from({ length: 10 }, (_, idx) => ({
      id: `p-${idx + 1}`,
      memberId: `p-${idx + 1}`,
      name: idx === 0 ? "A|B\\C" : `Player ${idx + 1}`,
      tag: "",
      rank: idx + 1,
      estimated: false,
      score: 10 - idx,
      games: 4,
    }));

    const split = computeReferenceSplit(ten, DEFAULT_BLUE_SLOTS);
    expect(split.blue.map((p) => p.slot)).toEqual([1, 3, 6, 8, 10]);
    expect(split.red.map((p) => p.slot)).toEqual([2, 4, 5, 7, 9]);
    expect(split.blue.map((p) => p.id)).toEqual(["p-1", "p-3", "p-6", "p-8", "p-10"]);
    expect(split.red.map((p) => p.id)).toEqual(["p-2", "p-4", "p-5", "p-7", "p-9"]);

    // Clipboard HTML has no slot numbers and escapes special chars
    expect(split.clipboard.html).toContain("Đội Xanh");
    expect(split.clipboard.html).toContain("Đội Đỏ");
    expect(split.clipboard.html).not.toContain("Suất");
    // Clipboard Markdown escapes \ and | and aligns columns
    expect(split.clipboard.text).toContain("| A\\|B\\\\C");
    expect(split.clipboard.text.split("\n")).toHaveLength(7);

    // Legacy preset [1, 4, 6, 7, 10]
    const legacy = computeReferenceSplit(ten, LEGACY_BLUE_SLOTS);
    expect(legacy.blue.map((p) => p.slot)).toEqual([1, 4, 6, 7, 10]);
    expect(legacy.red.map((p) => p.slot)).toEqual([2, 3, 5, 8, 9]);

    const customTable = buildLineupClipboardTable([
      { blue: "HAShinichi", red: "Dương" },
      { blue: "Sơn\nLine2", red: "Hải" },
    ]);
    expect(customTable.text).toBe(
      [
        "| Đội Xanh   | Đội Đỏ |",
        "| ---------- | ------ |",
        "| HAShinichi | Dương  |",
        "| Sơn Line2  | Hải    |",
      ].join("\n"),
    );
  });

  it("matches attendees with exact NFC normalization and reports unmatched/ambiguous/duplicates without guessing", () => {
    const nfdSon = "Sơn".normalize("NFD");
    const result = matchAttendeeInputs(
      [
        nfdSon, // NFD equivalent of Sơn
        "#hungnh", // tag with leading #
        "dont lie me#vn2", // Riot ID case-insensitive (same member as #hungnh -> duplicate!)
        "Son", // missing diacritics -> MUST be unmatched with suggestions, never guessed!
        "manual-huynq", // archived member -> MUST be unmatched!
        "cad80700-5391-56f3-8e38-3e7a7a917552", // canonical ID -> MinhNC
      ],
      roster.members,
    );

    expect(result.matched.map((m) => m.member.name)).toEqual([
      "Sơn",
      "Huy Hưng",
      "Huy Hưng",
      "MinhNC",
    ]);
    expect(result.duplicates).toEqual([
      {
        memberId: "a0db6b27-1c87-5ed5-a5c9-262120f68cde",
        memberName: "Huy Hưng",
        inputs: ["#hungnh", "dont lie me#vn2"],
      },
    ]);
    expect(result.unmatched.map((u) => u.input)).toEqual(["Son", "manual-huynq"]);
    // Suggestions for "Son" include Sơn
    expect(result.unmatched[0].suggestions.some((s) => s.name === "Sơn")).toBe(true);
    expect(result.ambiguous).toEqual([]);

    // Ambiguous identifier matching two active members (name vs tag collision)
    const ambiguousRoster: Member[] = [
      { id: "a1", name: "Alex", sourceName: "Alex", tag: "first", accounts: [], roles: [], archived: false },
      { id: "a2", name: "Bình", sourceName: "Bình", tag: "alex", accounts: [], roles: [], archived: false },
    ];
    const amb = matchAttendeeInputs(["alex"], ambiguousRoster);
    expect(amb.matched).toEqual([]);
    expect(amb.ambiguous).toHaveLength(1);
    expect(amb.ambiguous[0].candidates.map((c) => c.id)).toEqual(["a1", "a2"]);
  });
});
