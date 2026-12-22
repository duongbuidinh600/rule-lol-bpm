import type { MemberProfile } from "@/lib/domain/types";

/**
 * prepare_team_split sends ten profiles at once. These limits keep that answer
 * readable for a model however long the Match history gets, and drop the values a
 * recent Match would state twice.
 */
export const DETAILED_CHAMPIONS = 6;
const LATEST_GRADES = 10;

export function toProfileView(profile: MemberProfile) {
  const latestGrades = <T extends { grades: string[] }>(bucket: T): T => ({
    ...bucket,
    grades: bucket.grades.slice(-LATEST_GRADES),
  });
  // championStats arrives most played first.
  const { championStats } = profile;

  return {
    ...profile,
    roleStats: profile.roleStats.map(latestGrades),
    championStats: championStats.slice(0, DETAILED_CHAMPIONS).map(latestGrades),
    otherChampions: championStats
      .slice(DETAILED_CHAMPIONS)
      .map((entry) => entry.champion),
    recentMatches: profile.recentMatches.map(
      ({ kills, deaths, assists, winner, ...match }) => match,
    ),
  };
}
