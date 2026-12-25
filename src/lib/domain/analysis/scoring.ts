/* Checking the recorded score of a participant against its recorded parts. */
import { SCORE_LIMIT } from "../points";
import type { MatchPlayer, MatchScoreParts } from "../types";
import { fmt, signed, valid } from "./numbers";

export interface ScoreAudit {
  complete: boolean;
  calculated: number | null;
  /** Whether the calculated score is the recorded one; null when either is missing. */
  agrees: boolean | null;
  performance: number | null;
  parts: Partial<MatchScoreParts>;
}

/** The score that complete parts add up to. */
function calculateScore(parts: MatchScoreParts): number {
  const subtotal =
    (parts.base as number) + (parts.result as number) + (parts.matchup as number);
  const adjusted = subtotal * (subtotal > 0 ? (parts.multiplier as number) : 1);
  const factor = parts.rankGap?.multiplier ?? parts.responsibilityMultiplier ?? parts.topThreeMultiplier ?? 1;
  const prioritized = adjusted * factor + (parts.priority ?? 0);
  const bounded = Math.max(
    -SCORE_LIMIT,
    parts.noUpperCap ? prioritized : Math.min(SCORE_LIMIT, prioritized),
  );
  return parts.priority === undefined
    ? Math.round(bounded * 100) / 100
    : (Math.sign(bounded) * Math.round(Math.abs(bounded) * 100 + 1e-9)) / 100;
}

export function audit(
  person: Pick<MatchPlayer, "scoreParts"> & { delta?: number | null },
): ScoreAudit {
  const parts: Partial<MatchScoreParts> = person.scoreParts ?? {};
  const complete = [
    parts.base,
    parts.result,
    parts.matchup,
    parts.multiplier,
  ].every(valid);
  const calculated = complete ? calculateScore(parts as MatchScoreParts) : null;
  const agrees =
    calculated !== null && valid(person.delta)
      ? Math.abs(calculated - person.delta) < 0.005
      : null;
  return {
    complete,
    calculated,
    agrees,
    performance: valid(parts.performance) ? parts.performance : null,
    parts,
  };
}

/** Roles whose performance score is out of 100 instead of 10. */
const HUNDRED_POINT_ROLES = ["Rừng", "Support"];

export function scoreRows(person: MatchPlayer): Array<[string, string]> {
  const p = person.scoreParts ?? ({} as Partial<MatchScoreParts>);
  const scale = HUNDRED_POINT_ROLES.includes(person.role) ? "/100" : "/10";
  const points = (value: number | null | undefined) =>
    valid(value) ? signed(value) : "Chưa lưu";
  const rows: Array<[string, string]> = [
    ["Điểm hiệu suất", valid(p.performance) ? fmt(p.performance, 4) + scale : "Chưa lưu"],
    ["Hạng đã chốt", person.grade || "Chưa lưu"],
    ["Điểm cơ sở", points(p.base)],
    ["Điểm thắng/thua", points(p.result)],
    [p.topFourMatchup ? "Điểm đối đầu (Top 4)" : "Điểm đối đầu", points(p.matchup)],
    ["Hệ số vị trí", valid(p.multiplier) ? `×${fmt(p.multiplier, 2)}` : "Chưa lưu"],
  ];
  if (p.rankGap) {
    rows.push([`Chênh ${p.rankGap.places} hạng`, `×${fmt(p.rankGap.multiplier, 2)}`]);
  } else if (p.responsibilityMultiplier != null) {
    rows.push(["Trách nhiệm Top 1–4", `×${fmt(p.responsibilityMultiplier, 2)}`]);
  } else if (p.topThreeMultiplier != null) {
    rows.push(["Top 1–3 gặp hạng 5 trở xuống", `×${fmt(p.topThreeMultiplier, 2)}`]);
  }
  if (p.priority) {
    rows.push(["Ưu tiên cuối BXH", signed(p.priority)]);
  }
  rows.push(["Điểm trận đã chốt", signed(person.delta)]);
  return rows;
}

function auditStatus({ agrees }: ScoreAudit): string {
  if (agrees === true) return "Khớp điểm đã chốt.";
  if (agrees === false) return "Chênh lệch với điểm đã chốt, cần đối soát.";
  return "Chưa có điểm đã chốt để đối soát.";
}

export function scoreExplanation(person: MatchPlayer): string {
  const check = audit(person);
  if (!check.complete) {
    return "Chưa có đủ thành phần tính điểm gốc để kiểm chứng mức cộng/trừ. Chưa lưu không có nghĩa là 0; báo cáo giữ nguyên điểm đã chốt.";
  }
  const limit = fmt(SCORE_LIMIT, 2);
  const gap = check.parts.rankGap;
  const responsibility = check.parts.responsibilityMultiplier ?? check.parts.topThreeMultiplier;
  const adjustment = gap
    ? ` Cao hơn đối thủ ${gap.places} hạng nên nhân tiếp với ${fmt(gap.multiplier, 2)}.`
    : responsibility
      ? ` Theo hạng đầu buổi, nhân tiếp với hệ số trách nhiệm ${fmt(responsibility, 2)}.`
      : "";
  const matchupRule = check.parts.topFourMatchup
    ? " Cả hai cùng Top 4 đầu buổi nên chỉ tính điểm phạt đối đầu."
    : "";
  const formula = `Cộng điểm cơ sở, thắng/thua và đối đầu.${matchupRule} Nhân hệ số vị trí khi tổng dương${check.parts.priority ? ", rồi điều chỉnh theo ưu tiên cuối BXH" : ""}.${adjustment} Giới hạn ${check.parts.noUpperCap ? `điểm trừ ở −${limit}` : `từ −${limit} đến +${limit}`} và làm tròn hai chữ số.`;
  const unverified =
    check.performance === null
      ? " Chưa lưu điểm hiệu suất để kiểm chứng hạng chữ."
      : "";
  return `Tính lại từ thành phần đã lưu: ${signed(check.calculated)}. ${auditStatus(check)} Công thức: ${formula}${unverified}`;
}
