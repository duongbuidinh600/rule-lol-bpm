/** Text colour of a score change: gained, lost, or neither. */
export function scoreTone(value: number | null | undefined): string {
  if (!value) return "text-esports-muted";
  return value > 0 ? "text-esports-gain" : "text-esports-loss";
}
