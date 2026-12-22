import { isDeepStrictEqual } from "node:util";
import type { Member, Roster } from "@/lib/domain/types";
import type { ExpectedState } from "./expected-state";
import { FUND_MARKER, hasMarkerTag, LINEUP_MARKER } from "./markers";
import type { SmokeProject } from "./project";

/*
 * The check writes to the project and resets what it wrote, so it may only run where
 * nothing would be lost: where all data is what seed and import put there.
 */

/** As JSON stores it, so that key order and absent fields do not count. */
const asStored = (value: unknown): unknown =>
  value === undefined ? undefined : JSON.parse(JSON.stringify(value));

export const sameData = (a: unknown, b: unknown): boolean =>
  isDeepStrictEqual(asStored(a), asStored(b));

const cleanTag = (tag: string) => tag.trim().replace(/^#/, "").trim();
const cleanRiotId = (riotId: string) => riotId.trim().normalize("NFC");

/** `partial` allows Riot IDs that an interrupted seed has not written yet. */
function isSeededMember(stored: Member, seeded: Member, partial: boolean): boolean {
  const seededAccounts = seeded.accounts.map(cleanRiotId);
  const sameAccounts = partial
    ? stored.accounts.every((account) => seededAccounts.includes(account))
    : sameData(stored.accounts, seededAccounts);
  const profile = (member: Member) => [
    member.name,
    member.sourceName,
    member.roles,
    member.estimatedRank ?? null,
    member.archived,
  ];
  return (
    sameAccounts &&
    stored.tag === cleanTag(seeded.tag) &&
    sameData(profile(stored), profile(seeded))
  );
}

/**
 * The Members and Unassigned Accounts that are not as the seed writes them.
 * `allowLeftovers` overlooks a test tag.
 */
export function findMemberChanges(
  stored: Roster,
  seeded: Roster,
  { allowLeftovers = false }: { allowLeftovers?: boolean } = {},
): string[] {
  const found: string[] = [];
  // The seed writes the revision last, so revision 0 means it has not finished.
  const partial = stored.revision === 0;
  const seededById = new Map(seeded.members.map((member) => [member.id, member]));
  for (const member of stored.members) {
    const source = seededById.get(member.id);
    const seededTag = allowLeftovers && hasMarkerTag(member) ? source?.tag : null;
    const compared = seededTag == null ? member : { ...member, tag: cleanTag(seededTag) };
    if (!source || !isSeededMember(compared, source, partial)) {
      found.push(`Member ${member.name} differs from what the seed writes`);
    }
  }
  if (!partial && stored.members.length < seeded.members.length) {
    found.push("Members of the seed are missing");
  }

  const seededUnassigned = new Set(seeded.unassigned.map(cleanRiotId));
  for (const riotId of stored.unassigned) {
    if (!seededUnassigned.has(riotId)) {
      found.push(`Unassigned Account ${riotId}, which the seed does not write`);
    }
  }
  return found;
}

function findRosterChanges(
  stored: Roster,
  seeded: Roster,
  allowLeftovers: boolean,
): string[] {
  const found = findMemberChanges(stored, seeded, { allowLeftovers });
  // A leftover test tag is one edit, so it explains one revision more.
  const leftover = allowLeftovers && stored.members.some(hasMarkerTag);
  const explained =
    stored.revision === 0 ||
    stored.revision === seeded.revision ||
    (leftover && stored.revision === seeded.revision + 1);
  if (!explained) {
    found.unshift(
      `the roster revision is ${stored.revision}, where the seed writes ${seeded.revision}: Members were edited`,
    );
  }
  return found;
}

async function findLineupChanges(
  project: SmokeProject,
  expected: ExpectedState,
  allowLeftovers: boolean,
): Promise<string[]> {
  const found: string[] = [];
  for (const date of await project.listLineupDates()) {
    if (allowLeftovers && date === LINEUP_MARKER) continue;
    const stored = await project.store.getDailyLineup(date);
    const seeded = expected.lineups.find((lineup) => lineup.matchDate === date);
    if (!stored) continue;
    const unchanged =
      seeded &&
      sameData(
        [stored.memberIds, stored.mode, stored.blueSlots, stored.revision],
        [
          [...seeded.blueMemberIds, ...seeded.redMemberIds],
          seeded.mode,
          seeded.blueSlots,
          Math.max(1, seeded.revision),
        ],
      );
    if (!unchanged) {
      found.push(`a confirmed Daily Lineup for ${date} that the seed does not write`);
    }
  }
  return found;
}

/**
 * Describes everything stored that seed and import would not have written.
 * `allowLeftovers` overlooks the marked test writes of a run that was cut off.
 */
export async function findForeignData(
  project: SmokeProject,
  expected: ExpectedState,
  { allowLeftovers = false }: { allowLeftovers?: boolean } = {},
): Promise<string[]> {
  const [roster, fund, matches, reviews, lineupChanges] = await Promise.all([
    project.store.getRoster(),
    project.store.getTeamFund({ includeHistory: true }),
    project.store.listMatches(),
    project.store.listSessionReviews(),
    findLineupChanges(project, expected, allowLeftovers),
  ]);
  const found = [
    ...findRosterChanges(roster, expected.roster, allowLeftovers),
    ...lineupChanges,
  ];

  const entries = (fund.entries ?? []).filter(
    (entry) => !(allowLeftovers && entry.reason === FUND_MARKER),
  ).length;
  if (entries > 0) {
    found.push(`${entries} Fund ${entries === 1 ? "Entry" : "Entries"} in the Team Fund`);
  }

  const ledgerIds = new Set(expected.matches.map((match) => match.id));
  for (const match of matches) {
    if (!ledgerIds.has(match.id)) {
      found.push(`Match ${match.id}, which is not in this ledger`);
    }
  }

  for (const [date, review] of Object.entries(reviews)) {
    const seeded = expected.reviews.find((item) => item.date === date);
    if (!seeded) {
      found.push(`a Session Review for ${date} that the seed does not write`);
    } else if (!sameData(review, seeded)) {
      found.push(`the Session Review for ${date} differs from what the seed writes`);
    }
  }
  return found;
}
