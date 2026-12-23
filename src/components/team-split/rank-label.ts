import type { RankedMember } from "@/lib/domain/types";

export function rankLabel(
  member: Pick<RankedMember, "rank" | "estimated"> | undefined,
): string {
  if (!member || member.rank === null) return "Chưa xếp hạng";
  return `${member.estimated ? "Dự kiến" : "Hạng"} ${member.rank}`;
}
