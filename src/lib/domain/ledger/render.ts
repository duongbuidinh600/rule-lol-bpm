/* Writes the `###` block of a Match, the way the ledger parser reads it. */
import type { ReplayPerson } from "../replay";
import type { MatchScore } from "../scoring/match-score";
import type { SessionStanding, TeamObjectives, TeamSide } from "../types";
import { formatVietnamDate } from "../time";
import { ATTENDANCE_RULE } from "../scoring/attendance";
import { TOP_THREE_RULE_FROM } from "../scoring/base-points";
import { FINAL_STANDINGS, PENDING_STANDINGS } from "./match-block";

/** The rules that the scores of `scoring/` follow. */
const SCORING_RULE = "Hệ số vị trí và ưu tiên cuối BXH · 17/12/2026";

export interface EntryPlayer extends ReplayPerson, MatchScore {
  /** Participant reference, which also finds the row in the standings. */
  ref: string;
  /** The Riot ID played, or the participant reference on a borrowed account. */
  name: string;
  performance: number;
  grade: string;
  matchup: number;
}

export interface LedgerEntry {
  id: string;
  date: string;
  gameVersion: string;
  gameLengthMs: number;
  players: EntryPlayer[];
  objectives: Record<TeamSide, TeamObjectives>;
  mvp: string;
  ace: string;
  notes: string[];
}

const TEAM_NAMES: Record<TeamSide, string> = { blue: "Xanh", red: "Đỏ" };

const signed = (value: number) =>
  `${value < 0 ? "-" : "+"}${Math.abs(value).toFixed(2).replace(".", ",")}`;

/** Every digit that counts, and never an exponent, which the parser does not read. */
const exact = (value: number) => String(Number(value.toFixed(10)));

function table(title: string, header: string, rows: Array<Array<string | number>>): string {
  const columns = header.split("|").length;
  return [
    `#### ${title}`,
    "",
    `| ${header.split("|").join(" | ")} |`,
    `|${" --- |".repeat(columns)}`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
  ].join("\n");
}

function scoreTable(players: EntryPlayer[]): string {
  const opponentOf = (p: EntryPlayer) =>
    players.find((other) => other.team !== p.team && other.role === p.role)!;
  return table(
    "Điểm của người tham gia",
    "Người chơi|Đội|Vị trí|Tướng|K/D/A|Đối thủ cùng vị trí|Hạng chữ|Điểm cơ sở|Điểm kết quả|Điểm đối đầu|Hệ số vị trí|Điểm trận|Mã hồ sơ|Hiệu suất|Khống chế|Hồi máu|Tạo khiên|Nằm xuống|Sát thương quái|Hạ quái",
    players.map((p) => [
      p.name,
      TEAM_NAMES[p.team],
      p.role,
      p.champion,
      `${p.kills}/${p.deaths}/${p.assists}`,
      opponentOf(p).name,
      p.grade,
      signed(p.base),
      signed(p.result),
      exact(p.matchup),
      p.multiplier.toFixed(2),
      signed(p.delta),
      p.ref,
      p.performance.toFixed(8),
      p.crowdControl,
      p.heal,
      p.shield,
      p.secondsDead,
      p.epicDamage,
      p.epicTakedowns,
    ]),
  );
}

const statsTable = (players: EntryPlayer[]) =>
  table(
    "Thống kê cuối trận",
    "Người chơi|Vàng|CS|Sát thương tướng|Điểm tầm nhìn",
    players.map((p) => [p.name, p.gold, p.cs, p.damage, p.vision]),
  );

const loadoutTable = (players: EntryPlayer[]) =>
  table(
    "Trang bị, phép và ngọc",
    "Người chơi|Cấp|Trang bị|Vật phẩm vị trí|Phép bổ trợ|Ngọc|Nhánh chính|Nhánh phụ|Mảnh chỉ số",
    players.map((p) => [
      p.name,
      p.level,
      p.items.join(", "),
      p.roleItem,
      p.spells.join(", "),
      p.runes.join(", "),
      p.primaryPath,
      p.secondaryPath,
      p.shards.join(", "),
    ]),
  );

