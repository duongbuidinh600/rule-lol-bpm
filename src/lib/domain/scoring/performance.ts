/* Performance score by role: section 2 of luat-cham-diem-lol.md. */
import type { TeamSide } from "../types";

export type LaneRole = "Top" | "Mid" | "ADC";
export type ComponentRole = "Rừng" | "Support";
export type ScoredRole = LaneRole | ComponentRole;

export interface PerformanceFacts {
  team: TeamSide;
  role: ScoredRole;
  kills: number;
  deaths: number;
  assists: number;
  gold: number;
  cs: number;
  vision: number;
  damage: number;
  objectiveDamage: number;
  turretDamage: number;
  turretTakedowns: number;
  epicDamage: number;
  epicTakedowns: number;
  steals: number;
  stealAssists: number;
  crowdControl: number;
  heal: number;
  shield: number;
  secondsDead: number;
  takedownsBefore15: number;
}

interface Rated {
  person: PerformanceFacts;
  opponent: PerformanceFacts;
  team: PerformanceFacts[];
  enemies: PerformanceFacts[];
  minutes: number;
}

const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n));

/** Rounds a half up, although 1.005 is stored as slightly less. */
const round = (value: number, digits: number) => {
  const scale = 10 ** digits;
  return Math.round(value * scale + 1e-9) / scale;
};

const sum = (people: PerformanceFacts[], key: "kills" | "gold" | "damage") =>
  people.reduce((total, person) => total + person[key], 0);

const share = (part: number, whole: number) => (whole === 0 ? 0 : part / whole);

/** `R(x, y, c)` of the rules. */
const versus = (x: number, y: number, c: number) => share(x - y, x + y + c);

const LANE_POINTS: Record<LaneRole, number> = { Top: 0, Mid: 0.07, ADC: 0.13 };

function laneScore({ person: p, opponent: o, team, enemies, minutes }: Rated): number {
  const takedowns = p.kills + p.assists;
  const teamKills = sum(team, "kills");
  const raw =
    1.926 +
    LANE_POINTS[p.role as LaneRole] +
    2.48 * Math.min(2, takedowns / minutes) -
    (5.58 * p.deaths) / minutes +
    2.32 * share(takedowns, teamKills) +
    2.62 * versus(teamKills, sum(enemies, "kills"), 10) +
    4.95 * share(p.gold, sum(team, "gold")) +
    4.25 * share(p.damage, sum(team, "damage")) +
    0.33 * versus(p.gold, o.gold, 0) +
    0.12 * versus(p.damage, o.damage, 1000) +
    0.25 * versus(p.vision, o.vision, 10) +
    0.04 * versus(p.objectiveDamage, o.objectiveDamage, 2500) +
    0.076 * Math.max(0, 25 - minutes);
  return clamp(raw, 0, 10);
}

const COMPONENT_RULES: Record<
  ComponentRole,
  { weights: readonly number[]; damagePerMinute: number; csPerMinute: number }
> = {
  // KDA, KP, damage, vision, CS, epic monsters, turrets, utility, survival, after minute 15
  Support: {
    weights: [7, 12, 5, 24, 3, 10, 4, 24, 8, 3],
    damagePerMinute: 360,
    csPerMinute: 1.8,
  },
  Rừng: {
    weights: [12, 18, 11, 10, 11, 10, 4, 9, 9, 6],
    damagePerMinute: 550,
    csPerMinute: 5.4,
  },
};

/** The score of a component without data. */
const NEUTRAL = 50;

/** Takedowns after minute 15, or null when the statistics cannot tell. */
function lateTakedowns(p: PerformanceFacts, minutes: number): number | null {
  const late = p.kills + p.assists - p.takedownsBefore15;
  return minutes >= 15 && late >= 0 ? late : null;
}

function components(
  p: PerformanceFacts,
  teamKills: number,
  minutes: number,
): Array<number | null> {
  const rule = COMPONENT_RULES[p.role as ComponentRole];
  const takedowns = p.kills + p.assists;
  const late = lateTakedowns(p, minutes);
  const values = [
    20 * round(takedowns / Math.max(1, p.deaths), 3),
    teamKills === 0 ? null : 100 * round(takedowns / teamKills, 4),
    (65 * p.damage) / minutes / rule.damagePerMinute,
    (100 * p.vision) / (1.2 * Math.max(1, minutes)),
    (65 * p.cs) / minutes / rule.csPerMinute,
    10 * (p.epicDamage / 12000 + 2 * p.epicTakedowns + 3 * p.steals + p.stealAssists),
    12.5 * (p.turretDamage / 8000 + 2 * p.turretTakedowns),
    20 * (p.crowdControl / 100 + p.heal / 8000 + p.shield / 8000),
    100 * (1 - p.secondsDead / Math.max(1, minutes * 60)),
    late === null ? null : (200 * late) / Math.max(1, minutes - 15),
  ];
  return values.map((value) =>
    value === null ? null : round(clamp(value, 0, 100), 2),
  );
}

/** Half the own component, half how it compares with the opponent's. */
function compared(own: number | null, other: number | null): number {
  if (own === null) return NEUTRAL;
  if (other === null) return own;
  return round(clamp(0.5 * own + 0.5 * (50 + 0.5 * (own - other)), 0, 100), 2);
}

function componentScore({ person, opponent, team, enemies, minutes }: Rated): number {
  const own = components(person, sum(team, "kills"), minutes);
  const other = components(opponent, sum(enemies, "kills"), minutes);
  const { weights } = COMPONENT_RULES[person.role as ComponentRole];
  return weights.reduce(
    (total, weight, i) => total + (weight * compared(own[i], other[i])) / 100,
    0,
  );
}

/**
 * The performance scores of the ten people of a Match, in their order: 0-10 for Top, Mid,
 * and ADC, 0-100 for the jungle and Support. Each team has every role once.
 */
export function performanceScores(
  people: PerformanceFacts[],
  gameLengthMs: number,
): number[] {
  return people.map((person) => {
    const team = people.filter((other) => other.team === person.team);
    const enemies = people.filter((other) => other.team !== person.team);
    const opponent = enemies.find((other) => other.role === person.role)!;
    const rated = { person, opponent, team, enemies, minutes: gameLengthMs / 60_000 };
    const score =
      person.role in COMPONENT_RULES ? componentScore(rated) : laneScore(rated);
    // Far finer than any limit, and hides float drift such as 63.699999999999996.
    return round(score, 8);
  });
}
