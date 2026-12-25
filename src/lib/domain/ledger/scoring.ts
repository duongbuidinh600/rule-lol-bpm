/* Enforces the scoring rules that were in force on the date of a Match. */
import { isTopFourMatchup, matchup } from "../matchup";
import { basePoints, TOP_THREE_RULE_FROM } from "../scoring/base-points";
import { rankAdjustment, TOP_FOUR_RESPONSIBILITY_FROM } from "../scoring/rank-adjustment";
import { audit } from "../analysis/scoring";
import { priorityBreakdown, priorityPosition, priorityScore } from "../priority";
import type { Match, MatchPlayer, SessionStanding } from "../types";

/** From this date on, the matchup points of a participant are checked. */
const MATCHUP_RULE_FROM = "2026-12-15";
/** From this date on, role multipliers and the bottom-of-table priority are checked. */
export const PRIORITY_RULE_FROM = "2026-12-17";

export const ROLE_MULTIPLIERS = new Map<string, number>([
  ["Top", 1.05],
  ["Rừng", 1.05],
  ["Mid", 1.05],
  ["ADC", 1.05],
  ["Support", 0.8],
]);

interface ScoringContext {
  match: Match;
  topThreeDate?: string;
  /** The standings the Session opened with, by participant reference. */
  opening: Map<string, SessionStanding>;
}

export interface ScoredPlayer {
  player: MatchPlayer;
  warning?: string;
}

function assertRoleMultiplier({ match }: ScoringContext, p: MatchPlayer): void {
  const multiplier = ROLE_MULTIPLIERS.get(p.role);
  if (multiplier == null) {
    throw new Error(`${match.id} · Vị trí của ${p.name} không hợp lệ: ${p.role}`);
  }
  if (p.scoreParts?.multiplier !== multiplier) {
    throw new Error(
      `${match.id} · ${p.name} (${p.role}) cần hệ số vị trí ${multiplier.toFixed(2).replace(".", ",")}`,
    );
  }
}

function checkedOpponentRank({ match, opening }: ScoringContext, p: MatchPlayer): number | null {
  const other = match.players.find(
    (q) => q.team !== p.team && q.role === p.role && q.name === p.opponent,
  );
  const expected = other
    ? matchup(opening.get(p.id), opening.get(other.id), p.grade, other.grade, match.date)
    : 0;
  if (p.matchup == null || Math.abs(p.matchup - expected) > 1e-8) {
    throw new Error(`${match.id} · ${p.name} cần điểm đối đầu ${expected}`);
  }
  return other ? opening.get(other.id)?.rank ?? null : null;
}

/** The participant with the priority parts of the score filled in. */
function applyPriority(
  { match, opening, topThreeDate = match.date }: ScoringContext,
  p: MatchPlayer,
  opponentRank: number | null,
): ScoredPlayer {
  const position = priorityPosition(opening, p.id);
  if (!p.scoreParts) {
    throw new Error(`${match.id} · Thiếu thành phần điểm của ${p.name}`);
  }
  const parts = { ...p.scoreParts, priority: 0, noUpperCap: Boolean(position) };
  const rank = opening.get(p.id)?.rank ?? null;
  if (isTopFourMatchup(match.date, rank, opponentRank)) parts.topFourMatchup = true;
  const player = { ...p, scoreParts: parts };
  if (position === null) {
    const warning = `${match.id} · ${p.name} đồng hạng cuối bảng, cần đối chiếu ưu tiên thủ công.`;
    return { player, warning };
  }
  if (!position) {
    const subtotal = (parts.base ?? 0) + (parts.result ?? 0) + (parts.matchup ?? 0);
    const { factor, gap } = rankAdjustment(match.date, rank, opponentRank, subtotal, topThreeDate);
    if (gap != null) parts.rankGap = { places: gap, multiplier: factor };
    else if (factor !== 1) {
      if (match.date >= TOP_FOUR_RESPONSIBILITY_FROM) parts.responsibilityMultiplier = factor;
      else parts.topThreeMultiplier = factor;
    }
    const topThree = topThreeDate >= TOP_THREE_RULE_FROM && rank != null && rank <= 3;
    if (topThree && (p.grade === "B" || p.grade === "C" || p.grade === "D")) {
      const expected = basePoints(rank, p.grade, topThreeDate);
      if (parts.base !== expected) {
        throw new Error(`${match.id} · ${p.name} cần điểm cơ sở ${expected}`);
      }
    }
    if ((topThree || parts.topFourMatchup || factor !== 1) && !audit(player).agrees) {
      throw new Error(`${match.id} · Điểm trận của ${p.name} không khớp với các thành phần`);
    }
    return { player };
  }

  if (rank == null) throw new Error(`${match.id} · Thiếu hạng đầu buổi của ${p.name}`);
  const delta = priorityScore(position, rank, p.grade, parts);
  if (p.delta !== delta) {
    throw new Error(`${match.id} · ${p.name} cần điểm sau ưu tiên ${delta}`);
  }
  const { base, priority } = priorityBreakdown(position, rank, p.grade, parts);
  if (parts.base !== base) {
    throw new Error(`${match.id} · ${p.name} cần điểm cơ sở ${base}`);
  }
  return {
    player: { ...p, scoreParts: { ...parts, priority: Number(priority.toFixed(10)) } },
  };
}

/** Checks one participant and returns it as the rules of that date record it. */
export function scorePlayer(
  context: ScoringContext,
  player: MatchPlayer,
): ScoredPlayer {
  const { date } = context.match;
  if (date < MATCHUP_RULE_FROM) return { player };
  if (date >= PRIORITY_RULE_FROM) assertRoleMultiplier(context, player);
  const opponentRank = checkedOpponentRank(context, player);
  return date >= PRIORITY_RULE_FROM ? applyPriority(context, player, opponentRank) : { player };
}
