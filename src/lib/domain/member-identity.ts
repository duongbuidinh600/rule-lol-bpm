import type { Member, SessionStanding } from "./types";
import { normalizeKey } from "./validators";

/** What a Match or a Leaderboard row says about the person in it. */
export type ParticipantRef = Pick<SessionStanding, "id" | "name" | "playerId">;

/** A Riot ID finds its holder only; a name without `#` may also be a Member's name. */
function findByValue(value: string, members: Member[]): Member | undefined {
  const key = normalizeKey(value);
  if (!key) return undefined;
  const byAccount = members.find((m) =>
    m.accounts.some((account) => normalizeKey(account) === key),
  );
  if (byAccount || key.includes("#")) return byAccount;
  return members.find((m) =>
    [m.name, m.sourceName].some((name) => normalizeKey(name) === key),
  );
}

/**
 * The one way to tell which active Member a participant is: the stored `playerId`, the
 * ID, a linked Riot ID, then the names. The first that finds an active Member decides.
 * Pass the whole roster, not only the Members of interest.
 */
export function findActiveMember(
  participant: ParticipantRef,
  members: Member[],
): Member | undefined {
  const active = members.filter((member) => !member.archived);
  const byStoredId = (id: string | null | undefined) =>
    id ? active.find((member) => member.id === id) : undefined;
  return (
    byStoredId(participant.playerId) ??
    byStoredId(participant.id) ??
    findByValue(participant.name, active) ??
    findByValue(participant.id, active)
  );
}

export interface MemberIdentity {
  memberId: string | null;
  /** Primary Riot ID of the Member, or the ledger name when no Member matches. */
  name: string;
  /** Group tag, empty when the Member has none. */
  tag: string;
}

/** How a ledger participant is shown on public pages. */
export function identifyParticipant(
  participant: ParticipantRef,
  members: Member[],
): MemberIdentity {
  const member = findActiveMember(participant, members);
  return {
    memberId: member?.id ?? null,
    name: member?.accounts[0] ?? participant.name,
    tag: member?.tag ?? "",
  };
}
