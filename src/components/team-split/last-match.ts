import { findActiveMemberForStanding } from "@/lib/domain/team-split";
import type { Match, Member } from "@/lib/domain/types";
import { TEAM_PICK_SIZE } from "./lineup-draft";

/** The Members of a Match, when all ten still resolve to distinct active ones. */
export function lastMatchMemberIds(
  match: Match | undefined,
  members: Member[],
): string[] | null {
  const active = members.filter((member) => !member.archived);
  const ids = (match?.players ?? []).map(
    (player) => findActiveMemberForStanding(player, active)?.id,
  );
  const known = new Set(ids.filter((id): id is string => id !== undefined));
  return ids.length === TEAM_PICK_SIZE && known.size === TEAM_PICK_SIZE
    ? [...known]
    : null;
}
