import { ArrowDown, ArrowUp } from "lucide-react";
import { formatCount, formatPoints, splitRiotId } from "@/lib/domain/format";
import type { LeaderboardRow } from "@/lib/domain/leaderboard";
import { cn } from "@/lib/utils";

/** Positions gained or lost in the latest Session. */
export function Movement({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="text-xs font-semibold text-esports-accent">Mới</span>;
  }
  if (value === 0) {
    return (
      <span className="text-xs text-esports-muted">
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

export function Flags({ row }: { row: LeaderboardRow }) {
  return (
    <>
      {row.attendance && row.games < 5 && (
        <span className="rounded border border-esports-gold/40 px-1 text-[0.6875rem] font-medium text-esports-gold">
          Tạm tính
        </span>
      )}
      {row.pending && !row.memberId && (
        <span className="text-[0.6875rem] font-medium text-esports-gold">Chờ xác minh</span>
      )}
    </>
  );
}

/** Everything a phone row leaves out, shown when the player is tapped. */
export function PlayerDetail({ row }: { row: LeaderboardRow }) {
  const tag = row.tag ? `#${row.tag}` : splitRiotId(row.name).tag;
  const facts: Array<[string, string]> = [
    ["Riot tag", tag || "–"],
    ["Số trận", formatCount(row.games)],
    ["Điểm đầu buổi", formatPoints(row.openingScore, { signed: true })],
    ...(row.attendance
      ? ([
          ["Điểm gốc", formatPoints(row.attendance.rawScore)],
          ["Phạt thiếu trận", formatPoints(row.attendance.penalty)],
        ] as Array<[string, string]>)
      : []),
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-left sm:grid-cols-5">
      {facts.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[0.6875rem] text-esports-muted">{label}</dt>
          <dd className="break-words text-sm font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
