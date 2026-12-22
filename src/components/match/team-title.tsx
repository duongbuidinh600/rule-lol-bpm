import { Badge } from "@/components/ui/badge";
import { MISSING_VALUE } from "@/lib/domain/format";
import type { TeamGroup } from "@/lib/domain/match-view";
import { cn } from "@/lib/utils";

export const TEAM_CARD_CLASS = {
  blue: "overflow-hidden rounded-xl border border-t-2 border-esports-border border-t-esports-blue bg-esports-panel",
  red: "overflow-hidden rounded-xl border border-t-2 border-esports-border border-t-esports-red bg-esports-panel",
} as const;

/** Team name, kill tally, and whether it won. */
export function TeamTitle({ team }: { team: TeamGroup }) {
  return (
    <h2 className="flex flex-wrap items-center gap-2 text-base font-bold">
      <span className={cn(team.side === "blue" ? "text-esports-blue" : "text-esports-red")}>
        {team.side === "blue" ? "Đội Xanh" : "Đội Đỏ"}
      </span>
      <span className="text-sm font-semibold tabular-nums text-esports-muted">
        {team.kills ?? MISSING_VALUE} mạng
      </span>
      {team.won && <Badge variant="gain">Thắng</Badge>}
    </h2>
  );
}
