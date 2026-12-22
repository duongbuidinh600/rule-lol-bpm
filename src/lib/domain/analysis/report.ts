/* One participant's Match beside the opponent of the same role. */
import type { Match, MatchPlayer } from "../types";
import { normalizeKey } from "../validators";
import { metrics, type PlayerMetrics } from "./metrics";
import { difference, fmt, valid } from "./numbers";
import { audit, type ScoreAudit } from "./scoring";

export interface PlayerMatchReport {
  own: PlayerMetrics;
  other: PlayerMetrics | null;
  opponent: MatchPlayer | null;
  remarks: string[];
  missing: string[];
  rows: Array<[string, string, string]>;
  audit: ScoreAudit;
  goldDifference: number | null;
}

/** Roles that cannot be judged without the utility statistics. */
const UTILITY_ROLES = ["support", "rừng", "jungle"];

const UTILITY_LABELS: Array<[keyof NonNullable<MatchPlayer["utility"]>, string]> = [
  ["cc", "Khống chế tướng (giây)"],
  ["heal", "Hồi máu đồng đội"],
  ["shield", "Tạo khiên cho đồng đội"],
  ["dead", "Nằm xuống (giây)"],
  ["epicDamage", "Sát thương lên quái sử thi"],
  ["epic", "Tham gia hạ quái sử thi"],
];

function findOpponent(match: Match, person: MatchPlayer): MatchPlayer | null {
  const opposing = match.players.filter(
    (p) =>
      p.team !== person.team &&
      normalizeKey(p.role ?? "") === normalizeKey(person.role ?? ""),
  );
  const named = opposing.find(
    (p) => p.id === person.opponent || p.name === person.opponent,
  );
  return named ?? (opposing.length === 1 ? opposing[0] : null);
}

function damageRemark(match: Match, own: PlayerMetrics): string[] {
  if (
    valid(own.damage) &&
    match.players.every((p) => valid(p.stats?.damage)) &&
    own.damage === Math.max(...match.players.map((p) => p.stats!.damage as number))
  ) {
    return [`Sát thương lên tướng cao nhất trận (${fmt(own.damage)}).`];
  }
  return valid(own.damageShare)
    ? [`Đóng góp ${fmt(own.damageShare, 1)}% sát thương lên tướng của đội.`]
    : [];
}

function goldRemark(own: PlayerMetrics, other: PlayerMetrics | null): string[] {
  if (!valid(own.gold) || !valid(other?.gold)) return [];
  const gap = own.gold - other.gold;
  return [
    gap === 0
      ? "Vàng cuối trận bằng đối thủ cùng vị trí."
      : `${gap > 0 ? "Nhiều" : "Ít"} hơn đối thủ cùng vị trí ${fmt(Math.abs(gap))} vàng ở cuối trận.`,
  ];
}

function missingData(
  person: MatchPlayer,
  own: PlayerMetrics,
  opponent: MatchPlayer | null,
): string[] {
  const role = normalizeKey(person.role ?? "");
  const missing: string[] = [];
  if (!opponent) {
    missing.push("Chưa xác định được đối thủ cùng vị trí.");
  }
  if (!person.utility && UTILITY_ROLES.includes(role)) {
    missing.push(
      "Chưa lưu khống chế, hồi máu, tạo khiên, thời gian nằm xuống và đóng góp mục tiêu cá nhân để phân tích đủ theo vị trí.",
    );
  }
  if (Object.values(own).some((value) => value === null || value === "—")) {
    missing.push("Một số chỉ số thiếu dữ liệu; ô trống được giữ là —.");
  }
  return missing;
}

const percent = (value: number | null | undefined): string =>
  valid(value) ? `${fmt(value, 1)}%` : "—";

function comparisonRows(
  own: PlayerMetrics,
  other: PlayerMetrics | null,
): Array<[string, string, string]> {
  return [
    ["K/D/A", own.kda, other?.kda ?? "—"],
    ["Tham gia hạ gục", percent(own.kp), percent(other?.kp)],
    ["Vàng", fmt(own.gold), fmt(other?.gold)],
    ["Tỷ trọng vàng", percent(own.goldShare), percent(other?.goldShare)],
    ["CS", fmt(own.cs), fmt(other?.cs)],
    ["CS/phút", fmt(own.csPerMinute, 2), fmt(other?.csPerMinute, 2)],
    ["Sát thương tướng", fmt(own.damage), fmt(other?.damage)],
    ["Sát thương/phút", fmt(own.damagePerMinute), fmt(other?.damagePerMinute)],
    ["Tỷ trọng sát thương", percent(own.damageShare), percent(other?.damageShare)],
    ["Điểm tầm nhìn", fmt(own.vision), fmt(other?.vision)],
  ];
}

function utilityRows(
  person: MatchPlayer,
  opponent: MatchPlayer | null,
): Array<[string, string, string]> {
  if (!person.utility) return [];
  return UTILITY_LABELS.map(([key, label]) => [
    label,
    fmt(person.utility![key]),
    fmt(opponent?.utility?.[key]),
  ]);
}

export function report(match: Match, person: MatchPlayer): PlayerMatchReport {
  const opponent = findOpponent(match, person);
  const own = metrics(match, person);
  const other = opponent ? metrics(match, opponent) : null;
  const remarks = [
    ...damageRemark(match, own),
    ...(valid(own.kp) ? [`Tham gia ${fmt(own.kp, 1)}% số mạng hạ gục của đội.`] : []),
    ...(opponent ? goldRemark(own, other) : []),
  ];
  return {
    own,
    other,
    opponent,
    remarks,
    missing: missingData(person, own, opponent),
    rows: [...comparisonRows(own, other), ...utilityRows(person, opponent)],
    audit: audit(person),
    goldDifference: difference(own.gold, other?.gold),
  };
}
