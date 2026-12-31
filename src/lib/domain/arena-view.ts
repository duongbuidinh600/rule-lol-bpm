import { isNumber } from "./format";
import { teamGroups } from "./match-view";
import type { Match, MatchPlayer } from "./types";

export interface LanePair {
  role: string;
  blue?: MatchPlayer;
  red?: MatchPlayer;
}

/** The top three stand on a podium; fewer than three are ordinary rows. */
export function splitPodium<T>(rows: T[]): { podium: T[]; rest: T[] } {
  return rows.length < 3 ? { podium: [], rest: rows } : { podium: rows.slice(0, 3), rest: rows.slice(3) };
}

/** Opponents face each other by role. Whoever has no counterpart keeps a row of their own. */
export function lanePairs(match: Match): LanePair[] {
  const groups = teamGroups(match);
  const blue = groups.find((team) => team.side === "blue")?.players ?? [];
  const waiting = [...(groups.find((team) => team.side === "red")?.players ?? [])];

  const pairs: LanePair[] = blue.map((player) => {
    const index = waiting.findIndex((other) => other.role === player.role);
    const [red] = index < 0 ? [] : waiting.splice(index, 1);
    return { role: player.role, blue: player, ...(red && { red }) };
  });
  return [...pairs, ...waiting.map((red) => ({ role: red.role, red }))];
}

/** Percentages of a two-sided bar; empty unless both numbers are known. */
export function versusShare(
  blue: number | null | undefined,
  red: number | null | undefined,
): { blue: number; red: number } {
  if (!isNumber(blue) || !isNumber(red) || blue + red <= 0) return { blue: 0, red: 0 };
  const share = (blue / (blue + red)) * 100;
  return { blue: share, red: 100 - share };
}
