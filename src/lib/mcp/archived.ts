import type { DailyLineup, Member, MemberProfile } from "@/lib/domain/types";

/**
 * Archived Members must not show up anywhere. The domain already leaves them out of
 * lists, matching and profiles; their names can still travel inside another Member's
 * data (a Match opponent) or a confirmed Daily Lineup.
 */

const ARCHIVED_PLACEHOLDER = "(former member)";

function identitiesOf(members: Member[]): Set<string> {
  return new Set(
    members
      .flatMap((m) => [m.id, m.name, m.sourceName, ...m.accounts])
      .map((value) => value.normalize("NFC").trim().toLocaleLowerCase("vi")),
  );
}

export function hideArchivedOpponents(
  profiles: MemberProfile[],
  roster: Member[],
): MemberProfile[] {
  const archived = identitiesOf(roster.filter((m) => m.archived));
  const active = identitiesOf(roster.filter((m) => !m.archived));
  const isArchived = (name: string) => {
    const key = name.normalize("NFC").trim().toLocaleLowerCase("vi");
    return archived.has(key) && !active.has(key);
  };

  return profiles.map((profile) => ({
    ...profile,
    recentMatches: profile.recentMatches.map((match) =>
      match.opponent && isArchived(match.opponent)
        ? { ...match, opponent: ARCHIVED_PLACEHOLDER }
        : match,
    ),
  }));
}

export function hideArchivedInLineup(
  lineup: DailyLineup | null,
  roster: Member[],
) {
  if (!lineup) return null;
  const archivedIds = new Set(
    roster.filter((m) => m.archived).map((m) => m.id),
  );
  // memberIds is the Blue five followed by the Red five, in the same order.
  const gone = lineup.memberIds.map((id) => archivedIds.has(id));
  const hide = (names: string[], offset: number) =>
    names.map((name, i) => (gone[offset + i] ? ARCHIVED_PLACEHOLDER : name));

  return {
    ...lineup,
    blue: hide(lineup.blue, 0),
    red: hide(lineup.red, lineup.blue.length),
    memberIds: lineup.memberIds.map((id, i) => (gone[i] ? null : id)),
  };
}
