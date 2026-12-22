import type { Match, MatchPlayer } from "../types";
import { fraction, sum, valid } from "./numbers";

export interface PlayerMetrics {
  kda: string;
  kp: number | null;
  gold: number | null;
  goldShare: number | null;
  cs: number | null;
  csPerMinute: number | null;
  damage: number | null;
  damagePerMinute: number | null;
  damageShare: number | null;
  vision: number | null;
}

export function metrics(match: Match, person: MatchPlayer): PlayerMetrics {
  const team = match.players.filter((p) => p.team === person.team);
  const minutes = valid(match.duration) && match.duration > 0 ? match.duration / 60 : null;
  const involvement =
    valid(person.kills) && valid(person.assists)
      ? person.kills + person.assists
      : null;
  const teamKills = person.team ? match.kills?.[person.team] : null;
  return {
    kda: [person.kills, person.deaths, person.assists].every(valid)
      ? `${person.kills}/${person.deaths}/${person.assists}`
      : "—",
    kp: fraction(involvement, teamKills, 100),
    gold: person.stats?.gold ?? null,
    goldShare: fraction(
      person.stats?.gold,
      sum(team.map((p) => p.stats?.gold)),
      100,
    ),
    cs: person.stats?.cs ?? null,
    csPerMinute: fraction(person.stats?.cs, minutes),
    damage: person.stats?.damage ?? null,
    damagePerMinute: fraction(person.stats?.damage, minutes),
    damageShare: fraction(
      person.stats?.damage,
      sum(team.map((p) => p.stats?.damage)),
      100,
    ),
    vision: person.stats?.vision ?? null,
  };
}
