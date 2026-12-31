import Link from "next/link";
import { formatDuration, MISSING_VALUE, splitRiotId } from "@/lib/domain/format";
import type { Match, TeamSide } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

/* The winner's half of the card is tinted, cut on a slant. */
const TINT: Record<TeamSide, string> = {
  blue: "bg-[linear-gradient(105deg,color-mix(in_srgb,var(--color-esports-blue)_22%,var(--color-esports-panel))_45%,var(--color-esports-panel)_45%)]",
  red: "bg-[linear-gradient(105deg,var(--color-esports-panel)_55%,color-mix(in_srgb,var(--color-esports-red)_22%,var(--color-esports-panel))_55%)]",
};

function Kills({ match, side }: { match: Match; side: TeamSide }) {
  const color = side === "blue" ? "text-esports-blue" : "text-esports-red";
  return (
    <span className={cn("font-display text-4xl font-bold tabular-nums", match.winner === side ? color : "text-esports-muted")}>
      <span className="sr-only">{side === "blue" ? "Đội Xanh" : "Đội Đỏ"} </span>
      {match.kills[side] ?? MISSING_VALUE}
    </span>
  );
}

/** Link to a Match: its score, winner, and MVP. */
export function MatchCard({ match, label }: { match: Match; label: string }) {
  const mvp = match.players.find((player) => player.id === match.mvp);

  return (
    <Link
      href={`/tran/${encodeURIComponent(match.id)}/tong-quan`}
      className={cn(
        "block rounded-2xl px-4 py-3 transition-[filter] hover:brightness-125",
        match.winner ? TINT[match.winner] : "bg-esports-panel",
      )}
    >
      <span className="flex items-center justify-between gap-2 text-xs text-esports-muted">
        <span className="shrink-0 tabular-nums">
          {label} · {formatDuration(match.duration)}
        </span>
        <span className="truncate">{mvp ? `MVP ${splitRiotId(mvp.name).main}` : match.id}</span>
      </span>
      <span className="mt-1 flex items-center justify-between gap-2">
        <Kills match={match} side="blue" />
        <span
          className={cn(
            "font-display text-lg font-bold uppercase",
            match.winner === "blue" ? "text-esports-blue" : match.winner === "red" ? "text-esports-red" : "text-esports-muted",
          )}
        >
          {match.winner === "blue" ? "Xanh thắng" : match.winner === "red" ? "Đỏ thắng" : "Chưa rõ"}
        </span>
        <Kills match={match} side="red" />
      </span>
    </Link>
  );
}
