import { findActiveMemberForStanding } from "./team-split";
import type { Member, SessionStanding } from "./types";

export interface MemberIdentity {
  memberId: string | null;
  /** Primary Riot ID of the Member, or the ledger name when no Member matches. */
  name: string;
  /** Group tag, empty when the Member has none. */
  tag: string;
}

/** How a ledger participant is shown on public pages. */
export function identifyParticipant(
  participant: Pick<SessionStanding, "id" | "name" | "playerId">,
  members: Member[],
): MemberIdentity {
  const member = findActiveMemberForStanding(
    participant,
    members.filter((candidate) => !candidate.archived),
  );
  return {
    memberId: member?.id ?? null,
    name: member?.accounts[0] ?? participant.name,
    tag: member?.tag ?? "",
  };
}
