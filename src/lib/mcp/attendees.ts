import { matchAttendeeInputs } from "@/lib/domain/team-split";
import type { AttendeeMatchResult, Member } from "@/lib/domain/types";

export const REQUIRED_ATTENDEES = 10;

export interface ResolvedAttendees extends AttendeeMatchResult {
  /** Distinct matched Members, in the order they were first named. */
  members: Member[];
}

export function resolveAttendees(
  inputs: string[],
  roster: Member[],
): ResolvedAttendees {
  const result = matchAttendeeInputs(inputs, roster);
  const members = [...new Set(result.matched.map((item) => item.member))];
  return { ...result, members };
}

/** True when the inputs name exactly ten different Members, one each. */
export function isCompleteAttendeeList(
  inputs: string[],
  { members, unmatched, ambiguous, duplicates }: ResolvedAttendees,
): boolean {
  return (
    inputs.length === REQUIRED_ATTENDEES &&
    members.length === REQUIRED_ATTENDEES &&
    !unmatched.length &&
    !ambiguous.length &&
    !duplicates.length
  );
}

/** Says what to fix and offers the choices, so the agent has no reason to guess. */
export function describeIncompleteAttendees(
  inputs: string[],
  resolved: ResolvedAttendees,
  roster: Member[],
) {
  const { matched, members, unmatched, ambiguous, duplicates } = resolved;
  const matchedIds = new Set(members.map((member) => member.id));

  return {
    error:
      `No split was made. prepare_team_split needs exactly ${REQUIRED_ATTENDEES} different Members, one entry each. ` +
      "Fix the entries listed under unmatched (see suggestions), ambiguous (pick one candidate and pass its id) and duplicates (same Member named twice). " +
      "Ask the user whenever you are not certain who is meant, then call again with the full list.",
    requiredCount: REQUIRED_ATTENDEES,
    receivedCount: inputs.length,
    matched: matched.map(({ input, member }) => ({
      input,
      id: member.id,
      name: member.name,
    })),
    unmatched,
    ambiguous,
    duplicates,
    ...(members.length < REQUIRED_ATTENDEES
      ? {
          otherMembers: roster
            .filter((member) => !member.archived && !matchedIds.has(member.id))
            .map(({ id, name, tag }) => ({ id, name, tag })),
        }
      : {}),
  };
}
