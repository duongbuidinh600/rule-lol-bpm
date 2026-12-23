/* Letter grades, and who earns MVP and ACE: section 3 of luat-cham-diem-lol.md. */
import type { ScoredRole } from "./performance";

export const GRADES = ["D", "C", "B", "A", "A+", "S", "S+"] as const;
export type Grade = (typeof GRADES)[number];

interface GradeScale {
  /** The lowest score of C, B, A, A+, S, and S+. */
  limits: readonly number[];
  max: number;
}

const LANE: GradeScale = { limits: [2.6, 4.1, 5.6, 6.3, 6.8, 7.9], max: 10 };
const SCALES: Record<ScoredRole, GradeScale> = {
  Top: LANE,
  Mid: LANE,
  ADC: LANE,
  Support: { limits: [46.8, 52.8, 60.5, 63.7, 66.6, 68.5], max: 100 },
  Rừng: { limits: [39.3, 53.5, 64.6, 66.8, 69.6, 71.7], max: 100 },
};

const gradeIndex = (role: ScoredRole, performance: number) =>
  SCALES[role].limits.filter((limit) => performance >= limit).length;

export const gradeFor = (role: ScoredRole, performance: number): Grade =>
  GRADES[gradeIndex(role, performance)];

/** The grade as a whole number plus how far the score is into that grade. */
function standing({ role, performance }: Graded): number {
  const { limits, max } = SCALES[role];
  const index = gradeIndex(role, performance);
  const bounds = [0, ...limits, max];
  const [low, high] = [bounds[index], bounds[index + 1]];
  // A full S+ stays below the next whole number, which no grade has.
  return index + (performance - low) / (high - low);
}

interface Graded {
  role: ScoredRole;
  performance: number;
}

/** MVP of the winning team, or ACE of the losing one. The first of equals. */
export function bestGraded<T extends Graded>(team: T[]): T {
  return team.reduce((best, person) =>
    standing(person) > standing(best) ? person : best,
  );
}
