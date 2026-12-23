/* Who sat behind each Riot ID, and under which reference the Leaderboard knows them. */
import {
  findActiveMember,
  type ParticipantRef,
} from "@/lib/domain/member-identity";
import { RecordingRefusal } from "@/lib/domain/scoring/refusal";
import type { Member } from "@/lib/domain/types";
import { normalizeKey } from "@/lib/domain/validators";

/** Who really played on a Riot ID: a Member, or someone without a Member Profile. */
export interface AccountHolder {
  riotId: string;
  memberId?: string;
  /** Their name on the Leaderboard, or the own Riot ID of someone new. */
  participant?: string;
}

export interface IdentityInput {
  accountHolders?: AccountHolder[];
  /** Riot IDs of people without a Member Profile who play for the first time. */
  newParticipants?: string[];
}

export interface IdentifiedParticipant {
  ref: string;
  name: string;
  playerId: string | null;
  borrowed: boolean;
}

interface Context {
  members: Member[];
  /** Everyone on the opening Leaderboard or in an earlier Match of the Session. */
  known: ParticipantRef[];
}

const same = (a: string, b: string) => normalizeKey(a) === normalizeKey(b);

function memberHolding(holder: AccountHolder, members: Member[]): Member {
  const member = members.find((m) => m.id === holder.memberId && !m.archived);
  if (!member) {
    throw new RecordingRefusal(
      `accountHolders names an unknown memberId for ${holder.riotId}. Call list_members and copy the id.`,
    );
  }
  return member;
}

function identify(
  riotId: string,
  input: IdentityInput,
  { members, known }: Context,
): IdentifiedParticipant | null {
  const holder = input.accountHolders?.find((h) => same(h.riotId, riotId));
  const person = holder?.participant ?? riotId;
  const member = holder?.memberId
    ? memberHolding(holder, members)
    : findActiveMember({ id: person, name: person }, members);
  const recorded = member
    ? known.find((ref) => findActiveMember(ref, members)?.id === member.id)
    : known.find((ref) => same(ref.id, person));
  const isNew = input.newParticipants?.some((id) => same(id, person));
  if (isNew && (member || recorded)) {
    throw new RecordingRefusal(
      `${person} is already known as ${recorded?.id ?? member?.name}. If that is who played, leave them out of newParticipants. If someone else played on that Riot ID, name them in accountHolders.`,
    );
  }
  if (!member && !recorded && !isNew) return null;
  const ownName = holder?.memberId ? (member!.accounts[0] ?? member!.name) : person;
  const ref = recorded?.id ?? ownName;
  return {
    ref,
    // The import finds a Member by this name, so a borrowed Riot ID must not be in it.
    name: holder ? ref : riotId,
    playerId: member?.id ?? null,
    borrowed: Boolean(holder),
  };
}

function assertListed(ids: string[], riotIds: string[], field: string): void {
  const played = new Set(riotIds.map(normalizeKey));
  const stray = ids.filter((id) => !played.has(normalizeKey(id)));
  if (stray.length > 0) {
    throw new RecordingRefusal(`${field} lists ${stray.join(", ")}, who did not play this Match.`);
  }
}

export function identifyParticipants(
  riotIds: string[],
  input: IdentityInput,
  context: Context,
): IdentifiedParticipant[] {
  assertListed((input.accountHolders ?? []).map((h) => h.riotId), riotIds, "accountHolders");
  const holders = (input.accountHolders ?? []).flatMap((h) => h.participant ?? []);
  assertListed(input.newParticipants ?? [], [...riotIds, ...holders], "newParticipants");

  const found = riotIds.map((riotId) => identify(riotId, input, context));
  const unknown = riotIds.filter((_, i) => found[i] === null);
  if (unknown.length > 0) {
    throw new RecordingRefusal(
      `Nobody is known by ${unknown.join(", ")}. Ask the user who played. ` +
        "For someone on a borrowed Riot ID, add it to accountHolders. For a Member's own new Riot ID, an Admin links it on the website first. For someone who plays with the group for the first time, add it to newParticipants.",
    );
  }
  const people = found as IdentifiedParticipant[];
  for (const key of ["ref", "name"] as const) {
    const repeated = people.find((p, i) =>
      people.some((other, j) => j < i && normalizeKey(other[key]) === normalizeKey(p[key])),
    );
    if (repeated) {
      throw new RecordingRefusal(
        `Two participants are the same person, ${repeated[key]}. Ask the user who played on each Riot ID and use accountHolders.`,
      );
    }
  }
  return people;
}