const objectivesTable = (objectives: LedgerEntry["objectives"]) =>
  table(
    "Mục tiêu theo đội",
    "Đội|Trụ|Rồng|Baron|Sứ giả|Bọ Hư Không|Rồng ngàn tuổi",
    (["blue", "red"] as const).map((side) => {
      const o = objectives[side];
      return [TEAM_NAMES[side], o.tru, o.rong, o.baron, o.su_gia, o.bo_hu_khong, o.rong_ngan_tuoi].map(
        (value) => value ?? "—",
      );
    }),
  );

function duration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The entry of a Match whose Session is still open. */
export function renderEntry(entry: LedgerEntry): string {
  const { players } = entry;
  const kills = (side: TeamSide) =>
    players.reduce((sum, p) => sum + (p.team === side ? p.kills : 0), 0);
  const winner = TEAM_NAMES[players.find((p) => p.won)!.team];
  const fields: Array<[string, string | number]> = [
    ["Mã trận", entry.id],
    ["Thời điểm thi đấu theo giờ Việt Nam", formatVietnamDate(entry.date)],
    ["Kết quả", `Đội ${winner} thắng · Xanh ${kills("blue")}–${kills("red")} Đỏ`],
    ["Đội thắng", winner],
    ["Mạng đội Xanh", kills("blue")],
    ["Mạng đội Đỏ", kills("red")],
    ["Thời lượng", duration(entry.gameLengthMs)],
    ["Bản game", entry.gameVersion],
    ["MVP", entry.mvp],
    ["ACE", entry.ace],
    ["Nguồn thống kê", `Replay ${entry.id}`],
    ["Phiên bản luật", entry.date >= TOP_THREE_RULE_FROM
      ? `Trách nhiệm Top 1–4, chênh lệch hạng và đối đầu trong Top 4 · ${ATTENDANCE_RULE} · ${formatVietnamDate(TOP_THREE_RULE_FROM)}`
      : SCORING_RULE],
    ["Chốt BXH", PENDING_STANDINGS],
  ];
  return [
    `### Trận ${entry.id}`,
    fields.map(([name, value]) => `**${name}** — ${value}`).join("\n"),
    scoreTable(players),
    statsTable(players),
    loadoutTable(players),
    objectivesTable(entry.objectives),
    `**Ghi chú** — ${entry.notes.join(" ")}\n`,
  ].join("\n\n");
}

/** The same entry as the last of its Session, with the closing Leaderboard. */
export function renderClosedEntry(entry: string, standings: SessionStanding[]): string {
  const closing = renderStandings(standings);
  // Functions, because `$` in a replacement text has a meaning.
  return entry
    .replace(`**Chốt BXH** — ${PENDING_STANDINGS}`, () => `**Chốt BXH** — ${FINAL_STANDINGS}`)
    .replace("\n**Ghi chú** — ", () => `\n${closing}\n\n**Ghi chú** — `);
}

export function renderStandings(standings: SessionStanding[]): string {
  const weighted = Boolean(standings[0]?.attendance);
  return table(
    "Bảng xếp hạng sau trận",
    weighted
      ? "Hạng sau|Hạng trước|Người chơi|Số trận đã tính|Điểm gốc trước|Điểm gốc sau|Mốc trận|Điểm phạt|Điểm BXH sau"
      : "Hạng sau|Hạng trước|Người chơi|Số trận đã tính|Điểm BXH trước|Điểm BXH sau",
    standings.map((s) => [
      s.rank!,
      s.rankBefore ?? "—",
      s.id,
      s.games!,
      signed(s.scoreBefore!),
      signed(s.score!),
      ...(s.attendance ? [
        s.attendance.reference, signed(-s.attendance.penalty), signed(s.attendance.finalScore),
      ] : []),
    ]),
  );
}
