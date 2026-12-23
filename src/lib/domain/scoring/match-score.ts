/* The points of one participant in one Match: section 4 of luat-cham-diem-lol.md. */
import { ROLE_MULTIPLIERS } from "../ledger/scoring";
import { SCORE_LIMIT } from "../points";
import { priorityBreakdown, priorityPosition, priorityScore } from "../priority";
import type { SessionStanding } from "../types";
import type { Grade } from "./grades";
import type { ScoredRole } from "./performance";
import { RecordingRefusal } from "./refusal";

const RESULT_POINTS = 0.25;

// Columns: ranks 1-3, balanced, ranks 8-10.
const BASE_POINTS: Record<Grade, readonly [number, number, number]> = {
  "S+": [1.85, 1.85, 2.1],
  S: [1.6, 1.6, 1.85],
  "A+": [1.2, 1.2, 1.5],
  A: [0.8, 0.8, 1.1],
  B: [0, 0, 0],
  C: [-1.25, -0.75, -0.75],
  D: [-2, -1.5, -1.5],
};

function basePoints(rank: number | null, grade: Grade): number {
  const [top, balanced, low] = BASE_POINTS[grade];
  if (rank !== null && rank <= 3) return top;
  return rank !== null && rank >= 8 && rank <= 10 ? low : balanced;
}

export interface MatchScoreInput {
  /** Participant reference in the opening standings. */
  id: string;
  role: ScoredRole;
  grade: Grade;
  won: boolean;
  matchup: number;
  /** The standings the Session opened with, by participant reference. */
  opening: Map<string, SessionStanding>;
}

export interface MatchScore {
  base: number;
  result: number;
  multiplier: number;
  delta: number;
}

/** Rounds a half away from zero, as the ledger does. */
function roundPoints(value: number): number {
  const cents = Math.round(Math.abs(value) * 100 + 1e-9);
  return (Math.sign(value) * cents) / 100 || 0;
}

export function matchScore(input: MatchScoreInput): MatchScore {
  const { id, role, grade, won, matchup, opening } = input;
  const rank = opening.get(id)?.rank ?? null;
  const result = won ? RESULT_POINTS : -RESULT_POINTS;
  const multiplier = ROLE_MULTIPLIERS.get(role)!;
  const position = priorityPosition(opening, id);
  if (position === null) {
    throw new RecordingRefusal(
      `${id} is tied for one of the last three places of the opening Leaderboard. The rules do not say yet who gets which Bottom-Three Priority (section 7), so the group must decide first.`,
    );
  }
  if (position) {
    // Someone in the bottom three has a rank.
    const parts = { result, matchup, multiplier };
    const { base } = priorityBreakdown(position, rank!, grade, parts);
    const delta = priorityScore(position, rank!, grade, parts) || 0;
    return { base, result, multiplier, delta };
  }
  const base = basePoints(rank, grade);
  const sum = base + result + matchup;
  const points = sum > 0 ? sum * multiplier : sum;
  const delta = roundPoints(Math.min(SCORE_LIMIT, Math.max(-SCORE_LIMIT, points)));
  return { base, result, multiplier, delta };
}
