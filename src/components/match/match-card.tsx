import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatDuration, MISSING_VALUE, splitRiotId } from "@/lib/domain/format";
import type { Match, TeamSide } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

function SideScore({ match, side }: { match: Match; side: TeamSide }) {
  const won = match.winner === side;
  const color = side === "blue" ? "text-esports-blue" : "text-esports-red";

  return (
    <span
      className={cn(
        "flex flex-1 items-baseline gap-2",
        side === "red" && "flex-row-reverse",
      )}
    >
      <span className={cn("text-2xl font-bold tabular-nums", won ? color : "text-esports-muted")}>
        {match.kills[side] ?? MISSING_VALUE}
      </span>
      <span className={cn("text-xs font-semibold", color)}>
        {side === "blue" ? "Xanh" : "Đỏ"}
      </span>
      {won && <span className="sr-only">thắng</span>}
    </span>
  );
}

/** Link to a Match: its score, winner, and MVP. */
export function MatchCard({ match, label }: { match: Match; label: string }) {
  const mvp = match.players.find((player) => player.id === match.mvp);
  const winnerBar =
    match.winner === "blue" ? "border-l-esports-blue" : "border-l-esports-red";

  return (
    <Link
      href={`/tran/${encodeURIComponent(match.id)}/tong-quan`}
      className={cn(
        "group block rounded-lg border border-l-2 border-esports-border bg-esports-surface/50 p-3 transition-colors hover:bg-esports-surface",
        match.winner && winnerBar,
      )}
    >
      <span className="flex items-center justify-between gap-2 text-xs text-esports-muted">
        <span className="font-semibold text-esports-text">{label}</span>
        <span className="tabular-nums">{formatDuration(match.duration)}</span>
      </span>
      <span className="my-1.5 flex items-baseline gap-3">
        <SideScore match={match} side="blue" />
        <span aria-hidden="true" className="text-esports-muted">
          –
        </span>
        <SideScore match={match} side="red" />
      </span>
      <span className="flex items-center justify-between gap-2 text-xs text-esports-muted">
        <span className="truncate">
          {mvp ? (
            <>
              <span className="font-semibold text-esports-gold">MVP</span>{" "}
              {splitRiotId(mvp.name).main}
            </>
          ) : (
            match.id
          )}
        </span>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
        />
      </span>
    </Link>
  );
}
