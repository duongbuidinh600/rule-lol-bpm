import { readFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  audit,
  markdown,
  matchCommentary,
  metrics,
  participants,
  renderAnalysisHtml,
  report,
  resolveItemSource,
  sessionCommentary,
  sourceFingerprint,
} from "@/lib/domain/analysis";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import type { Match, Roster, SessionReview } from "@/lib/domain/types";

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures");

let games: Match[];
let profiles: Roster;
let reviews: Record<string, SessionReview>;
let firstDay: Match[];

beforeAll(async () => {
  const [historyRaw, playersRaw, reviewsRaw] = await Promise.all([
    readFile(path.join(FIXTURES_DIR, "legacy-history.json"), "utf8"),
    readFile(path.join(FIXTURES_DIR, "legacy-players.json"), "utf8"),
    readFile(path.join(FIXTURES_DIR, "legacy-reviews.json"), "utf8"),
  ]);
  games = JSON.parse(historyRaw) as Match[];
  profiles = JSON.parse(playersRaw) as Roster;
  reviews = JSON.parse(reviewsRaw) as Record<string, SessionReview>;
  firstDay = games.filter((game) => game.date === "2026-12-10");
});

describe("Post-match analysis & Source Fingerprint verification (ported legacy tests 4–13)", () => {
  it("ngày 10/12 có đủ 10 báo cáo, 20 lượt và tổng điểm từng người giữ nguyên", () => {
    const people = participants(firstDay, profiles);
    expect(people).toHaveLength(10);
    expect(
      people.reduce((total, person) => total + person.entries.length, 0),
    ).toBe(20);
    for (const person of people) {
      expect(person.entries).toHaveLength(2);
    }
    const hung = people.find((p) => p.name === "Dont Lie Me#vn2");
    expect(hung?.total).toBe(-1.5);
    expect(markdown(firstDay, profiles, reviews)).toContain("37.663");
  });

  it("tham gia hạ gục, tỷ trọng sát thương và chênh vàng dựa trên đội và đối thủ thực tế", () => {
    const game = firstDay[0];
    const person = game.players.find((p) => p.name === "Dont Lie Me#vn2")!;
    const r = report(game, person);
    expect(r.own.kp).toBeCloseTo(71.4285714, 5);
    expect(r.own.damageShare).toBeCloseTo(33.7563876, 2);
    expect(r.goldDifference).toBe(-1290);
    expect(r.opponent?.name).toBe("DOI LA BE KHO#9268");
    expect(r.remarks.some((text) => text.includes("cao nhất trận"))).toBe(true);
    expect(r.audit.complete).toBe(false);
    expect(r.audit.calculated).toBeNull();
    expect(person.delta).toBe(-0.73);
  });

  it("thiếu dữ liệu không bị biến thành 0 hay chia cho 0", () => {
    const game = structuredClone(firstDay[0]);
    const person = game.players[0];
    person.stats!.damage = null;
    person.stats!.cs = null;
    game.kills[person.team!] = 0;
    game.duration = null;
    const own = metrics(game, person);
    expect(own.kp).toBeNull();
    expect(own.damageShare).toBeNull();
    expect(own.csPerMinute).toBeNull();
    expect(metrics(game, game.players[1]).damageShare).toBeNull();
    expect(
      audit({
        scoreParts: { base: 0, result: 0, matchup: null, multiplier: 1 },
      }).complete,
    ).toBe(false);
  });

  it("đối soát điểm: tổng dương nhân hệ số, tổng âm giữ nguyên, có trần và làm tròn", () => {
    const check = (
      parts: { base: number; result: number; matchup: number; multiplier: number },
      delta: number,
    ) => audit({ scoreParts: parts, delta });

    expect(
      check({ base: 1.6, result: 0.25, matchup: 0, multiplier: 1.05 }, 1.94).matches,
    ).toBe(true);
    expect(
      check({ base: -1.25, result: -0.25, matchup: 0, multiplier: 0.9 }, -1.5).matches,
    ).toBe(true);
    expect(
      check({ base: 3, result: 0.25, matchup: 0.4, multiplier: 1.05 }, 2.5).calculated,
    ).toBe(2.5);
    expect(
      check({ base: -3, result: -0.25, matchup: -0.4, multiplier: 1 }, -2.5).calculated,
    ).toBe(-2.5);
    expect(
      check({ base: 1.6, result: 0.25, matchup: 0, multiplier: 1.05 }, 2.5).matches,
    ).toBe(false);
  });

  it("gộp tài khoản cùng thành viên, giữ người chưa gán và thoát ký tự HTML", () => {
    const roster: Roster = {
      revision: 1,
      unassigned: [],
      members: [
        {
          id: "member-1",
          name: "Member 1",
          accounts: ["A#1", "B#2"],
          sourceName: "A#1",
          tag: "nhom",
          roles: [],
          archived: false,
        },
      ],
    };
    const syntheticMatches = [
      {
        id: "M-1",
        date: "2026-12-10",
        result: "",
        winner: "blue",
        duration: 1800,
        version: "16.24.1",
        scoringRule: "",
        sessionStandings: false,
        kills: { blue: 10, red: 10 },
        standings: [],
        players: [
          {
            id: "A#1",
            name: "A#1",
            team: "blue",
            role: "Mid",
            champion: "Ahri",
            kills: 1,
            deaths: 1,
            assists: 1,
            opponent: null,
            grade: "B",
            matchup: 0,
            delta: 1,
          },
        ],
      },
      {
        id: "M-2",
        date: "2026-12-10",
        result: "",
        winner: "blue",
        duration: 1800,
        version: "16.24.1",
        scoringRule: "",
        sessionStandings: false,
        kills: { blue: 10, red: 10 },
        standings: [],
        players: [
          {
            id: "B#2",
            name: "B#2",
            team: "blue",
            role: "Mid",
            champion: "Ahri",
            kills: 1,
            deaths: 1,
            assists: 1,
            opponent: null,
            grade: "B",
            matchup: 0,
            delta: 2,
          },
          {
            id: "C#3",
            name: "<script>#3",
            team: "red",
            role: "Mid",
            champion: "Lux",
            kills: 0,
            deaths: 2,
            assists: 0,
            opponent: null,
            grade: "D",
            matchup: 0,
            delta: null,
          },
        ],
      },
    ] as Match[];

    const people = participants(syntheticMatches, roster);
    expect(people).toHaveLength(2);
    expect(people[0].total).toBe(3);
    expect(people[1].total).toBeNull();
    const html = renderAnalysisHtml(syntheticMatches, "C#3", roster, reviews);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("đủ nhận xét riêng cho 10 người, 20 lượt; trang và bản tải ưu tiên phần văn nói", () => {
    const original = JSON.stringify(firstDay);
    for (const person of participants(firstDay, profiles)) {
      const story = sessionCommentary(person, reviews);
      expect(story?.title).toBeTruthy();
      expect(story?.summary).toBeTruthy();
      expect(story?.review).toBeTruthy();
      for (const entry of person.entries) {
        const spoken = matchCommentary(entry.game, entry.person, reviews);
        expect(spoken?.title).toBeTruthy();
        expect(spoken?.text).toBeTruthy();
      }
      const html = renderAnalysisHtml(firstDay, person.id, profiles, reviews);
      expect(html).toContain("Nhìn lại cả buổi");
      expect(html).toContain(story!.title);
      expect((html.match(/class="analysis-spoken"/g) ?? []).length).toBe(2);
      expect(html).not.toContain('class="analysis-stats-details" open');
    }
    const md = markdown(firstDay, profiles, reviews);
    expect((md.match(/\*\*Nhìn lại cả buổi —/g) ?? []).length).toBe(10);
    expect(md).toContain("Trận hai cho thấy sự cải thiện rõ");
    expect(JSON.stringify(firstDay)).toBe(original);
  });

  it("khi dữ liệu đã sửa, nhận xét cũ được ẩn để tránh dùng bằng chứng hết hiệu lực", () => {
    const changed = structuredClone(firstDay);
    const person = changed[0].players.find((p) => p.name === "Dont Lie Me#vn2")!;
    person.stats!.damage = 100;
    expect(matchCommentary(changed[0], person, reviews)).toBeNull();
    const selected = participants(changed, profiles).find(
      (p) => p.name === "Dont Lie Me#vn2",
    )!;
    expect(sessionCommentary(selected, reviews)).toBeNull();
    expect(
      renderAnalysisHtml(changed, selected.id, profiles, reviews),
    ).not.toContain("Viktor là nguồn sát thương lớn của đội");

    const changedBuild = structuredClone(firstDay[0]);
    const kassadin = changedBuild.players.find((p) => p.champion === "Kassadin")!;
    kassadin.loadout!.items = [];
    expect(matchCommentary(changedBuild, kassadin, reviews)).toBeNull();

    const changedVersion = { ...firstDay[0], version: "17.1.1" };
    expect(
      matchCommentary(changedVersion, changedVersion.players[0], reviews),
    ).toBeNull();

    const reordered = structuredClone(firstDay[0]);
    reordered.players.reverse();
    expect(sourceFingerprint(reordered)).toBe(sourceFingerprint(firstDay[0]));
  });

  it("nhận xét lên đồ có nguồn đúng bản, được đưa vào trang và bản tải", () => {
    const morgana = participants(firstDay, profiles).find(
      (p) => p.name === "penaldo#haild",
    )!;
    const html = renderAnalysisHtml(firstDay, morgana.id, profiles, reviews);
    expect(html).toContain("Cần rà soát việc nâng đồ");
    expect(html).toContain("Giáp Tay Vỡ Nát");
    expect(html).toContain("chưa có vàng còn lại và lịch sử mua");
    expect(html).toContain(
      "https://ddragon.leagueoflegends.com/cdn/16.24.1/data/vi_VN/item.json",
    );
    expect(markdown(firstDay, profiles, reviews)).toContain(
      "**Lên đồ — Cần rà soát việc nâng đồ**",
    );
  });

  it("15/12 contains ten personal reviews with verified scores for both games", () => {
    const day = games.filter((g) => g.date === "2026-12-15");
    const people = participants(day, profiles);
    expect(people).toHaveLength(10);
    for (const p of people) {
      expect(p.entries).toHaveLength(2);
      const story = sessionCommentary(p, reviews);
      expect(story?.review).toBeTruthy();
      const html = renderAnalysisHtml(day, p.id, profiles, reviews);
      expect(html).toContain(story!.title);
      for (const { game, person } of p.entries) {
        expect(audit(person).matches).toBe(true);
        expect(audit(person).performance).toBeGreaterThan(0);
        expect(matchCommentary(game, person, reviews)?.build?.text).toBeTruthy();
        expect(report(game, person).missing).toHaveLength(0);
      }
    }
  });

  it("17/12 renders two reviews and reconciles every match score with the standings", () => {
    const day = games.filter((game) => game.date === "2026-12-17");
    const people = participants(day, profiles);
    expect(people).toHaveLength(10);
    expect(day.at(-1)?.standings).toHaveLength(12);
    for (const p of people) {
      expect(p.entries).toHaveLength(2);
      expect(sessionCommentary(p, reviews)?.review).toBeTruthy();
      const rendered = renderAnalysisHtml(day, p.id, profiles, reviews);
      expect(rendered).toMatch(/Diễn biến và chênh lệch hai đội/);
      expect(rendered).toMatch(/1675163109/);
      expect(rendered).toMatch(/1675188370/);
      for (const { person } of p.entries) {
        expect(audit(person).matches).toBe(true);
      }
    }
    expect(markdown(day, profiles, reviews)).toMatch(/Ưu tiên cuối BXH/);
  });

  it("resolves active session itemSource instead of hardcoding 10/12 and falls back to game.version patch", async () => {
    const day15 = games.filter((g) => g.date === "2026-12-15");
    // 15/12 review has no itemSource property, so it should derive 16.24.1 from game.version without referencing 10/12!
    const onlyDay15Reviews = { "2026-12-15": reviews["2026-12-15"] };
    expect(resolveItemSource(day15[0], onlyDay15Reviews["2026-12-15"])).toEqual({
      patch: "16.24.1",
      url: "https://ddragon.leagueoflegends.com/cdn/16.24.1/data/vi_VN/item.json",
    });

    // If a session explicitly provides a newer itemSource, use THAT session's itemSource
    const customReview: SessionReview = {
      ...structuredClone(reviews["2026-12-15"]),
      itemSource: {
        patch: "17.2.1",
        url: "https://ddragon.leagueoflegends.com/cdn/17.2.1/data/vi_VN/item.json",
      },
    };
    const md = markdown(day15, profiles, { "2026-12-15": customReview });
    expect(md).toContain(
      "[Dữ liệu trang bị Riot 17.2.1](https://ddragon.leagueoflegends.com/cdn/17.2.1/data/vi_VN/item.json)",
    );

    // Verify exact legacy hashes on fixture matches AND exact All-CDN hashes on parsed ledger matches
    expect(games.map((g) => sourceFingerprint(g))).toEqual([
      "ccd9da2d",
      "179e0db7",
      "3fb3459d",
      "817558c5",
      "d6047881",
      "3f1f7e41",
    ]);

    const ledgerMd = await readFile(
      path.resolve(process.cwd(), "lich-su-bang-xep-hang-lol.md"),
      "utf8",
    );
    const { matches: parsedMatches } = parseLedgerMarkdown(ledgerMd);
    expect(parsedMatches.map((g) => sourceFingerprint(g))).toEqual([
      "6c3aeb99",
      "85420124",
      "d97b6df1",
      "d5ed33ba",
      "b7f2026f",
      "bfb32f2d",
    ]);
  });
});
