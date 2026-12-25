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

const KEEP_MS = 60_000;

/**
 * Remembers one read per Store for a minute. Calls that arrive together share it, and a
 * failed read is not kept. Not Next's data cache: it refuses entries over 2 MB, which the
 * Match history will pass.
 */
function keptForAMinute<T>(read: (store: Store) => Promise<T>) {
  const kept = new WeakMap<Store, { since: number; value: Promise<T> }>();
  return (store: Store): Promise<T> => {
    const entry = kept.get(store);
    if (entry && Date.now() - entry.since < KEEP_MS) return entry.value;
    const value = read(store);
    kept.set(store, { since: Date.now(), value });
    value.catch(() => {
      if (kept.get(store)?.value === value) kept.delete(store);
    });
    return value;
  };
}

const readMatches = keptForAMinute((store) => store.listMatches());
const readReviews = keptForAMinute((store) => store.listSessionReviews());

/**
 * Everything besides the roster that a Member Profile is built from. The standings are
 * read every time: teams split by old ranks would be wrong.
 */
export async function loadProfileData(store: Store, beforeDate?: string): Promise<ProfileData> {
  const [matches, latest, reviews] = await Promise.all([
    readMatches(store),
    store.getLatestStandings(beforeDate),
    readReviews(store),
  ]);
  return { matches, standings: latest?.standings ?? [], reviews };
}

export function profilesFor(
  members: Member[],
  data: ProfileData,
  roster: Member[],
  recentMatches?: number,
  championLimit?: number,
) {
  return hideArchivedOpponents(
    buildMemberProfiles(members, { ...data, roster, recentMatches }),
    roster,
  ).map((profile) => toProfileView(profile, championLimit));
}
