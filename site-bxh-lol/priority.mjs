// Position is counted from the bottom of the full opening leaderboard, starting at 1.
export function priorityPosition(opening, id) {
  const player = opening.get(id);
  if (!player) return 0;
  const rows = [...opening.values()];
  const position = 1 + rows.filter(row => row.rank > player.rank).length;
  if (position > 3) return 0;
  // No tie-break rule has been agreed for these places.
  if (rows.some(row => row.id !== id && row.rank === player.rank)) return null;
  return position;
}

// Columns: base, ranks 8–10 base, then adjustments for last, second last and third last.
const rules = new Map([
  ["S+", [1.85, 2.10, 1.50, 1.30, 1.15]],
  ["S",  [1.60, 1.85, 1.50, 1.30, 1.15]],
  ["A+", [1.20, 1.50, 1.40, 1.25, 1.10]],
  ["A",  [0.80, 1.10, 1.30, 1.20, 1.10]],
  ["B",  [0,    0,    0.25, 0.15, 0.10]],
  ["C",  [-0.75,-0.75,0.60, 0.75, 0.85]],
  ["D",  [-1.50,-1.50,0.75, 0.85, 0.95]]
]);

export function priorityBreakdown(position, rank, grade, {result, matchup, multiplier}) {
  if (![1, 2, 3].includes(position) || !rules.has(grade) ||
      ![result, matchup, multiplier].every(Number.isFinite)) {
    throw Error("Thiếu dữ liệu tính điểm ưu tiên cuối bảng");
  }
  const [base, boosted, ...adjustments] = rules.get(grade);
  const adjust = adjustments[position - 1];
  function score(points) {
    const sum = points + result + matchup;
    return sum > 0 ? sum * multiplier : sum;
  }
  const subtotal = score(base);
  let value = subtotal;
  if (grade === "B") value += adjust;
  else if (base * value > 0) value *= adjust;
  if (rank >= 8 && rank <= 10 && score(boosted) > value) {
    return { base: boosted, priority: 0, value: score(boosted) };
  }
  return { base, priority: value - subtotal, value };
}

export function priorityScore(position, rank, grade, parts) {
  const { value } = priorityBreakdown(position, rank, grade, parts);
  // Round halves away from zero, including negative scores such as -1.125.
  const cents = Math.round(Math.abs(value) * 100 + 1e-9);
  return Math.max(-2.50, Math.sign(value) * cents / 100);
}
