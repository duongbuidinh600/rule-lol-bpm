// Apply to the two players' confirmed standings immediately before the game.
export function matchup(player, opponent, grade, otherGrade) {
  if (!player?.rank || !opponent?.rank) return 0;
  if (player.rank > opponent.rank) return -matchup(opponent, player, otherGrade, grade) || 0;
  const grades = ["D", "C", "B", "A", "A+", "S", "S+"];
  if (!grades.includes(grade) || !grades.includes(otherGrade)) throw Error("Hạng chữ không hợp lệ");
  const gap = opponent.rank - player.rank;
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const [expected, floor, ceiling] = gap >= 8 ? [3, -0.6, 0]
    : gap >= 5 ? [2, -0.5, 0]
    : gap >= 3 ? [1, -0.4, 0.2]
    : [clamp((player.score - opponent.score) / 1.25, -2, 2), -0.4, 0.4];
  return clamp((grades.indexOf(grade) - grades.indexOf(otherGrade) - expected) * 0.2, floor, ceiling);
}
