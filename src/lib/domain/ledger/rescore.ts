import type { Match, SessionStanding } from "../types";
import { ATTENDANCE_RULE } from "../scoring/attendance";
import { TOP_THREE_RULE_FROM } from "../scoring/base-points";
import { numeric, parseTable } from "./markdown";

export const RESCORED_RULE = "Chấm lại theo luật Top 1–3 ngày 25/12/2026";

export const FULL_RESCORED_RULE = `Chấm lại theo toàn bộ luật ngày 25/12/2026 · ${ATTENDANCE_RULE}`;

// Only the four explicitly regraded matches use the later rules. The session
// tally still carries the real dates, scores and ranks through both closings.
export function scoringContext(
  match: Match,
  opening: Map<string, SessionStanding>,
  ledger: string,
) {
  const full = match.scoringRule === FULL_RESCORED_RULE;
  if (!full && match.scoringRule !== RESCORED_RULE) return { match, opening };
  // Only the score validator uses the effective date. The entry keeps its calendar date.
  const rules = full
    ? { match: { ...match, date: "2026-12-25" } }
    : { match, topThreeDate: TOP_THREE_RULE_FROM };
  if (match.date === "2026-12-22" && ["VN2-1679963552", "VN2-1679990803"].includes(match.id)) {
    return { ...rules, opening };
  }
  if (match.date !== "2026-12-24" || !["VN2-1681748586", "VN2-1681774590"].includes(match.id)) {
    throw new Error(`Không có quyết định chấm lại trận ${match.id}`);
  }

  // Both games were played against the original Dec 22 standings.
  const snapshot = new Map<string, SessionStanding>();
  const rows = parseTable(ledger, "Mốc chấm riêng cho buổi 24/12/2026");
  for (const row of rows) {
    const before = opening.get(row.ma_ho_so);
    const rank = numeric(row.hang);
    const score = numeric(row.diem);
    if (!before || rank !== snapshot.size + 1 || score == null || snapshot.has(before.id)) {
      throw new Error("Mốc chấm 24/12 không hợp lệ");
    }
    snapshot.set(before.id, { ...before, rank, score, attendance: undefined });
  }
  if (snapshot.size !== opening.size || !snapshot.size) {
    throw new Error("Thiếu mốc chấm 24/12");
  }
  return { ...rules, opening: snapshot };
}
