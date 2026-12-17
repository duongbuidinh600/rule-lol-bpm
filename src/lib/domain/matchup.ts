export interface OpeningStandingRef {
  rank?: number | null;
  score: number | null;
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
): number {
  if (!player?.rank || !opponent?.rank) return 0;
  if (player.rank > opponent.rank) {
    return -matchup(opponent, player, otherGrade, grade) || 0;
  }
  const gradeIndex = GRADES.indexOf(grade as (typeof GRADES)[number]);
  const otherGradeIndex = GRADES.indexOf(otherGrade as (typeof GRADES)[number]);
  if (gradeIndex === -1 || otherGradeIndex === -1) {
    throw new Error("Hạng chữ không hợp lệ");
  }
  const gap = opponent.rank - player.rank;
  const playerScore = player.score ?? 0;
  const opponentScore = opponent.score ?? 0;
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
