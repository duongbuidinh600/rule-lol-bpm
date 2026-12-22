import type { ExpectedState } from "./expected-state";
import { findMemberChanges } from "./foreign-data";
import { FUND_MARKER, hasMarkerTag, LINEUP_MARKER } from "./markers";
import type { SmokeProject } from "./project";

/**
 * Removes the check's own test writes and leaves everything else. A test tag is undone by
 * seeding the roster again, which is only safe while test tags are the only changes.
 */
export async function removeTestWrites(
  project: SmokeProject,
  expected: ExpectedState,
  seed: () => Promise<unknown>,
): Promise<void> {
  await project.deleteFundEntries(FUND_MARKER);
  await project.deleteDailyLineup(LINEUP_MARKER);

  const roster = await project.store.getRoster();
  const tagged = roster.members.find(hasMarkerTag);
  if (!tagged) return;
  const edited = findMemberChanges(roster, expected.roster, { allowLeftovers: true });
  if (edited.length > 0) {
    throw new Error(
      `the roster was edited while the check ran, so it was not reset. Remove the tag "${tagged.tag}" from ${tagged.name} on /nguoi-choi`,
    );
  }
  await project.reopenRosterSeed();
  await seed();
}
