import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import "../dist/analysis.js";
import "../dist/analysis-commentary.js";

const context = { window: {} };
runInNewContext(await readFile(new URL("../dist/history-data.js", import.meta.url), "utf8"), context);
const games = JSON.parse(JSON.stringify(context.window.BPM_HISTORY));
const profiles = JSON.parse(await readFile(new URL("../dist/players.json", import.meta.url), "utf8"));
const analysis = globalThis.BPMAnalysis;
const firstDay = games.filter(game => game.date === "2026-12-10");

test("ngày 10/12 có đủ 10 báo cáo, 20 lượt và tổng điểm từng người giữ nguyên", () => {
  const people = analysis.participants(firstDay, profiles);
  assert.equal(people.length, 10);
  assert.equal(people.reduce((total, person) => total + person.entries.length, 0), 20);
  for (const person of people) assert.equal(person.entries.length, 2);
  const hung = people.find(p => p.name === "Dont Lie Me#vn2");
  assert.equal(hung.total, -1.5);
  assert.ok(analysis.markdown(firstDay, profiles).includes("37.663"));
});

test("tham gia hạ gục, tỷ trọng sát thương và chênh vàng dựa trên đội và đối thủ thực tế", () => {
  const game = firstDay[0];
  const person = game.players.find(p => p.name === "Dont Lie Me#vn2");
  const r = analysis.report(game, person);
  assert.ok(Math.abs(r.own.kp - 71.4285714) < .00001);
  assert.ok(Math.abs(r.own.damageShare - 33.7563876) < .01);
  assert.equal(r.goldDifference, -1290);
  assert.equal(r.opponent.name, "DOI LA BE KHO#9268");
  assert.ok(r.remarks.some(text => text.includes("cao nhất trận")));
  assert.equal(r.audit.complete, false);
  assert.equal(r.audit.calculated, null);
  assert.equal(person.delta, -.73);
});

test("thiếu dữ liệu không bị biến thành 0 hay chia cho 0", () => {
  const game = structuredClone(firstDay[0]);
  const person = game.players[0];
  person.stats.damage = null;
  person.stats.cs = null;
  game.kills[person.team] = 0;
  game.duration = null;
  const own = analysis.metrics(game, person);
  assert.equal(own.kp, null);
  assert.equal(own.damageShare, null);
  assert.equal(own.csPerMinute, null);
  assert.equal(analysis.metrics(game, game.players[1]).damageShare, null);
  assert.equal(analysis.audit({ scoreParts: { base: 0, result: 0, matchup: null, multiplier: 1 } }).complete, false);
});

test("đối soát điểm: tổng dương nhân hệ số, tổng âm giữ nguyên, có trần và làm tròn", () => {
  const check = (parts, delta) => analysis.audit({ scoreParts: parts, delta });
  assert.equal(check({ base: 1.6, result: .25, matchup: 0, multiplier: 1.05 }, 1.94).matches, true);
  assert.equal(check({ base: -1.25, result: -.25, matchup: 0, multiplier: .9 }, -1.5).matches, true);
  assert.equal(check({ base: 3, result: .25, matchup: .4, multiplier: 1.05 }, 2.5).calculated, 2.5);
  assert.equal(check({ base: -3, result: -.25, matchup: -.4, multiplier: 1 }, -2.5).calculated, -2.5);
  assert.equal(check({ base: 1.6, result: .25, matchup: 0, multiplier: 1.05 }, 2.5).matches, false);
});

test("gộp tài khoản cùng thành viên, giữ người chưa gán và thoát ký tự HTML", () => {
  const roster = { members: [{ id: "member-1", accounts: ["A#1", "B#2"], sourceName: "A#1", tag: "nhom" }] };
  const matches = [{ date: "2026-12-10", players: [{ id: "A#1", name: "A#1", delta: 1 }] },
    { date: "2026-12-10", players: [{ id: "B#2", name: "B#2", delta: 2 }, { id: "C#3", name: "<script>#3", delta: null }] }];
  const people = analysis.participants(matches, roster);
  assert.equal(people.length, 2);
  assert.equal(people[0].total, 3);
  assert.equal(people[1].total, null);
  const html = analysis.render(matches, "C#3", roster);
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("<script>"));
});

