import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

const PODIUM = [
  "bg-esports-gold/20 text-esports-gold",
  "bg-slate-300/15 text-slate-200",
  "bg-orange-400/15 text-orange-300",
];

function Movement({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="text-[0.625rem] font-semibold text-esports-violet">Mới</span>;
  }
  if (value === 0) {
    return (
      <span className="text-xs text-esports-muted/60">
        <span aria-hidden="true">–</span>
        <span className="sr-only">Giữ hạng</span>
      </span>
    );
  }
  const Icon = value > 0 ? ArrowUp : ArrowDown;

  return (
    <span
      className={cn(
        "inline-flex items-center text-xs font-semibold tabular-nums",
        value > 0 ? "text-esports-gain" : "text-esports-loss",
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
      <span className="sr-only">{value > 0 ? "Tăng" : "Giảm"} </span>
      {Math.abs(value)}
      <span className="sr-only"> hạng</span>
    </span>
  );
}

/** Official Rank with the positions gained or lost in the latest Session. */
export function RankCell({
  rank,
  movement,
  showMovement,
}: {
  rank: number;
  movement: number | null;
  showMovement: boolean;
}) {
  return (
    <span className="flex w-8 flex-col items-center gap-0.5">
      <span
        className={cn(
          "flex size-7 items-center justify-center rounded-md text-sm font-bold tabular-nums",
          PODIUM[rank - 1] ?? "text-esports-text",
        )}
      >
        {rank}
      </span>
      {showMovement && <Movement value={movement} />}
    </span>
  );
}
