import {
  metrics,
  sessionCommentary,
  type ReviewsInput,
} from "./analysis";
import { findActiveMember } from "./member-identity";
import type {
  Match,
  MatchPlayer,
  Member,
  MemberLatestSessionReview,
  MemberProfile,
  MemberRecentMatch,
  MemberRoleAggregate,
  SessionStanding,
} from "./types";

export interface MemberProfileContext {
  matches: Match[];
  /** The whole roster: which Member a participant is cannot be told from one Member. */
  roster: Member[];
  standings?: SessionStanding[];
  reviews?: ReviewsInput;
  /** Number of recent matches to include (default 6, clamped to 1..10). */
  recentMatches?: number;
}

const DEFAULT_RECENT_MATCHES = 6;
const MAX_RECENT_MATCHES = 10;
const RECENT_FORM_LENGTH = 10;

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

interface Appearance {
  match: Match;
  person: MatchPlayer;
  won: boolean | null;
  csPerMinute: number | null;
  damagePerMinute: number | null;
}

/** Matches played and won; the win rate is null before a decided Match. */
function tallyResults(appearances: Appearance[]) {
  const wins = appearances.filter((a) => a.won === true).length;
  const losses = appearances.filter((a) => a.won === false).length;
  const decided = wins + losses;
  return {
    games: appearances.length,
    wins,
    losses,
    winRate: decided > 0 ? roundTo((wins / decided) * 100, 1) : null,
  };
}

function aggregateBucket(
  appearances: Appearance[],
): Omit<MemberRoleAggregate, "role"> {
  const { games, wins, losses, winRate } = tallyResults(appearances);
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
    winRate: winRate ?? 0,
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
  const dates = [...new Set(appearances.map((a) => a.match.date))].sort((a, b) =>
    a < b ? 1 : a > b ? -1 : 0,
  );
  for (const date of dates) {
    const entries = appearances
      .filter((a) => a.match.date === date)
      .map(({ match, person }, index) => ({ match, person, index }));
    const verified = sessionCommentary({ entries }, reviews);
    if (verified) {
      const { title, summary, review } = verified;
      return { date, title, summary, review };
    }
  }
  return null;
}

function findAppearances(member: Member, context: MemberProfileContext): Appearance[] {
  return context.matches.flatMap((match) =>
    match.players
      .filter((person) => findActiveMember(person, context.roster)?.id === member.id)
      .map((person) => {
        const { csPerMinute, damagePerMinute } = metrics(match, person);
        const won =
          match.winner && person.team ? match.winner === person.team : null;
        return { match, person, won, csPerMinute, damagePerMinute };
      }),
  );
}

/** Where the Member stands: an Official Rank, or else the Admin's Estimated Rank. */
function standingOf(member: Member, context: MemberProfileContext) {
  const standings =
    context.standings ??
    context.matches.findLast((m) => m.standings.length > 0)?.standings ??
    [];
  const standing = standings.find(
    (row) => findActiveMember(row, context.roster)?.id === member.id,
  );
  const officialRank = standing?.rank ?? null;
  const { estimatedRank } = member;
  const isEstimate =
    officialRank === null &&
    typeof estimatedRank === "number" &&
    Number.isSafeInteger(estimatedRank) &&
    estimatedRank > 0;
  return {
    officialRank,
    estimatedRank: isEstimate ? estimatedRank : null,
    score: standing?.score ?? null,
    leaderboardGames: standing?.games ?? 0,
  };
}

/** The appearances per role or champion, most played first. */
function aggregateBy<K extends "role" | "champion">(
  appearances: Appearance[],
  key: K,
): Array<Record<K, string> & Omit<MemberRoleAggregate, "role">> {
  const names = [...new Set(appearances.map((a) => a.person[key]).filter(Boolean))];
  return names
    .map((name) => ({
      ...({ [key]: name } as Record<K, string>),
      ...aggregateBucket(appearances.filter((a) => a.person[key] === name)),
    }))
    .sort((a, b) => b.games - a.games || a[key].localeCompare(b[key], "vi"));
}

function toRecentMatch({ match, person, won, ...rates }: Appearance): MemberRecentMatch {
  const { kills, deaths, assists } = person;
  const { csPerMinute, damagePerMinute } = rates;
  return {
    matchId: match.id,
    date: match.date,
    team: person.team ?? null,
    role: person.role,
    champion: person.champion,
    winner: match.winner ?? null,
    won,
    kills,
    deaths,
    assists,
    kda:
      kills != null && deaths != null && assists != null
        ? `${kills}/${deaths}/${assists}`
        : "—",
    grade: person.grade,
    delta: person.delta,
    opponent: person.opponent,
    stats: {
      gold: person.stats?.gold ?? null,
      cs: person.stats?.cs ?? null,
      csPerMinute: csPerMinute != null ? roundTo(csPerMinute, 2) : null,
      damage: person.stats?.damage ?? null,
      damagePerMinute: damagePerMinute != null ? roundTo(damagePerMinute, 1) : null,
      vision: person.stats?.vision ?? null,
    },
  };
}

/**
 * Builds the Member Profile of an active Member.
 * Strictly internal custom-match performance — never includes external Riot solo-queue rank.
 */
export function buildMemberProfile(
  member: Member,
  context: MemberProfileContext,
): MemberProfile {
  const appearances = findAppearances(member, context);
  const recentLimit = clampRecentCount(context.recentMatches);
  return {
    id: member.id,
    name: member.name,
    sourceName: member.sourceName,
    tag: member.tag,
    accounts: [...member.accounts],
    roles: [...member.roles],
    ...standingOf(member, context),
    ...tallyResults(appearances),
    recentForm: appearances
      .map((a) => a.person.grade)
      .filter(Boolean)
      .slice(-RECENT_FORM_LENGTH),
    roleStats: aggregateBy(appearances, "role"),
    championStats: aggregateBy(appearances, "champion"),
    recentMatches: [...appearances].reverse().slice(0, recentLimit).map(toRecentMatch),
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
