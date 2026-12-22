import type { Match, MatchPlayer, MatchPlayerStats, TeamSide } from "./types";

const ROLE_ORDER = ["top", "rừng", "mid", "adc", "support"];
const SIDES: TeamSide[] = ["blue", "red"];
const STAT_KEYS = ["gold", "cs", "damage", "vision"] as const;

export type StatTotals = Record<keyof MatchPlayerStats, number | null>;

export interface TeamGroup {
  side: TeamSide;
  /** Sorted Top to Support. */
  players: MatchPlayer[];
  won: boolean;
  kills: number | null;
  totals: StatTotals;
}

export type Award = "MVP" | "ACE";

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

function sumOf(values: Array<number | null | undefined>): number | null {
  return values.length && values.every(isNumber)
    ? values.reduce((total, value) => total + value, 0)
    : null;
}

function maxOf(values: Array<number | null | undefined>): number | null {
  const known = values.filter(isNumber);
  return known.length ? Math.max(...known) : null;
}

function roleIndex(role: string): number {
  const index = ROLE_ORDER.indexOf(role.toLocaleLowerCase("vi"));
  return index < 0 ? ROLE_ORDER.length : index;
}

function statsOf(
  players: MatchPlayer[],
  reduce: (values: Array<number | null | undefined>) => number | null,
): StatTotals {
  return Object.fromEntries(
    STAT_KEYS.map((key) => [key, reduce(players.map((p) => p.stats?.[key]))]),
  ) as StatTotals;
}

export function teamGroups(match: Match): TeamGroup[] {
  return SIDES.map((side) => {
    const players = match.players
      .filter((player) => player.team === side)
      .sort((a, b) => roleIndex(a.role) - roleIndex(b.role));
    return {
      side,
      players,
      won: match.winner === side,
      kills: match.kills[side],
      totals: statsOf(players, sumOf),
    };
  }).filter((team) => team.players.length > 0);
}

/** Highest value of each statistic in the Match, the full length of its meters. */
export function statMaxima(match: Match): StatTotals {
  return statsOf(match.players, maxOf);
}

export function kdaRatio({
  kills,
  deaths,
  assists,
}: Pick<MatchPlayer, "kills" | "deaths" | "assists">): number | null {
  if (!isNumber(kills) || !isNumber(deaths) || !isNumber(assists)) return null;
  return (kills + assists) / Math.max(1, deaths);
}

export function awardOf(match: Match, participantId: string): Award | null {
  if (participantId === match.mvp) return "MVP";
  return participantId === match.ace ? "ACE" : null;
}
