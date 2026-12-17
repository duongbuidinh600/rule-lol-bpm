import {
  championPortraitUrl,
  derivePatch,
  equipmentAsset,
  headerKey,
} from "@/lib/riot-assets";
import { matchup } from "./matchup";
import { priorityBreakdown, priorityPosition, priorityScore } from "./priority";
import type {
  Match,
  MatchBans,
  MatchObjectives,
  MatchPlayer,
  MatchPlayerLoadout,
  MatchPlayerStats,
  MatchScoreParts,
  SessionStanding,
  TeamObjectives,
  TeamSide,
} from "./types";

const ROLE_MULTIPLIERS = new Map<string, number>([
  ["Top", 1.05],
  ["Rừng", 1.05],
  ["Mid", 1.05],
  ["ADC", 1.05],
  ["Support", 0.8],
]);

const OBJECTIVE_FIELDS = [
  "tru",
  "rong",
  "baron",
  "su_gia",
  "bo_hu_khong",
  "rong_ngan_tuoi",
] as const;

export interface ParsedLedgerResult {
  matches: Match[];
  warnings: string[];
}

function field(body: string, name: string): string {
  const line = body.split("\n").find((row) => row.startsWith(`**${name}**`));
  if (!line) return "";
  return line
    .slice(name.length + 4)
    .replace(/^\s*[—–:-]\s*/, "")
    .trim();
}

function invalid(value: string | undefined | null): boolean {
  return !value || /^[—–…-]$/.test(value);
}

function numeric(value: string | undefined): number | null {
  if (invalid(value)) return null;
  const raw = value!.replace(/,/g, ".").replace(/−/g, "-");
  if (!/^[-+]?\d+(?:\.\d+)?$/.test(raw)) return null;
  const parsed = Number(raw);
  return parsed === 0 ? 0 : parsed;
}

function statCount(value: string | undefined): number | null {
  const count = numeric(value);
  return count !== null && Number.isSafeInteger(count) && count >= 0
    ? count
    : null;
}

function statIds(value: string | undefined): number[] {
  return (value || "")
    .split(",")
    .map((part) => statCount(part.trim()))
    .filter((id): id is number => id !== null && id > 0);
}

function clean(value: string): string {
  return value
    .trim()
    .replace(/^\*\*|\*\*$/g, "")
    .replace(/^`|`$/g, "");
}

