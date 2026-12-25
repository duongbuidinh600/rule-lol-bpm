export interface OpeningStandingRef {
  rank?: number | null;
  score: number | null;
  attendance?: { finalScore: number };
}

const TOP_FOUR_RULE_FROM = "2026-12-25";

export function isTopFourMatchup(
  date: string,
  rank: number | null | undefined,
  opponentRank: number | null | undefined,
): boolean {
  return date >= TOP_FOUR_RULE_FROM &&
    rank != null && rank >= 1 && rank <= 4 &&
    opponentRank != null && opponentRank >= 1 && opponentRank <= 4;
}

const GRADES = ["D", "C", "B", "A", "A+", "S", "S+"] as const;

function clamp(n: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, n));
}

/**
 * Computes lane matchup adjustment using the same confirmed opening standings
 * for every Match of a Session.
 */
export function matchup(
  player: OpeningStandingRef | undefined,
  opponent: OpeningStandingRef | undefined,
  grade: string,
  otherGrade: string,
  date: string,
): number {
  const points = rawMatchup(player, opponent, grade, otherGrade);
  // Apply the cap only after computing this player's side of the original pair.
  // Otherwise reversing the pair would cancel the other player's penalty.
  return isTopFourMatchup(date, player?.rank, opponent?.rank) ? Math.min(0, points) : points;
}

function rawMatchup(
  player: OpeningStandingRef | undefined,
  opponent: OpeningStandingRef | undefined,
  grade: string,
  otherGrade: string,
): number {
  if (!player?.rank || !opponent?.rank) return 0;
  if (player.rank > opponent.rank) {
    return -rawMatchup(opponent, player, otherGrade, grade) || 0;
  }
  const gradeIndex = GRADES.indexOf(grade as (typeof GRADES)[number]);
  const otherGradeIndex = GRADES.indexOf(otherGrade as (typeof GRADES)[number]);
  if (gradeIndex === -1 || otherGradeIndex === -1) {
    throw new Error("Hạng chữ không hợp lệ");
  }
  const gap = opponent.rank - player.rank;
  const playerScore = player.attendance?.finalScore ?? player.score ?? 0;
  const opponentScore = opponent.attendance?.finalScore ?? opponent.score ?? 0;
  const [expected, floor, ceiling] =
    gap >= 8
      ? [3, -0.6, 0]
      : gap >= 5
        ? [2, -0.5, 0]
        : gap >= 3
          ? [1, -0.4, 0.2]
          : [clamp((playerScore - opponentScore) / 1.25, -2, 2), -0.4, 0.4];

  return clamp((gradeIndex - otherGradeIndex - expected) * 0.2, floor, ceiling);
}
