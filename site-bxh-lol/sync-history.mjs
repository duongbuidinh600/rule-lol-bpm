import { priorityBreakdown, priorityPosition, priorityScore } from "./priority.mjs";
import { matchup } from "./matchup.mjs";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";

const doc = (name) => new URL(`../${name}.md`, import.meta.url);
const output = (name) => new URL(`./dist/${name}`, import.meta.url);
const roleMultipliers = new Map([
  ["Top", 1.05], ["Rừng", 1.05], ["Mid", 1.05], ["ADC", 1.05], ["Support", 0.80]
]);
const field = (body, name) =>
  body.split("\n").find(line => line.startsWith(`**${name}**`))
    ?.slice(name.length + 4).replace(/^\s*[—–:-]\s*/, "").trim() || "";
const invalid = value => !value || /^[—–…-]$/.test(value);
const numeric = value => {
  if (invalid(value)) return null;
  const raw = value.replace(/,/g, ".").replace(/−/g, "-");
  return /^[-+]?\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : null;
};
const statCount = value => {
  const count = numeric(value);
  return Number.isSafeInteger(count) && count >= 0 ? count : null;
};
const statIds = value => (value || "").split(",").map(part => statCount(part.trim())).filter(id => id > 0);
const clean = value => value.trim().replace(/^\*\*|\*\*$/g, "").replace(/^`|`$/g, "");
const headerKey = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "")
  .toLowerCase().replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

