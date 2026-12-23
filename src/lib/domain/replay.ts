/* The end-of-game statistics of a replay (`statsJson` of a .rofl file) as Match facts. */
import { z } from "zod";
import { RecordingRefusal } from "./scoring/refusal";
import type { PerformanceFacts, ScoredRole } from "./scoring/performance";
import type { TeamObjectives, TeamSide } from "./types";
import { normalizeKey } from "./validators";

/** Replays write whole numbers as text. */
const count = z.union([z.int().min(0), z.string().regex(/^\d{1,12}$/)]);
/**
 * Half of a Riot ID, within Riot's length limit. It goes into the Markdown ledger, so it
 * must not hold markup, control characters, or any kind of line break.
 */
const riotName = (maxLength: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(maxLength)
    .regex(/^[^\p{Cc}\p{Zl}\p{Zp}|<>*`]+$/u);

/** A Riot ID as `GameName#TAG`, under the same limits. */
export const riotIdSchema = z.string().refine((value) => {
  const [name, tag, ...rest] = value.split("#");
  return (
    rest.length === 0 && riotName(16).safeParse(name).success && riotName(5).safeParse(tag).success
  );
}, "Write a Riot ID as GameName#TAG");

export const replayParticipantSchema = z.object({
  RIOT_ID_GAME_NAME: riotName(16),
  RIOT_ID_TAG_LINE: riotName(5),
  TEAM: z.union([z.enum(["100", "200"]), z.literal(100), z.literal(200)]),
  TEAM_POSITION: z.enum(["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY"]),
  WIN: z.enum(["Win", "Fail"]),
  SKIN: z.string().regex(/^[A-Za-z0-9]{1,30}$/),
  LEVEL: count,
  CHAMPIONS_KILLED: count,
  NUM_DEATHS: count,
  ASSISTS: count,
  GOLD_EARNED: count,
  MINIONS_KILLED: count,
  NEUTRAL_MINIONS_KILLED: count,
  VISION_SCORE: count,
  TOTAL_DAMAGE_DEALT_TO_CHAMPIONS: count,
  TOTAL_DAMAGE_DEALT_TO_OBJECTIVES: count,
  TOTAL_DAMAGE_DEALT_TO_TURRETS: count,
  TOTAL_DAMAGE_DEALT_TO_EPIC_MONSTERS: count,
  TURRET_TAKEDOWNS: count,
  FRIENDLY_TURRET_LOST: count,
  Missions_TakedownEpicMonsters: count,
  Missions_TakedownsBefore15Min: count,
  OBJECTIVES_STOLEN: count,
  OBJECTIVES_STOLEN_ASSISTS: count,
  TOTAL_TIME_CROWD_CONTROL_DEALT_TO_CHAMPIONS: count,
  TOTAL_HEAL_ON_TEAMMATES: count,
  TOTAL_DAMAGE_SHIELDED_ON_TEAMMATES: count,
  TOTAL_TIME_SPENT_DEAD: count,
  DRAGON_KILLS: count,
  BARON_KILLS: count,
  RIFT_HERALD_KILLS: count,
  HORDE_KILLS: count,
  ELDER_DRAGON_KILLS: count,
  ITEM0: count,
  ITEM1: count,
  ITEM2: count,
  ITEM3: count,
  ITEM4: count,
  ITEM5: count,
  ITEM6: count,
  ROLE_BOUND_ITEM: count,
  SUMMONER_SPELL_1: count,
  SUMMONER_SPELL_2: count,
  PERK0: count,
  PERK1: count,
  PERK2: count,
  PERK3: count,
  PERK4: count,
  PERK5: count,
  PERK_PRIMARY_STYLE: count,
  PERK_SUB_STYLE: count,
  STAT_PERK_0: count,
  STAT_PERK_1: count,
  STAT_PERK_2: count,
});

export type ReplayParticipant = z.infer<typeof replayParticipantSchema>;

export interface ReplayPerson extends PerformanceFacts {
  riotId: string;
  champion: string;
  won: boolean;
  level: number;
  items: number[];
  roleItem: number;
  spells: number[];
  runes: number[];
  primaryPath: number;
  secondaryPath: number;
  shards: number[];
}

const ROLES: Record<ReplayParticipant["TEAM_POSITION"], ScoredRole> = {
  TOP: "Top",
  JUNGLE: "Rừng",
  MIDDLE: "Mid",
  BOTTOM: "ADC",
  UTILITY: "Support",
};

const PLAYERS_PER_TEAM = 5;

function toPerson(row: ReplayParticipant): ReplayPerson {
  const n = (...fields: Array<keyof ReplayParticipant>) =>
    fields.map((field) => Number(row[field]));
  const one = (field: keyof ReplayParticipant) => Number(row[field]);
  return {
    riotId: `${row.RIOT_ID_GAME_NAME}#${row.RIOT_ID_TAG_LINE}`,
    champion: row.SKIN,
    team: one("TEAM") === 100 ? "blue" : "red",
    role: ROLES[row.TEAM_POSITION],
    won: row.WIN === "Win",
    kills: one("CHAMPIONS_KILLED"),
    deaths: one("NUM_DEATHS"),
    assists: one("ASSISTS"),
    gold: one("GOLD_EARNED"),
    cs: one("MINIONS_KILLED") + one("NEUTRAL_MINIONS_KILLED"),
    vision: one("VISION_SCORE"),
    damage: one("TOTAL_DAMAGE_DEALT_TO_CHAMPIONS"),
    objectiveDamage: one("TOTAL_DAMAGE_DEALT_TO_OBJECTIVES"),
    turretDamage: one("TOTAL_DAMAGE_DEALT_TO_TURRETS"),
    turretTakedowns: one("TURRET_TAKEDOWNS"),
    epicDamage: one("TOTAL_DAMAGE_DEALT_TO_EPIC_MONSTERS"),
    epicTakedowns: one("Missions_TakedownEpicMonsters"),
    steals: one("OBJECTIVES_STOLEN"),
    stealAssists: one("OBJECTIVES_STOLEN_ASSISTS"),
    crowdControl: one("TOTAL_TIME_CROWD_CONTROL_DEALT_TO_CHAMPIONS"),
    heal: one("TOTAL_HEAL_ON_TEAMMATES"),
    shield: one("TOTAL_DAMAGE_SHIELDED_ON_TEAMMATES"),
    secondsDead: one("TOTAL_TIME_SPENT_DEAD"),
    takedownsBefore15: one("Missions_TakedownsBefore15Min"),
    level: one("LEVEL"),
    items: n("ITEM0", "ITEM1", "ITEM2", "ITEM3", "ITEM4", "ITEM5", "ITEM6"),
    roleItem: one("ROLE_BOUND_ITEM"),
    spells: n("SUMMONER_SPELL_1", "SUMMONER_SPELL_2"),
    runes: n("PERK0", "PERK1", "PERK2", "PERK3", "PERK4", "PERK5"),
    primaryPath: one("PERK_PRIMARY_STYLE"),
    secondaryPath: one("PERK_SUB_STYLE"),
    shards: n("STAT_PERK_0", "STAT_PERK_1", "STAT_PERK_2"),
  };
}

const total = (people: ReplayPerson[], key: "kills" | "deaths") =>
  people.reduce((sum, person) => sum + person[key], 0);

function assertTeam(team: ReplayPerson[], other: ReplayPerson[]): void {
  if (
    team.length !== PLAYERS_PER_TEAM ||
    new Set(team.map((person) => person.role)).size !== PLAYERS_PER_TEAM
  ) {
    throw new RecordingRefusal(
      "Each TEAM needs one of each position: TOP, JUNGLE, MIDDLE, BOTTOM, UTILITY.",
    );
  }
  // A death without a kill is possible (an execution), a kill without a death is not.
  if (total(team, "kills") > total(other, "deaths")) {
    throw new RecordingRefusal(
      "One team has more kills than the other team has deaths. Copy the statistics again.",
    );
  }
}

/** The ten people of a Match, blue team first, once the statistics fit together. */
export function parseReplay(rows: ReplayParticipant[]): ReplayPerson[] {
  if (rows.length !== 2 * PLAYERS_PER_TEAM) {
    throw new RecordingRefusal(`A Match has 10 participants, not ${rows.length}.`);
  }
  const people = rows.map(toPerson);
  if (new Set(people.map((p) => normalizeKey(p.riotId))).size !== people.length) {
    throw new RecordingRefusal("A Riot ID is listed twice.");
  }
  const blue = people.filter((person) => person.team === "blue");
  const red = people.filter((person) => person.team === "red");
  assertTeam(blue, red);
  assertTeam(red, blue);
  const winners = people.filter((person) => person.won);
  if (
    winners.length !== PLAYERS_PER_TEAM ||
    winners.some((person) => person.team !== winners[0].team)
  ) {
    throw new RecordingRefusal("WIN must name exactly one winner: all five of one TEAM.");
  }
  return [...blue, ...red];
}

/** What each team took. A team's turrets are the ones that the other team lost. */
export function parseObjectives(
  rows: ReplayParticipant[],
): Record<TeamSide, TeamObjectives> {
  const side = (code: number): TeamObjectives => {
    const team = rows.filter((row) => Number(row.TEAM) === code);
    const others = rows.filter((row) => Number(row.TEAM) !== code);
    const sum = (field: keyof ReplayParticipant) =>
      team.reduce((acc, row) => acc + Number(row[field]), 0);
    return {
      tru: Math.max(...others.map((row) => Number(row.FRIENDLY_TURRET_LOST))),
      rong: sum("DRAGON_KILLS"),
      baron: sum("BARON_KILLS"),
      su_gia: sum("RIFT_HERALD_KILLS"),
      bo_hu_khong: sum("HORDE_KILLS"),
      rong_ngan_tuoi: sum("ELDER_DRAGON_KILLS"),
    };
  };
  return { blue: side(100), red: side(200) };
}
