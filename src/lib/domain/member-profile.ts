import {
  metrics,
  sessionCommentary,
  type ReviewsInput,
} from "./analysis";
import { findActiveMemberForStanding } from "./team-split";
import type {
  Match,
  MatchPlayer,
  Member,
  MemberChampionAggregate,
  MemberLatestSessionReview,
  MemberProfile,
  MemberRecentMatch,
  MemberRoleAggregate,
  SessionStanding,
} from "./types";

export interface MemberProfileContext {
  matches: Match[];
  standings?: SessionStanding[];
  reviews?: ReviewsInput;
  /** Number of recent matches to include (default 6, clamped to 1..10). */
  recentMatches?: number;
}

const DEFAULT_RECENT_MATCHES = 6;
const MAX_RECENT_MATCHES = 10;

function normalizeIdentity(value: string): string {
  return value.normalize("NFC").trim().toLocaleLowerCase("vi");
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function average(values: Array<number | null | undefined>, decimals: number): number | null {
  const valid = values.filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v),
  );
  if (!valid.length) return null;
  const sum = valid.reduce((acc, v) => acc + v, 0);
  return roundTo(sum / valid.length, decimals);
}

function clampRecentCount(value?: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_RECENT_MATCHES;
  }
  const int = Math.floor(value);
  return Math.min(MAX_RECENT_MATCHES, Math.max(1, int));
}

function belongsToMember(player: MatchPlayer, member: Member): boolean {
  if (player.playerId && player.playerId === member.id) return true;
  if (player.id === member.id) return true;
  const memberKeys = new Set(
    [member.id, member.name, member.sourceName, ...member.accounts]
      .filter(Boolean)
      .map(normalizeIdentity),
  );
  return (
    memberKeys.has(normalizeIdentity(player.id)) ||
    memberKeys.has(normalizeIdentity(player.name))
  );
}

interface Appearance {
  game: Match;
  person: MatchPlayer;
  won: boolean | null;
  csPerMinute: number | null;
  damagePerMinute: number | null;
}

function aggregateBucket(
  appearances: Appearance[],
): Omit<MemberRoleAggregate, "role"> {
  const games = appearances.length;
  const wins = appearances.filter((a) => a.won === true).length;
  const losses = appearances.filter((a) => a.won === false).length;
  const decided = wins + losses;
  const winRate = decided > 0 ? roundTo((wins / decided) * 100, 1) : 0;

  const avgKills = average(appearances.map((a) => a.person.kills), 2);
  const avgDeaths = average(appearances.map((a) => a.person.deaths), 2);
  const avgAssists = average(appearances.map((a) => a.person.assists), 2);
  const kdaRatios = appearances
    .map((a) => {
      const { kills, deaths, assists } = a.person;
      if (
        typeof kills !== "number" ||
        typeof deaths !== "number" ||
        typeof assists !== "number"
      ) {
        return null;
      }
      return (kills + assists) / Math.max(1, deaths);
    });

  return {
    games,
    wins,
    losses,
    winRate,
    avgKills,
    avgDeaths,
    avgAssists,
    avgKda: average(kdaRatios, 2),
    avgGold: average(appearances.map((a) => a.person.stats?.gold), 1),
    avgCs: average(appearances.map((a) => a.person.stats?.cs), 1),
    avgCsPerMinute: average(appearances.map((a) => a.csPerMinute), 2),
    avgDamage: average(appearances.map((a) => a.person.stats?.damage), 1),
    avgDamagePerMinute: average(appearances.map((a) => a.damagePerMinute), 1),
    avgVision: average(appearances.map((a) => a.person.stats?.vision), 1),
    grades: appearances.map((a) => a.person.grade).filter(Boolean),
  };
}

function findLatestVerifiedReview(
  appearances: Appearance[],
  reviews?: ReviewsInput,
): MemberLatestSessionReview | null {
  if (!reviews || !appearances.length) return null;
  const byDate = new Map<string, Appearance[]>();
  for (const appearance of appearances) {
    const list = byDate.get(appearance.game.date);
    if (list) list.push(appearance);
    else byDate.set(appearance.game.date, [appearance]);
  }
  const datesDesc = [...byDate.keys()].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  for (const date of datesDesc) {
    const entries = byDate.get(date)!.map((a, index) => ({
      game: a.game,
      person: a.person,
      index,
    }));
    const verified = sessionCommentary({ entries }, reviews);
    if (verified) {
      return {
        date,
        title: verified.title,
        summary: verified.summary,
        review: verified.review,
      };
    }
  }
  return null;
}

