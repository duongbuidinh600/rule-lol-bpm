import { rankMembers } from "@/lib/domain/team-split";
import type { Member, SessionStanding } from "@/lib/domain/types";
import type { UpdateMemberProfileInput } from "@/lib/ports/store";

/** What the Admin has typed in the edit dialog. */
export interface MemberDraft {
  tag: string;
  /** One Riot ID per line. */
  accounts: string;
  estimatedRank: string;
}

/** Member ID to Official Rank, taken from the latest finalized Leaderboard. */
export function officialRanksByMember(
  standings: SessionStanding[],
  members: Member[],
): Record<string, number> {
  return Object.fromEntries(
    rankMembers(standings, members, { includeEstimates: false }).flatMap(
      (row) => (row.rank === null ? [] : [[row.id, row.rank]]),
    ),
  );
}

/** Member ID to Leaderboard score, for the same Members who have an Official Rank. */
export function officialScoresByMember(
  standings: SessionStanding[],
  members: Member[],
): Record<string, number> {
  return Object.fromEntries(
    rankMembers(standings, members, { includeEstimates: false }).flatMap(
      (row) => (row.rank === null || row.score == null ? [] : [[row.id, row.score]]),
    ),
  );
}

export function draftOf(member: Member): MemberDraft {
  return {
    tag: member.tag,
    accounts: member.accounts.join("\n"),
    estimatedRank: member.estimatedRank?.toString() ?? "",
  };
}

/**
 * Moves a draft onto newer stored values. Fields the Admin changed stay as typed;
 * the others follow the stored values, so saving does not undo someone else's edit.
 */
export function rebaseDraft(
  draft: MemberDraft,
  base: MemberDraft,
  latest: MemberDraft,
): MemberDraft {
  const pick = (field: keyof MemberDraft) =>
    draft[field] === base[field] ? latest[field] : draft[field];
  return {
    tag: pick("tag"),
    accounts: pick("accounts"),
    estimatedRank: pick("estimatedRank"),
  };
}

/** Links an Unassigned Account to a Member. */
export function assignmentRequest(
  member: Member,
  account: string,
  revision: number,
): UpdateMemberProfileInput {
  return {
    id: member.id,
    revision,
    tag: member.tag,
    accounts: [...member.accounts, account],
  };
}

export type EditRequest =
  | { ok: true; input: UpdateMemberProfileInput }
  | { ok: false; error: string };

/**
 * Turns a draft into the `PUT /api/players` body. A Member with an Official Rank
 * sends no `estimatedRank`, so the stored value stays as it is.
 */
export function editRequest(
  id: string,
  revision: number,
  draft: MemberDraft,
  hasOfficialRank: boolean,
): EditRequest {
  const input: UpdateMemberProfileInput = {
    id,
    revision,
    tag: draft.tag,
    accounts: draft.accounts
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
  };
  if (hasOfficialRank) return { ok: true, input };

  const rank = draft.estimatedRank.trim();
  // Anything else would reach the server as `null` and clear the stored rank.
  if (rank && !/^\d+$/.test(rank)) {
    return { ok: false, error: "Hạng dự kiến phải là số nguyên dương." };
  }
  return {
    ok: true,
    input: { ...input, estimatedRank: rank ? Number(rank) : null },
  };
}
