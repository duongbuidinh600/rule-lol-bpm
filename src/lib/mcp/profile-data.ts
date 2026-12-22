import type { ReviewsInput } from "@/lib/domain/analysis";
import { buildMemberProfiles } from "@/lib/domain/member-profile";
import type { Member, SessionStanding, Match } from "@/lib/domain/types";
import { hideArchivedOpponents } from "@/lib/mcp/archived";
import { toProfileView } from "@/lib/mcp/profile-view";
import type { Store } from "@/lib/ports/store";

export interface ProfileData {
  matches: Match[];
  standings: SessionStanding[];
  reviews: ReviewsInput;
}

/** Everything besides the roster that a Member Profile is built from. */
export async function loadProfileData(store: Store): Promise<ProfileData> {
  const [matches, latest, reviews] = await Promise.all([
    store.listMatches(),
    store.getLatestStandings(),
    store.listSessionReviews(),
  ]);
  return { matches, standings: latest?.standings ?? [], reviews };
}

export function profilesFor(
  members: Member[],
  data: ProfileData,
  roster: Member[],
  recentMatches?: number,
) {
  return hideArchivedOpponents(
    buildMemberProfiles(members, { ...data, roster, recentMatches }),
    roster,
  ).map(toProfileView);
}
