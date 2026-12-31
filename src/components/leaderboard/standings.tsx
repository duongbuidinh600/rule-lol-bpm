"use client";

import * as React from "react";
import { SignedPoints } from "@/components/match/score";
import { splitPodium } from "@/lib/domain/arena-view";
import { formatCount, formatPoints, splitRiotId } from "@/lib/domain/format";
import type { LeaderboardRow } from "@/lib/domain/leaderboard";
import { cn } from "@/lib/utils";
import { Podium } from "./podium";
import { Flags, Movement, PlayerDetail } from "./row-parts";

/* Wide columns appear by the width of the table itself, which a sidebar narrows. */
const WIDE = "hidden px-2 text-right tabular-nums @2xl:table-cell";

function Row({
  row,
  showMovement,
  open,
  onToggle,
}: {
  row: LeaderboardRow;
  showMovement: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const detailId = `detail-${row.id}`;
  const tag = row.tag ? `#${row.tag}` : splitRiotId(row.name).tag;
  const cell = "bg-esports-panel py-1 group-hover:bg-esports-surface";

  return (
    <>
      <tr className="group cursor-pointer" onClick={onToggle}>
        <td className={cn(cell, "w-9 rounded-l-xl pl-3 font-display text-xl font-bold tabular-nums")}>
          {row.rank}
        </td>
        <td className={cn(cell, "w-9")}>{showMovement && <Movement value={row.rankMovement} />}</td>
        {/* max-w-0 lets a long Riot ID truncate instead of widening the table. */}
        <td className={cn(cell, "w-full max-w-0")}>
          {/* The row handles the click; the button gives keyboards the same switch. */}
          <button type="button" aria-expanded={open} aria-controls={detailId} className="flex min-h-11 w-full min-w-0 items-center gap-2 text-left">
            <span className="truncate text-sm font-semibold" title={row.name}>
              {splitRiotId(row.name).main}
            </span>
            {tag && <span className="hidden truncate text-xs text-esports-muted @2xl:inline">{tag}</span>}
            <span className="flex shrink-0 gap-1">
              <Flags row={row} />
            </span>
          </button>
        </td>
        <td className={cn(cell, WIDE)}>{formatCount(row.games)}</td>
        <td className={cn(cell, WIDE, "text-esports-muted")}>{formatPoints(row.openingScore, { signed: true })}</td>
        <td className={cn(cell, "px-2 text-right text-sm font-semibold")}>
          <SignedPoints value={row.sessionDelta} />
        </td>
        {row.attendance && (
          <>
            <td className={cn(cell, WIDE)}>{formatPoints(row.attendance.rawScore)}</td>
            <td className={cn(cell, WIDE)}>
              <SignedPoints value={-row.attendance.penalty || 0} />
            </td>
          </>
        )}
        <td className={cn(cell, "rounded-r-xl pl-2 pr-3 text-right font-display text-xl font-bold tabular-nums")}>
          {formatPoints(row.score)}
        </td>
      </tr>
      <tr id={detailId} hidden={!open}>
        <td colSpan={row.attendance ? 9 : 7} className="rounded-xl bg-esports-surface px-3 py-3">
          <PlayerDetail row={row} />
        </td>
      </tr>
    </>
  );
}

/** The Official Rank list, with the top three on a podium. */
export function Standings({
  rows,
  label,
  podium = false,
}: {
  rows: LeaderboardRow[];
  label: string;
  podium?: boolean;
}) {
  const [openId, setOpenId] = React.useState<string | null>(null);
  const toggle = (id: string) => setOpenId((current) => (current === id ? null : id));
  // In the first Session everyone is new, so movement says nothing.
  const showMovement = rows.some((row) => row.rankMovement !== null);
  const reference = rows[0]?.attendance?.reference;
  const split = podium ? splitPodium(rows) : { podium: [], rest: rows };
  const head = "px-2 pb-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-esports-muted";

  return (
    <div className="@container space-y-3">
      {split.podium.length > 0 && (
        <Podium rows={split.podium} showMovement={showMovement} openId={openId} onToggle={toggle} />
      )}
      <table aria-label={label} className="w-full border-separate border-spacing-x-0 border-spacing-y-1">
        {reference !== undefined && (
          <caption className="caption-bottom px-1 pt-2 text-left text-xs leading-5 text-esports-muted">
            {reference
              ? `Mốc ${reference} trận · Điểm BXH = Điểm gốc − mức phạt thiếu trận. Mỗi buổi tính lại, không trừ dồn.`
              : "Chưa ai tham gia đủ 80% số trận nên buổi này không phạt."}
          </caption>
        )}
        {/* Still read out on phones, where the columns name themselves. */}
        <thead className="sr-only @2xl:not-sr-only">
          <tr>
            <th scope="col" className={cn(head, "text-left")}>Hạng</th>
            <th scope="col" className={head}><span className="sr-only">Tăng giảm</span></th>
            <th scope="col" className={cn(head, "text-left")}>Người chơi</th>
            <th scope="col" className={cn(head, WIDE)}>Trận</th>
            <th scope="col" className={cn(head, WIDE)}>Đầu buổi</th>
            <th scope="col" className={cn(head, "text-right")}>Buổi này</th>
            {reference !== undefined && (
              <>
                <th scope="col" className={cn(head, WIDE)}>Điểm gốc</th>
                <th scope="col" className={cn(head, WIDE)}>Phạt</th>
              </>
            )}
            <th scope="col" className={cn(head, "text-right")}>Điểm</th>
          </tr>
        </thead>
        <tbody>
          {split.rest.map((row) => (
            <Row key={row.id} row={row} showMovement={showMovement} open={openId === row.id} onToggle={() => toggle(row.id)} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
