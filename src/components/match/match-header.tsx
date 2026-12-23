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
  const color = side === "blue" ? "text-esports-blue" : "text-esports-red";

  return (
    <div
      className={cn(
        "flex flex-1 items-center gap-3",
        side === "blue" ? "justify-end" : "flex-row-reverse justify-end",
      )}
    >
      <div className={side === "blue" ? "text-right" : "text-left"}>
        <p className={cn("text-sm font-semibold", color)}>
          {side === "blue" ? "Đội Xanh" : "Đội Đỏ"}
        </p>
        <p className="text-xs text-esports-muted">{won ? "Thắng" : match.winner ? "Thua" : ""}</p>
      </div>
      <p
        className={cn(
          "text-4xl font-bold tabular-nums sm:text-5xl",
          won ? color : "text-esports-muted",
        )}
      >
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
        className="inline-flex items-center gap-1.5 rounded-sm text-sm text-esports-muted hover:text-esports-text"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Lịch sử trận
      </Link>

      <div className="rounded-xl border border-esports-border bg-esports-panel p-4">
        <div className="text-center">
          <h1 className="text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
            Trận {number} · {formatVietnamDate(match.date)}
          </h1>
          <p className="mt-0.5 text-xs tabular-nums text-esports-muted">
            {formatDuration(match.duration)}
            {match.version && ` · Bản ${match.version}`} · {match.id}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-center gap-3 sm:gap-6">
          <Side match={match} side="blue" />
          <span aria-hidden="true" className="text-2xl text-esports-muted">
            –
          </span>
          <Side match={match} side="red" />
        </div>

        {hasBans && (
          <div className="mt-4 border-t border-esports-border pt-3">
            <p className="mb-1.5 text-center text-xs font-semibold uppercase tracking-wider text-esports-muted">
              Cấm tướng
            </p>
            <div className="grid grid-cols-2 gap-4">
              <Bans match={match} side="blue" />
              <Bans match={match} side="red" />
            </div>
          </div>
        )}
      </div>

      <nav
        aria-label="Nội dung chi tiết trận"
        className="grid grid-cols-2 gap-1 rounded-lg border border-esports-border bg-esports-surface p-1 sm:inline-grid"
      >
        {TABS.map(({ tab: value, label }) => (
          <Link
            key={value}
            href={`/tran/${encodeURIComponent(match.id)}/${value}`}
            aria-current={value === tab ? "page" : undefined}
            className={cn(
              "rounded-md px-6 py-1.5 text-center text-sm font-medium transition-colors",
              value === tab
                ? "bg-esports-panel text-esports-text shadow-sm"
                : "text-esports-muted hover:text-esports-text",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
