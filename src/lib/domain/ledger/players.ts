/* The participants of one Match block, from its score, stats, and loadout tables. */
import { championPortraitUrl, equipmentAsset } from "@/lib/riot-assets";
import type {
  MatchPlayer,
  MatchPlayerLoadout,
  MatchPlayerStats,
  MatchScoreParts,
  MatchPlayerUtility,
} from "../types";
import {
  invalid,
  numeric,
  parseSide,
  parseTable,
  statCount,
  statIds,
  type Row,
} from "./markdown";

const hasValue = (record: object): boolean =>
  Object.values(record).some((value) => value !== null);

function parseStats(block: string): Map<string, MatchPlayerStats> {
  return new Map(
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
}

function parseLoadout(row: Row, patch: string): MatchPlayerLoadout {
  const roleItemId = statCount(row.vat_pham_vi_tri);
  const shards = (row.manh_chi_so || "")
    .split(",")
    .slice(0, 3)
    .map((slot) => statCount(slot.trim()));
  return {
    level: statCount(row.cap),
    items: statIds(row.trang_bi).map((itemId) =>
      equipmentAsset("items", itemId, patch),
    ),
    ...(roleItemId && roleItemId > 0
      ? { roleItem: equipmentAsset("items", roleItemId, patch) }
      : {}),
    spells: statIds(row.phep_bo_tro).map((spellId) =>
      equipmentAsset("spells", spellId, patch),
    ),
    runes: statIds(row.ngoc).map((runeId) => ({
      id: runeId,
      ...equipmentAsset("runes", runeId, patch),
    })),
    primaryPath: statCount(row.nhanh_chinh),
    secondaryPath: statCount(row.nhanh_phu),
    ...(shards.some((shardId) => shardId !== null && shardId > 0)
      ? { shards }
      : {}),
  };
}

function parseScoreParts(row: Row): MatchScoreParts {
  return {
    ...(row.hieu_suat ? { performance: numeric(row.hieu_suat) } : {}),
    base: numeric(row.diem_co_so),
    result: numeric(row.diem_ket_qua),
    matchup: numeric(row.diem_doi_dau),
    multiplier: numeric(row.he_so_vi_tri),
  };
}

function parseUtility(row: Row): MatchPlayerUtility {
  return {
    cc: numeric(row.khong_che),
    heal: numeric(row.hoi_mau),
    shield: numeric(row.tao_khien),
    dead: numeric(row.nam_xuong),
    epicDamage: numeric(row.sat_thuong_quai),
    epic: numeric(row.ha_quai),
  };
}

interface PlayerContext {
  patch: string;
  /** Participant references of the standings, by display name. */
  standingIds: Map<string, string>;
  stats: Map<string, MatchPlayerStats>;
  loadouts: Map<string, MatchPlayerLoadout>;
}

function parsePlayer(row: Row, context: PlayerContext): MatchPlayer {
  const kda = /^(\d+)\/(\d+)\/(\d+)$/.exec(row.k_d_a || "");
  const champion = invalid(row.tuong) ? "" : row.tuong;
  const portrait = championPortraitUrl(champion, context.patch);
  const scoreParts = parseScoreParts(row);
  const stats = context.stats.get(row.nguoi_choi);
  const loadout = context.loadouts.get(row.nguoi_choi);
  return {
    id:
      row.riot_id ||
      row.ma_ho_so ||
      context.standingIds.get(row.nguoi_choi) ||
      row.nguoi_choi,
    name: row.nguoi_choi,
    team: parseSide(row.doi),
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
    ...(hasValue(scoreParts) ? { scoreParts } : {}),
    ...(stats && hasValue(stats) ? { stats } : {}),
    ...(row.khong_che ? { utility: parseUtility(row) } : {}),
    ...(loadout ? { loadout } : {}),
  };
}

export function parsePlayers(
  block: string,
  patch: string,
  standingIds: Map<string, string>,
): MatchPlayer[] {
  const context: PlayerContext = {
    patch,
    standingIds,
    stats: parseStats(block),
    loadouts: new Map(
      parseTable(block, "Trang bị, phép và ngọc").map((row) => [
        row.nguoi_choi,
        parseLoadout(row, patch),
      ]),
    ),
  };
  return parseTable(block, "Điểm của người tham gia").map((row) =>
    parsePlayer(row, context),
  );
}
