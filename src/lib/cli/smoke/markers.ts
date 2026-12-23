/*
 * Everything the check writes to try the revision RPCs carries one of these, so that a
 * later run can tell the leftovers of a cut-off run from real data.
 */
export const TAG_MARKER = "bpm-smoke-";
export const FUND_MARKER = "bpm-smoke-check: test entry";
/** A date before any Session. */
export const LINEUP_MARKER = "2000-01-01";
/** Not a UUID, so the database records no Admin for the test writes. */
export const SMOKE_ADMIN = "smoke-check";

export const hasMarkerTag = (member: { tag: string }) =>
  member.tag.startsWith(TAG_MARKER);
