import type { MemberProfile } from "@/lib/domain/types";

/*
 * These limits keep a profile readable for a model however long the Match history
 * gets, and drop the values a recent Match would state twice. prepare_team_split sends
 * ten profiles at once, so it also limits the champions.
 */
export const DETAILED_CHAMPIONS = 6;
const LATEST_GRADES = 10;

export function toProfileView(profile: MemberProfile, championLimit = Infinity) {
  const latestGrades = <T extends { grades: string[] }>(bucket: T): T => ({
    ...bucket,
    grades: bucket.grades.slice(-LATEST_GRADES),
  });
  // championStats arrives most played first.
  const { championStats } = profile;

  return {
    ...profile,
    roleStats: profile.roleStats.map(latestGrades),
    championStats: championStats.slice(0, championLimit).map(latestGrades),
    otherChampions: championStats
      .slice(championLimit)
      .map((entry) => entry.champion),
    recentMatches: profile.recentMatches.map(
      ({ kills, deaths, assists, winner, ...match }) => match,
    ),
  };
}
