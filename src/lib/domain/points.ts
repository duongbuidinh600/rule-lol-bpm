/** Scores are summed in whole cents so that float drift never shows up. */
export const toCents = (points: number): number => Math.round(points * 100);

/** A Match moves a score by at most this much, either way. */
export const SCORE_LIMIT = 2.5;
