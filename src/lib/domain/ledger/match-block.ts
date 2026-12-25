/* Turns one `###` block of the ledger into a Match, before any scoring rule. */
import { championPortraitUrl, derivePatch } from "@/lib/riot-assets";
import type {
  Match,
  MatchBan,
  MatchBans,
  MatchObjectives,
  SessionStanding,
  TeamObjectives,
} from "../types";
import {
  elapsedSeconds,
  field,
  invalid,
  isoDate,
  numeric,
  parseSide,
  parseTable,
  statCount,
} from "./markdown";
import { rankStandings } from "../scoring/closing";
import { usesAttendance, withAttendance } from "../scoring/attendance";
import { parsePlayers } from "./players";

const OBJECTIVE_FIELDS = [
  "tru",
  "rong",
  "baron",
  "su_gia",
  "bo_hu_khong",
  "rong_ngan_tuoi",
] as const;

export const FINAL_STANDINGS = "Đã chốt cuối buổi";
export const PENDING_STANDINGS = "Chờ chốt cuối buổi";

function parseBans(block: string, patch: string): MatchBans | undefined {
  const side = (name: string): MatchBan[] =>
    field(block, name)
      .split(",")
      .map((champion) => champion.trim())
      .filter((champion) => !invalid(champion))
      .map((champion) => ({
        name: champion,
        portrait: championPortraitUrl(champion, patch),
      }));
  const bans = { blue: side("Cấm đội Xanh"), red: side("Cấm đội Đỏ") };
  return bans.blue.length || bans.red.length ? bans : undefined;
}

function parseStandings(block: string, id: string, date: string, scoringRule: string): SessionStanding[] {
  const rows = parseTable(block, "Bảng xếp hạng sau trận");
  const weighted = usesAttendance({ date, scoringRule });
  const standings: SessionStanding[] = rows.map((row) => ({
    id: row.riot_id || row.ma_ho_so || row.nguoi_choi,
    name: row.nguoi_choi,
    rank: numeric(row.hang_sau),
    rankBefore: numeric(row.hang_truoc),
    initial: numeric(row.moc_dau),
    scoreBefore: numeric(weighted ? row.diem_goc_truoc : row.diem_bxh_truoc),
    score: numeric(weighted ? row.diem_goc_sau : row.diem_bxh_sau),
    games: numeric(row.so_tran_da_tinh),
    pending: /chờ xác minh/i.test(row.ghi_chu || ""),
  }));
  const missing =
    !standings.length && field(block, "Chốt BXH") !== PENDING_STANDINGS;
  if (missing || standings.some((p) => !p.name || p.rank == null || p.score == null)) {
    throw new Error(`Thiếu bảng xếp hạng hợp lệ cho trận ${id}`);
  }
  if (!weighted) return standings;
  const ranked = rankStandings(withAttendance(standings, { date, scoringRule }));
  for (const [i, standing] of ranked.entries()) {
    const { reference, penalty, finalScore } = standing.attendance!;
    if (standing.id !== standings[i].id || standing.rank !== standings[i].rank ||
        reference !== numeric(rows[i].moc_tran) || -penalty !== numeric(rows[i].diem_phat) ||
        finalScore !== numeric(rows[i].diem_bxh_sau)) {
      throw new Error(`${id} · Sai hạng hoặc điểm sau phạt thiếu trận của ${standing.name}`);
    }
  }
  return ranked;
}

function parseObjectives(block: string): MatchObjectives {
  return Object.fromEntries(
    parseTable(block, "Mục tiêu theo đội").flatMap((row) => {
      const side = parseSide(row.doi);
      if (!side) return [];
      const counts = Object.fromEntries(
        OBJECTIVE_FIELDS.map((key) => [key, statCount(row[key])]),
      ) as unknown as TeamObjectives;
      return [[side, counts]];
    }),
  );
}

export function parseMatchBlock(block: string, id: string, seq: number): Match {
  const version = field(block, "Bản game");
  const patch = derivePatch(version);
  const bans = parseBans(block, patch);
  const date = isoDate(field(block, "Thời điểm thi đấu theo giờ Việt Nam"));
  const scoringRule = field(block, "Phiên bản luật");
  const standings = parseStandings(block, id, date, scoringRule);
  const standingIds = new Map(standings.map((p) => [p.name, p.id]));
  const objectives = parseObjectives(block);
  const players = parsePlayers(block, patch, standingIds);

  const participants = new Map(players.map((p) => [p.name, p.id]));
  const awarded = (name: string) => {
    const winner = field(block, name);
    return participants.get(winner) ?? standingIds.get(winner);
  };
  const mvp = awarded("MVP");
  const ace = awarded("ACE");

  const match: Match = {
    id,
    seq,
    date,
    result: field(block, "Kết quả"),
    winner: parseSide(field(block, "Đội thắng")),
    duration: elapsedSeconds(field(block, "Thời lượng")),
    version,
    scoringRule,
    sessionStandings: field(block, "Chốt BXH") === FINAL_STANDINGS,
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
  };
  return match;
}