/**
 * Builds an internal BPM LoL Member Profile dossier for an active Member.
 * Strictly internal custom-match performance — never includes external Riot solo-queue rank.
 */
export function buildMemberProfile(
  member: Member,
  context: MemberProfileContext,
): MemberProfile {
  const standings =
    context.standings ??
    [...context.matches].reverse().find((m) => m.standings.length > 0)?.standings ??
    [];
  const recentLimit = clampRecentCount(context.recentMatches);

  const standing = standings.find(
    (row) => findActiveMemberForStanding(row, [member])?.id === member.id,
  );
  const officialRank = standing?.rank ?? null;
  const estimatedRank =
    officialRank === null &&
    typeof member.estimatedRank === "number" &&
    Number.isSafeInteger(member.estimatedRank) &&
    member.estimatedRank > 0
      ? member.estimatedRank
      : null;

  const appearances: Appearance[] = [];
  for (const game of context.matches) {
    for (const person of game.players) {
      if (!belongsToMember(person, member)) continue;
      const computed = metrics(game, person);
      const won =
        game.winner && person.team ? game.winner === person.team : null;
      appearances.push({
        game,
        person,
        won,
        csPerMinute: computed.csPerMinute,
        damagePerMinute: computed.damagePerMinute,
      });
    }
  }

  const games = appearances.length;
  const wins = appearances.filter((a) => a.won === true).length;
  const losses = appearances.filter((a) => a.won === false).length;
  const decided = wins + losses;
  const winRate = decided > 0 ? roundTo((wins / decided) * 100, 1) : null;

  const byRole = new Map<string, Appearance[]>();
  const byChampion = new Map<string, Appearance[]>();
  for (const app of appearances) {
    if (app.person.role) {
      const list = byRole.get(app.person.role) ?? [];
      list.push(app);
      byRole.set(app.person.role, list);
    }
    if (app.person.champion) {
      const list = byChampion.get(app.person.champion) ?? [];
      list.push(app);
      byChampion.set(app.person.champion, list);
    }
  }

  const roleStats: MemberRoleAggregate[] = [...byRole.entries()]
    .map(([role, list]) => ({ role, ...aggregateBucket(list) }))
    .sort((a, b) => b.games - a.games || a.role.localeCompare(b.role, "vi"));

  const championStats: MemberChampionAggregate[] = [...byChampion.entries()]
    .map(([champion, list]) => ({ champion, ...aggregateBucket(list) }))
    .sort((a, b) => b.games - a.games || a.champion.localeCompare(b.champion, "vi"));

  const recentMatches: MemberRecentMatch[] = [...appearances]
    .reverse()
    .slice(0, recentLimit)
    .map((app) => ({
      matchId: app.game.id,
      date: app.game.date,
      team: app.person.team ?? null,
      role: app.person.role,
      champion: app.person.champion,
      winner: app.game.winner ?? null,
      won: app.won,
      kills: app.person.kills,
      deaths: app.person.deaths,
      assists: app.person.assists,
      kda:
        app.person.kills != null &&
        app.person.deaths != null &&
        app.person.assists != null
          ? `${app.person.kills}/${app.person.deaths}/${app.person.assists}`
          : "—",
      grade: app.person.grade,
      delta: app.person.delta,
      opponent: app.person.opponent,
      stats: {
        gold: app.person.stats?.gold ?? null,
        cs: app.person.stats?.cs ?? null,
        csPerMinute:
          app.csPerMinute != null ? roundTo(app.csPerMinute, 2) : null,
        damage: app.person.stats?.damage ?? null,
        damagePerMinute:
          app.damagePerMinute != null ? roundTo(app.damagePerMinute, 1) : null,
        vision: app.person.stats?.vision ?? null,
      },
    }));

  const recentForm = appearances
    .map((a) => a.person.grade)
    .filter(Boolean)
    .slice(-10);

  return {
    id: member.id,
    name: member.name,
    sourceName: member.sourceName,
    tag: member.tag,
    accounts: [...member.accounts],
    roles: [...member.roles],
    officialRank,
    estimatedRank,
    score: standing?.score ?? null,
    leaderboardGames: standing?.games ?? 0,
    games,
    wins,
    losses,
    winRate,
    recentForm,
    roleStats,
    championStats,
    recentMatches,
    latestSessionReview: findLatestVerifiedReview(appearances, context.reviews),
  };
}

export function buildMemberProfiles(
  members: Member[],
  context: MemberProfileContext,
): MemberProfile[] {
  return members
    .filter((member) => !member.archived)
    .map((member) => buildMemberProfile(member, context));
}
