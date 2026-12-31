import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { RiotIcon } from "@/components/riot/riot-icon";
import { formatDuration, MISSING_VALUE } from "@/lib/domain/format";
import { formatVietnamDate } from "@/lib/domain/time";
import type { Match, TeamSide } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export type MatchTab = "tong-quan" | "thong-ke";

const TABS: Array<{ tab: MatchTab; label: string }> = [
  { tab: "tong-quan", label: "Tổng quan" },
  { tab: "thong-ke", label: "Thống kê" },
];

function Side({ match, side }: { match: Match; side: TeamSide }) {
  const won = match.winner === side;

  return (
    <div className="min-w-0 text-center">
      <p className={cn("font-display text-lg font-bold uppercase sm:text-2xl", side === "blue" ? "text-esports-blue" : "text-esports-red")}>
        {side === "blue" ? "Đội Xanh" : "Đội Đỏ"}
        {won ? " · Thắng" : match.winner ? <span className="sr-only"> thua</span> : null}
      </p>
      <p className={cn("font-display text-6xl font-bold leading-none tabular-nums sm:text-7xl", !won && "text-esports-muted")}>
        {match.kills[side] ?? MISSING_VALUE}
      </p>
    </div>
  );
}

function Bans({ match, side }: { match: Match; side: TeamSide }) {
  const bans = match.bans?.[side] ?? [];
  if (!bans.length) return <div />;
  const label = side === "blue" ? "Đội Xanh" : "Đội Đỏ";

  return (
    <ul
      aria-label={`Tướng bị cấm của ${label}`}
      className={cn("flex flex-wrap gap-1", side === "red" && "justify-end")}
    >
      {bans.map((ban, index) => (
        <li key={`${ban.name}-${index}`}>
          <RiotIcon name={ban.name} src={ban.portrait} size={26} labelled className="grayscale" />
        </li>
      ))}
    </ul>
  );
}

/** Title, score, bans, and the two tabs shared by both Match pages. */
export function MatchHeader({
  match,
  number,
  tab,
}: {
  match: Match;
  /** Position of the Match within its Session, from 1. */
  number: number;
  tab: MatchTab;
}) {
  const hasBans = Boolean(match.bans?.blue.length || match.bans?.red.length);

  return (
    <div className="space-y-3">
      <Link
        href={`/lich-su?date=${encodeURIComponent(match.date)}`}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm text-esports-muted hover:text-esports-text"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Lịch sử trận
      </Link>

      {/* The two halves meet on a slant. */}
      <div className="rounded-2xl bg-[linear-gradient(105deg,color-mix(in_srgb,var(--color-esports-blue)_18%,var(--color-esports-bg))_50%,color-mix(in_srgb,var(--color-esports-red)_24%,var(--color-esports-bg))_50%)] p-4">
        <h1 className="text-center text-sm font-semibold tabular-nums text-esports-text">
          Trận {number} · {formatVietnamDate(match.date)} · {formatDuration(match.duration)}
        </h1>

        <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <Side match={match} side="blue" />
          <span aria-hidden="true" className="font-display text-2xl font-bold text-esports-muted">VS</span>
          <Side match={match} side="red" />
        </div>

        {hasBans && (
          <div className="mt-3 border-t border-esports-text/10 pt-3">
            <p className="mb-1.5 text-center text-xs font-semibold uppercase tracking-wider text-esports-muted">
              Cấm tướng
            </p>
            <div className="grid grid-cols-2 gap-4">
              <Bans match={match} side="blue" />
              <Bans match={match} side="red" />
            </div>
          </div>
        )}
        <p className="mt-2 text-center text-xs text-esports-muted">
          {match.version && `Bản ${match.version} · `}{match.id}
        </p>
      </div>

      <nav aria-label="Nội dung chi tiết trận" className="flex gap-2">
        {TABS.map(({ tab: value, label }) => (
          <Link
            key={value}
            href={`/tran/${encodeURIComponent(match.id)}/${value}`}
            aria-current={value === tab ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center rounded-full px-5 text-sm font-semibold",
              value === tab ? "bg-esports-accent text-esports-bg" : "bg-esports-panel text-esports-muted hover:text-esports-text",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