test("đủ nhận xét riêng cho 10 người, 20 lượt; trang và bản tải ưu tiên phần văn nói", () => {
  const original = JSON.stringify(firstDay);
  for (const person of analysis.participants(firstDay, profiles)) {
    const story = analysis.sessionCommentary(person);
    assert.ok(story?.title && story.summary && story.review, person.name);
    for (const entry of person.entries) {
      const spoken = analysis.matchCommentary(entry.game, entry.person);
      assert.ok(spoken?.title && spoken.text, `${person.name} ${entry.game.id}`);
    }
    const html = analysis.render(firstDay, person.id, profiles);
    assert.ok(html.includes("Nhìn lại cả buổi"));
    assert.ok(html.includes(story.title));
    assert.equal((html.match(/class="analysis-spoken"/g) ?? []).length, 2);
    assert.ok(!html.includes('class="analysis-stats-details" open'));
  }
  const markdown = analysis.markdown(firstDay, profiles);
  assert.equal((markdown.match(/\*\*Nhìn lại cả buổi —/g) ?? []).length, 10);
  assert.ok(markdown.includes("Trận hai cho thấy sự cải thiện rõ"));
  assert.equal(JSON.stringify(firstDay), original);
});

test("khi dữ liệu đã sửa, nhận xét cũ được ẩn để tránh dùng bằng chứng hết hiệu lực", () => {
  const changed = structuredClone(firstDay);
  const person = changed[0].players.find(p => p.name === "Dont Lie Me#vn2");
  person.stats.damage = 100;
  assert.equal(analysis.matchCommentary(changed[0], person), null);
  const report = analysis.participants(changed, profiles).find(p => p.name === "Dont Lie Me#vn2");
  assert.equal(analysis.sessionCommentary(report), null);
  assert.ok(!analysis.render(changed, report.id, profiles).includes("Viktor là nguồn sát thương lớn của đội"));
  const changedBuild = structuredClone(firstDay[0]);
  const kassadin = changedBuild.players.find(p => p.champion === "Kassadin");
  kassadin.loadout.items = [];
  assert.equal(analysis.matchCommentary(changedBuild, kassadin), null);
  const changedVersion = { ...firstDay[0], version: "17.1.1" };
  assert.equal(analysis.matchCommentary(changedVersion, changedVersion.players[0]), null);
  const reordered = structuredClone(firstDay[0]);
  reordered.players.reverse();
  assert.equal(analysis.sourceFingerprint(reordered), analysis.sourceFingerprint(firstDay[0]));
});

test("nhận xét lên đồ có nguồn đúng bản, được đưa vào trang và bản tải", () => {
  const morgana = analysis.participants(firstDay, profiles).find(p => p.name === "penaldo#haild");
  const html = analysis.render(firstDay, morgana.id, profiles);
  assert.ok(html.includes("Cần rà soát việc nâng đồ"));
  assert.ok(html.includes("Giáp Tay Vỡ Nát"));
  assert.ok(html.includes("chưa có vàng còn lại và lịch sử mua"));
  assert.ok(html.includes("https://ddragon.leagueoflegends.com/cdn/16.24.1/data/vi_VN/item.json"));
  assert.ok(analysis.markdown(firstDay, profiles).includes("**Lên đồ — Cần rà soát việc nâng đồ**"));
});

test("15/12 contains ten personal reviews with verified scores for both games", () => {
  const day = games.filter(g => g.date === "2026-12-15");
  const people = analysis.participants(day, profiles);
  assert.equal(people.length, 10);
  for (const p of people) {
    assert.equal(p.entries.length, 2);
    assert.ok(analysis.sessionCommentary(p)?.review);
    const html = analysis.render(day, p.id, profiles);
    assert.ok(html.includes(analysis.sessionCommentary(p).title));
    for (const {game, person} of p.entries) {
      assert.equal(analysis.audit(person).matches, true);
      assert.ok(analysis.audit(person).performance > 0);
      assert.ok(analysis.matchCommentary(game,person).build.text);
      assert.equal(analysis.report(game,person).missing.length,0);
    }
  }
});

test("17/12 renders two reviews and reconciles every match score with the standings", () => {
  const day = games.filter(game => game.date === "2026-12-17");
  const people = analysis.participants(day, profiles);
  assert.equal(people.length, 10);
  assert.equal(day.at(-1).standings.length, 12);
  for (const p of people) {
    assert.equal(p.entries.length, 2);
    assert.ok(analysis.sessionCommentary(p)?.review);
    const rendered = analysis.render(day, p.id, profiles);
    assert.match(rendered, /Diễn biến và chênh lệch hai đội/);
    assert.match(rendered, /1675163109/);
    assert.match(rendered, /1675188370/);
    for (const { person } of p.entries) assert.equal(analysis.audit(person).matches, true, person.name);
  }
  assert.match(analysis.markdown(day, profiles), /Ưu tiên cuối BXH/);
});