function table(body, title) {
  const section = body.split(/(?=^#### )/m).find(chunk => chunk.startsWith(`#### ${title}`));
  if (!section) return [];
  const rows = section.split("\n").filter(line => line.trimStart().startsWith("|"))
    .map(line => line.trim().slice(1, -1).split("|").map(clean));
  const columns = rows[0]?.map(headerKey) || [];
  return rows.slice(2).filter(row => row.some(value => !invalid(value))).map(row => (
    Object.fromEntries(columns.map((col, i) => [col, row[i] || ""]))
  ));
}

function gameDate(value) {
  const dmy = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  return value.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || value;
}

function elapsedSeconds(value) {
  const parts = /^(\d+):([0-5]\d)$/.exec(value);
  return parts ? Number(parts[1]) * 60 + Number(parts[2]) : null;
}

const side = value => ({ xanh: "blue", do: "red" })[headerKey(value)];
const championKey = value => headerKey(value).replace(/_/g, "");

const listAssets = path => readdir(output(path)).catch(error => {
  if (error.code === "ENOENT") return [];
  throw error;
});
const [source, catalogText, equipmentText, localIcons] = await Promise.all([
  readFile(doc("lich-su-bang-xep-hang-lol"), "utf8"),
  readFile(new URL("./champion-files.json", import.meta.url), "utf8"),
  readFile(new URL("./equipment-files.json", import.meta.url), "utf8"),
  listAssets("assets/champions")
]);
const catalog = JSON.parse(catalogText);
const equipment = JSON.parse(equipmentText);
const equipmentGroups = ["items", "spells", "runes"];
const localEquipment = new Map(await Promise.all(equipmentGroups.map(async group => [group, new Set(await listAssets(`assets/equipment/${group}`))])));
const championFiles = new Map(Object.entries(catalog.files));
const bundledIcons = new Set(localIcons);
const objectiveFields = ["tru", "rong", "baron", "su_gia", "bo_hu_khong", "rong_ngan_tuoi"];
const games = [];
const ids = new Set();
const forms = new Map();
let opening = new Map();
const sessionPoints = new Map();

function championPortrait(champion, patch) {
  if (!champion) return "";
  const filename = championFiles.get(championKey(champion)) ?? `${champion.replace(/[^A-Za-z0-9]/g, "")}.png`;
  return bundledIcons.has(filename) ? `assets/champions/${filename}`
    : `https://ddragon.leagueoflegends.com/cdn/${patch}/img/champion/${filename}`;
}

function equipmentAsset(group, id, patch) {
  const kind = { items: "Trang bị", spells: "Phép", runes: "Ngọc" }[group];
  const [name, image] = equipment[group][id] ?? [`${kind} #${id}`, group === "items" ? `${id}.png` : ""];
  if (localEquipment.get(group).has(`${id}.png`)) return { name, src: `assets/equipment/${group}/${id}.png` };
  if (!image) return { name };
  if (group === "runes") return { name, src: `https://ddragon.leagueoflegends.com/cdn/img/${image}` };
  const folder = group === "items" ? "item" : "spell";
  return { name, src: `https://ddragon.leagueoflegends.com/cdn/${patch}/img/${folder}/${image}` };
}

for (const block of source.split(/(?=^### )/m).slice(1)) {
  if (/^### .*\bpreview\b|^### (?:Mẫu|Bản tính thử|Bản xem trước)/i.test(block)) continue;
  const id = field(block, "Mã trận");
  if (invalid(id)) continue;
  if (ids.has(id)) throw new Error(`Mã trận bị lặp trong sổ Markdown: ${id}`);

  const result = field(block, "Kết quả");
  const version = field(block, "Bản game");
  const matchPatch = version.match(/^\d+\.\d+/)?.[0];
  const portraitPatch = matchPatch ? `${matchPatch}.1` : catalog.patch;
  const bans = Object.fromEntries([["blue", "Cấm đội Xanh"], ["red", "Cấm đội Đỏ"]].map(([team, label]) => [
    team, field(block, label).split(",").map(name => name.trim()).filter(name => !invalid(name))
      .map(name => ({ name, portrait: championPortrait(name, portraitPatch) }))
  ]));
  const standingsStatus = field(block, "Chốt BXH");
  const standings = table(block, "Bảng xếp hạng sau trận").map(row => ({
    id: row.riot_id || row.ma_ho_so || row.nguoi_choi,
    name: row.nguoi_choi,
    rank: numeric(row.hang_sau),
    rankBefore: numeric(row.hang_truoc),
    initial: numeric(row.moc_dau),
    scoreBefore: numeric(row.diem_bxh_truoc),
    score: numeric(row.diem_bxh_sau),
    games: numeric(row.so_tran_da_tinh),
    pending: /chờ xác minh/i.test(row.ghi_chu)
  }));
  if ((!standings.length && standingsStatus !== "Chờ chốt cuối buổi") ||
      standings.some(p => !p.name || p.rank == null || p.score == null)) {
    throw new Error(`Thiếu bảng xếp hạng hợp lệ cho trận ${id}`);
  }
  const byName = new Map(standings.map(p => [p.name, p.id]));
  const statsByName = new Map(table(block, "Thống kê cuối trận").map(row => [row.nguoi_choi, {
    gold: statCount(row.vang),
    cs: statCount(row.cs),
    damage: statCount(row.sat_thuong_tuong),
    vision: statCount(row.diem_tam_nhin)
  }]));
  const loadoutsByName = new Map(table(block, "Trang bị, phép và ngọc").map(row => {
    const level = statCount(row.cap);
    const roleItem = statCount(row.vat_pham_vi_tri);
    const shards = (row.manh_chi_so || "").split(",").slice(0, 3).map(slot => statCount(slot.trim()));
    return [row.nguoi_choi, {
      level,
      items: statIds(row.trang_bi).map(id => equipmentAsset("items", id, portraitPatch)),
      ...(roleItem > 0 ? { roleItem: equipmentAsset("items", roleItem, portraitPatch) } : {}),
      spells: statIds(row.phep_bo_tro).map(id => equipmentAsset("spells", id, portraitPatch)),
      runes: statIds(row.ngoc).map(id => ({ id, ...equipmentAsset("runes", id, portraitPatch) })),
      primaryPath: statCount(row.nhanh_chinh),
      secondaryPath: statCount(row.nhanh_phu),
      ...(shards.some(id => id > 0) ? { shards } : {})
    }];
  }));
  const objectives = Object.fromEntries(table(block, "Mục tiêu theo đội").filter(row => side(row.doi || "")).map(row => [
    side(row.doi), Object.fromEntries(objectiveFields.map(key => [key, statCount(row[key])]))
  ]));
  const players = table(block, "Điểm của người tham gia").map(row => {
    const kda = /^(\d+)\/(\d+)\/(\d+)$/.exec(row.k_d_a);
    const champion = invalid(row.tuong) ? "" : row.tuong;
    const portrait = championPortrait(champion, portraitPatch);
    const scoreParts = {
      ...(row.hieu_suat ? { performance: numeric(row.hieu_suat) } : {}),
      base: numeric(row.diem_co_so),
      result: numeric(row.diem_ket_qua),
      matchup: numeric(row.diem_doi_dau),
      multiplier: numeric(row.he_so_vi_tri)
    };
    const stats = statsByName.get(row.nguoi_choi);
    const loadout = loadoutsByName.get(row.nguoi_choi);
    return {
      id: row.riot_id || row.ma_ho_so || byName.get(row.nguoi_choi) || row.nguoi_choi,
      name: row.nguoi_choi,
      team: side(row.doi || ""),
      role: row.vi_tri,
      champion,
      ...(portrait ? { portrait } : {}),
      kills: kda ? Number(kda[1]) : null,
      deaths: kda ? Number(kda[2]) : null,
      assists: kda ? Number(kda[3]) : null,
      opponent: invalid(row.doi_thu_cung_vi_tri) ? null : row.doi_thu_cung_vi_tri,
      grade: row.hang_chu,
      matchup: scoreParts.matchup,
      delta: numeric(row.diem_tran),
      ...(Object.values(scoreParts).some(value => value !== null) ? { scoreParts } : {}),
      ...(stats && Object.values(stats).some(value => value !== null) ? { stats } : {}),
      ...(row.khong_che ? { utility: {
        cc: numeric(row.khong_che), heal: numeric(row.hoi_mau), shield: numeric(row.tao_khien),
        dead: numeric(row.nam_xuong), epicDamage: numeric(row.sat_thuong_quai), epic: numeric(row.ha_quai)
      }} : {}),
      ...(loadout ? { loadout } : {})
    };
  });
  const date = gameDate(field(block, "Thời điểm thi đấu theo giờ Việt Nam"));
  const last = games.at(-1);
  if (last && date < last.date) throw Error(`${id} nằm sai thứ tự ngày thi đấu`);
  if (date !== last?.date) {
    if (last && !last.sessionStandings) throw Error(`Chưa chốt BXH cuối buổi ${last.date}`);
    opening = new Map(last?.standings.map(p => [p.id, p]) ?? []);
    sessionPoints.clear();
  } else if (last.sessionStandings) {
    throw Error(`${id} · Chỉ được chốt BXH ở trận cuối buổi ${date}`);
  }
  if (standings.length && standingsStatus !== "Đã chốt cuối buổi") {
    throw Error(`${id} · Không ghi BXH giữa buổi`);
  }
  if (date >= "2026-12-15") {
    for (const p of players) {
      if (date >= "2026-12-17") {
        const multiplier = roleMultipliers.get(p.role);
        if (multiplier == null) throw Error(`${id} · Vị trí của ${p.name} không hợp lệ: ${p.role}`);
        if (p.scoreParts?.multiplier !== multiplier) {
          throw Error(`${id} · ${p.name} (${p.role}) cần hệ số vị trí ${multiplier.toFixed(2).replace(".", ",")}`);
        }
      }
      const other = players.find(q => q.team !== p.team && q.role === p.role && q.name === p.opponent);
      const expected = other ? matchup(opening.get(p.id), opening.get(other.id), p.grade, other.grade) : 0;
      if (p.matchup == null || Math.abs(p.matchup - expected) > 1e-8) {
        throw Error(`${id} · ${p.name} cần điểm đối đầu ${expected}`);
      }
      if (date >= "2026-12-17") {
        const position = priorityPosition(opening, p.id);
        p.scoreParts.priority = 0;
        p.scoreParts.noUpperCap = Boolean(position);
        if (position === null) {
          console.warn(`${id} · ${p.name} đồng hạng cuối bảng, cần đối chiếu ưu tiên thủ công.`);
        } else if (position) {
          const delta = priorityScore(position, opening.get(p.id).rank, p.grade, p.scoreParts);
          if (p.delta !== delta) throw Error(`${id} · ${p.name} cần điểm sau ưu tiên ${delta}`);
          const {base, priority} = priorityBreakdown(position, opening.get(p.id).rank, p.grade, p.scoreParts);
          if (p.scoreParts.base !== base) throw Error(`${id} · ${p.name} cần điểm cơ sở ${base}`);
          p.scoreParts.priority = Number(priority.toFixed(10));
        }
      }
    }
  }
  for (const p of players) {
    if (p.delta == null) throw Error(`${id} · Thiếu điểm trận của ${p.name}`);
    sessionPoints.set(p.id, (sessionPoints.get(p.id) ?? 0) + Math.round(p.delta * 100));
    if (invalid(p.grade)) continue;
    forms.set(p.id, [...(forms.get(p.id) || []), p.grade]);
  }
  for (const p of standings) {
    const before = opening.get(p.id);
    if (p.rankBefore !== (before?.rank ?? null) || p.scoreBefore == null ||
        (before && p.scoreBefore !== before.score)) {
      throw Error(`${id} · Sai mốc đầu buổi của ${p.name}`);
    }
    const total = Math.round(p.scoreBefore * 100) + (sessionPoints.get(p.id) ?? 0);
    if (Math.round(p.score * 100) !== total) {
      throw Error(`${id} · Điểm cuối buổi của ${p.name} phải là ${total / 100}`);
    }
    p.delta = p.rankBefore == null ? null : p.rankBefore - p.rank;
    p.form = [...(forms.get(p.id) || [])];
  }
  standings.sort((a, b) => a.rank - b.rank);
  const participantsByName = new Map(players.map(p => [p.name, p.id]));
  const mvp = field(block, "MVP");
  const ace = field(block, "ACE");
  ids.add(id);
  games.push({
    id,
    date,
    result,
    winner: side(field(block, "Đội thắng")),
    duration: elapsedSeconds(field(block, "Thời lượng")),
    version,
    scoringRule: field(block, "Phiên bản luật"),
    sessionStandings: standingsStatus === "Đã chốt cuối buổi",
    ...(Object.values(bans).some(list => list.length) ? { bans } : {}),
    ...(Object.keys(objectives).length ? { objectives } : {}),
    kills: {
      blue: numeric(field(block, "Mạng đội Xanh")),
      red: numeric(field(block, "Mạng đội Đỏ"))
    },
    mvp: participantsByName.get(mvp) ?? byName.get(mvp),
    ace: participantsByName.get(ace) ?? byName.get(ace),
    players,
    standings
  });
}

await mkdir(output("assets"), { recursive: true });
const runeData = {
  paths: equipment.runePaths || {},
  shardRows: equipment.runeShardRows || [],
  icons: Object.fromEntries(Object.keys(equipment.runes).map(id => [id, equipmentAsset("runes", id, catalog.patch)]))
};
await Promise.all([
  writeFile(output("history-data.js"), `window.BPM_HISTORY = ${JSON.stringify(games, null, 2)};\n`),
  writeFile(output("rune-data.js"), `window.BPM_RUNE_DATA = ${JSON.stringify(runeData)};\n`),
  copyFile(doc("luat-cham-diem-lol"), output("assets/luat-cham-diem-lol.md")),
  copyFile(doc("lich-su-bang-xep-hang-lol"), output("assets/lich-su-bang-xep-hang-lol.md"))
]);
console.log(`Đã đồng bộ ${games.length} trận chốt từ sổ Markdown.`);