function parseTable(body: string, title: string): Array<Record<string, string>> {
  const section = body
    .split(/(?=^#### )/m)
    .find((chunk) => chunk.startsWith(`#### ${title}`));
  if (!section) return [];
  const rows = section
    .split("\n")
    .filter((line) => line.trimStart().startsWith("|"))
    .map((line) => line.trim().slice(1, -1).split("|").map(clean));
  const columns = rows[0]?.map(headerKey) || [];
  return rows
    .slice(2)
    .filter((row) => row.some((value) => !invalid(value)))
    .map((row) =>
      Object.fromEntries(columns.map((col, i) => [col, row[i] || ""])),
    );
}

function gameDate(value: string): string {
  const dmy = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  return value.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || value;
}

function elapsedSeconds(value: string): number | null {
  const parts = /^(\d+):([0-5]\d)$/.exec(value);
  return parts ? Number(parts[1]) * 60 + Number(parts[2]) : null;
}

function parseSide(value: string | undefined): TeamSide | undefined {
  const normalized = headerKey(value || "");
  if (normalized === "xanh") return "blue";
  if (normalized === "do") return "red";
  return undefined;
}

/**
 * Pure Markdown ledger parser and scoring rule enforcer.
 * Ported 1:1 from legacy sync-history.mjs, resolving Riot Data Dragon CDN URLs.
 */
export function parseLedgerMarkdown(source: string): ParsedLedgerResult {
  const matches: Match[] = [];
  const warnings: string[] = [];
  const ids = new Set<string>();
  const forms = new Map<string, string[]>();
  let opening = new Map<string, SessionStanding>();
  const sessionPoints = new Map<string, number>();

  for (const block of source.split(/(?=^### )/m).slice(1)) {
    if (
      /^### .*\bpreview\b|^### (?:Mẫu|Bản tính thử|Bản xem trước)/i.test(block)
    ) {
      continue;
    }
    const id = field(block, "Mã trận");
    if (invalid(id)) continue;
    if (ids.has(id)) {
      throw new Error(`Mã trận bị lặp trong sổ Markdown: ${id}`);
    }

    const result = field(block, "Kết quả");
    const version = field(block, "Bản game");
    const portraitPatch = derivePatch(version);

    const bansBlue = field(block, "Cấm đội Xanh")
      .split(",")
      .map((name) => name.trim())
      .filter((name) => !invalid(name))
      .map((name) => ({
        name,
        portrait: championPortraitUrl(name, portraitPatch),
      }));
    const bansRed = field(block, "Cấm đội Đỏ")
      .split(",")
      .map((name) => name.trim())
      .filter((name) => !invalid(name))
      .map((name) => ({
        name,
        portrait: championPortraitUrl(name, portraitPatch),
      }));
    const bans: MatchBans | undefined =
      bansBlue.length || bansRed.length
        ? { blue: bansBlue, red: bansRed }
        : undefined;

    const standingsStatus = field(block, "Chốt BXH");
    const standings: SessionStanding[] = parseTable(
      block,
      "Bảng xếp hạng sau trận",
    ).map((row) => ({
      id: row.riot_id || row.ma_ho_so || row.nguoi_choi,
      name: row.nguoi_choi,
      rank: numeric(row.hang_sau),
      rankBefore: numeric(row.hang_truoc),
      initial: numeric(row.moc_dau),
      scoreBefore: numeric(row.diem_bxh_truoc),
      score: numeric(row.diem_bxh_sau),
      games: numeric(row.so_tran_da_tinh),
      pending: /chờ xác minh/i.test(row.ghi_chu || ""),
    }));

    if (
      (!standings.length && standingsStatus !== "Chờ chốt cuối buổi") ||
      standings.some((p) => !p.name || p.rank == null || p.score == null)
    ) {
      throw new Error(`Thiếu bảng xếp hạng hợp lệ cho trận ${id}`);
    }

    const byName = new Map(standings.map((p) => [p.name, p.id]));
    const statsByName = new Map<string, MatchPlayerStats>(
      parseTable(block, "Thống kê cuối trận").map((row) => [
        row.nguoi_choi,
        {
          gold: statCount(row.vang),
          cs: statCount(row.cs),
          damage: statCount(row.sat_thuong_tuong),
          vision: statCount(row.diem_tam_nhin),
        },
      ]),
    );

    const loadoutsByName = new Map<string, MatchPlayerLoadout>(
      parseTable(block, "Trang bị, phép và ngọc").map((row) => {
        const level = statCount(row.cap);
        const roleItemId = statCount(row.vat_pham_vi_tri);
        const shards = (row.manh_chi_so || "")
          .split(",")
          .slice(0, 3)
          .map((slot) => statCount(slot.trim()));
        const loadout: MatchPlayerLoadout = {
          level,
          items: statIds(row.trang_bi).map((itemId) =>
            equipmentAsset("items", itemId, portraitPatch),
          ),
          ...(roleItemId && roleItemId > 0
            ? { roleItem: equipmentAsset("items", roleItemId, portraitPatch) }
            : {}),
          spells: statIds(row.phep_bo_tro).map((spellId) =>
            equipmentAsset("spells", spellId, portraitPatch),
          ),
          runes: statIds(row.ngoc).map((runeId) => ({
            id: runeId,
            ...equipmentAsset("runes", runeId, portraitPatch),
          })),
          primaryPath: statCount(row.nhanh_chinh),
          secondaryPath: statCount(row.nhanh_phu),
          ...(shards.some((shardId) => shardId !== null && shardId > 0)
            ? { shards }
            : {}),
        };
        return [row.nguoi_choi, loadout];
      }),
    );

    const objectives: MatchObjectives = {};
    for (const row of parseTable(block, "Mục tiêu theo đội")) {
      const teamSide = parseSide(row.doi);
      if (!teamSide) continue;
      const obj = {} as TeamObjectives;
      for (const key of OBJECTIVE_FIELDS) {
        obj[key] = statCount(row[key]);
      }
      objectives[teamSide] = obj;
    }

    const players: MatchPlayer[] = parseTable(
      block,
      "Điểm của người tham gia",
    ).map((row) => {
      const kda = /^(\d+)\/(\d+)\/(\d+)$/.exec(row.k_d_a || "");
      const champion = invalid(row.tuong) ? "" : row.tuong;
      const portrait = championPortraitUrl(champion, portraitPatch);
      const scoreParts: MatchScoreParts = {
        ...(row.hieu_suat ? { performance: numeric(row.hieu_suat) } : {}),
        base: numeric(row.diem_co_so),
        result: numeric(row.diem_ket_qua),
        matchup: numeric(row.diem_doi_dau),
        multiplier: numeric(row.he_so_vi_tri),
      };
      const stats = statsByName.get(row.nguoi_choi);
      const loadout = loadoutsByName.get(row.nguoi_choi);
      return {
        id:
          row.riot_id ||
          row.ma_ho_so ||
          byName.get(row.nguoi_choi) ||
          row.nguoi_choi,
        name: row.nguoi_choi,
        team: parseSide(row.doi),
        role: row.vi_tri,
        champion,
        ...(portrait ? { portrait } : {}),
        kills: kda ? Number(kda[1]) : null,
        deaths: kda ? Number(kda[2]) : null,
        assists: kda ? Number(kda[3]) : null,
        opponent: invalid(row.doi_thu_cung_vi_tri)
          ? null
          : row.doi_thu_cung_vi_tri,
        grade: row.hang_chu,
        matchup: scoreParts.matchup,
        delta: numeric(row.diem_tran),
        ...(Object.values(scoreParts).some((value) => value !== null)
          ? { scoreParts }
          : {}),
        ...(stats && Object.values(stats).some((value) => value !== null)
          ? { stats }
          : {}),
        ...(row.khong_che
          ? {
              utility: {
                cc: numeric(row.khong_che),
                heal: numeric(row.hoi_mau),
                shield: numeric(row.tao_khien),
                dead: numeric(row.nam_xuong),
                epicDamage: numeric(row.sat_thuong_quai),
                epic: numeric(row.ha_quai),
              },
            }
          : {}),
        ...(loadout ? { loadout } : {}),
      };
    });

    const date = gameDate(field(block, "Thời điểm thi đấu theo giờ Việt Nam"));
    const last = matches.at(-1);
    if (last && date < last.date) {
      throw new Error(`${id} nằm sai thứ tự ngày thi đấu`);
    }
    if (date !== last?.date) {
      if (last && !last.sessionStandings) {
        throw new Error(`Chưa chốt BXH cuối buổi ${last.date}`);
      }
      opening = new Map(last?.standings.map((p) => [p.id, p]) ?? []);
      sessionPoints.clear();
    } else if (last.sessionStandings) {
      throw new Error(`${id} · Chỉ được chốt BXH ở trận cuối buổi ${date}`);
    }
    if (standings.length && standingsStatus !== "Đã chốt cuối buổi") {
      throw new Error(`${id} · Không ghi BXH giữa buổi`);
    }

    if (date >= "2026-12-15") {
      for (const p of players) {
        if (date >= "2026-12-17") {
          const multiplier = ROLE_MULTIPLIERS.get(p.role);
          if (multiplier == null) {
            throw new Error(
              `${id} · Vị trí của ${p.name} không hợp lệ: ${p.role}`,
            );
          }
          if (p.scoreParts?.multiplier !== multiplier) {
            throw new Error(
              `${id} · ${p.name} (${p.role}) cần hệ số vị trí ${multiplier.toFixed(2).replace(".", ",")}`,
            );
          }
        }
        const other = players.find(
          (q) =>
            q.team !== p.team && q.role === p.role && q.name === p.opponent,
        );
        const expected = other
          ? matchup(
              opening.get(p.id),
              opening.get(other.id),
              p.grade,
              other.grade,
            )
          : 0;
        if (p.matchup == null || Math.abs(p.matchup - expected) > 1e-8) {
          throw new Error(`${id} · ${p.name} cần điểm đối đầu ${expected}`);
        }
        if (date >= "2026-12-17") {
          const position = priorityPosition(opening, p.id);
          if (!p.scoreParts) {
            throw new Error(`${id} · Thiếu thành phần điểm của ${p.name}`);
          }
          p.scoreParts.priority = 0;
          p.scoreParts.noUpperCap = Boolean(position);
          if (position === null) {
            warnings.push(
              `${id} · ${p.name} đồng hạng cuối bảng, cần đối chiếu ưu tiên thủ công.`,
            );
          } else if (position) {
            const openingRow = opening.get(p.id)!;
            const delta = priorityScore(
              position,
              openingRow.rank!,
              p.grade,
              p.scoreParts,
            );
            if (p.delta !== delta) {
              throw new Error(
                `${id} · ${p.name} cần điểm sau ưu tiên ${delta}`,
              );
            }
            const { base, priority } = priorityBreakdown(
              position,
              openingRow.rank!,
              p.grade,
              p.scoreParts,
            );
            if (p.scoreParts.base !== base) {
              throw new Error(`${id} · ${p.name} cần điểm cơ sở ${base}`);
            }
            p.scoreParts.priority = Number(priority.toFixed(10));
          }
        }
      }
    }

    for (const p of players) {
      if (p.delta == null) {
        throw new Error(`${id} · Thiếu điểm trận của ${p.name}`);
      }
      sessionPoints.set(
        p.id,
        (sessionPoints.get(p.id) ?? 0) + Math.round(p.delta * 100),
      );
      if (invalid(p.grade)) continue;
      forms.set(p.id, [...(forms.get(p.id) || []), p.grade]);
    }

    for (const p of standings) {
      const before = opening.get(p.id);
      if (
        p.rankBefore !== (before?.rank ?? null) ||
        p.scoreBefore == null ||
        (before && p.scoreBefore !== before.score)
      ) {
        throw new Error(`${id} · Sai mốc đầu buổi của ${p.name}`);
      }
      const total =
        Math.round(p.scoreBefore * 100) + (sessionPoints.get(p.id) ?? 0);
      if (Math.round(p.score! * 100) !== total) {
        throw new Error(
          `${id} · Điểm cuối buổi của ${p.name} phải là ${total / 100}`,
        );
      }
      p.delta = p.rankBefore == null ? null : p.rankBefore - p.rank!;
      p.form = [...(forms.get(p.id) || [])];
    }

    standings.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
    const participantsByName = new Map(players.map((p) => [p.name, p.id]));
    const mvpName = field(block, "MVP");
    const aceName = field(block, "ACE");
    const mvp = participantsByName.get(mvpName) ?? byName.get(mvpName);
    const ace = participantsByName.get(aceName) ?? byName.get(aceName);

    ids.add(id);
    matches.push({
      id,
      seq: matches.length + 1,
      date,
      result,
      winner: parseSide(field(block, "Đội thắng")),
      duration: elapsedSeconds(field(block, "Thời lượng")),
      version,
      scoringRule: field(block, "Phiên bản luật"),
      sessionStandings: standingsStatus === "Đã chốt cuối buổi",
      ...(bans ? { bans } : {}),
      ...(Object.keys(objectives).length ? { objectives } : {}),
      kills: {
        blue: numeric(field(block, "Mạng đội Xanh")),
        red: numeric(field(block, "Mạng đội Đỏ")),
      },
      ...(mvp !== undefined ? { mvp } : {}),
      ...(ace !== undefined ? { ace } : {}),
      players,
      standings,
    });
  }

  return { matches, warnings };
}
