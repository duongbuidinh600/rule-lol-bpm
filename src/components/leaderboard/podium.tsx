import { SignedPoints } from "@/components/match/score";
import { formatCount, formatPoints, splitRiotId } from "@/lib/domain/format";
import type { LeaderboardRow } from "@/lib/domain/leaderboard";
import { cn } from "@/lib/utils";
import { Flags, Movement, PlayerDetail } from "./row-parts";

/* Second, first, third from left to right; the reading order stays 1, 2, 3. */
const PLACES = [
  { card: "order-2 min-h-44 border-esports-accent bg-esports-accent/10", number: "text-esports-accent" },
  { card: "order-1 min-h-36 border-slate-400 bg-esports-panel", number: "text-esports-muted" },
  { card: "order-3 min-h-32 border-orange-400/80 bg-esports-panel", number: "text-esports-muted" },
];

export function Podium({
  rows,
  showMovement,
  openId,
  onToggle,
}: {
  rows: LeaderboardRow[];
  showMovement: boolean;
  openId: string | null;
  onToggle: (id: string) => void;
}) {
  const open = rows.find((row) => row.id === openId);

  return (
    <div className="space-y-2">
      <ol aria-label="Ba hạng đầu" className="grid grid-cols-3 items-end gap-2">
        {rows.map((row, index) => (
          <li key={row.id} className={cn("min-w-0 rounded-2xl border-t-4", PLACES[index].card)}>
            <button
              type="button"
              aria-expanded={row.id === openId}
              aria-controls="podium-detail"
              onClick={() => onToggle(row.id)}
              className="flex min-h-[inherit] w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl px-1.5 py-2 text-center"
            >
              <span className={cn("font-display text-4xl font-bold leading-none", PLACES[index].number)}>
                <span className="sr-only">Hạng </span>
                {row.rank}
              </span>
              <span className="w-full truncate text-xs font-semibold sm:text-sm" title={row.name}>
                {splitRiotId(row.name).main}
              </span>
              <span className="hidden w-full truncate text-xs text-esports-muted sm:block">
                {row.tag ? `#${row.tag}` : splitRiotId(row.name).tag} · {formatCount(row.games)} trận
              </span>
              <span className="font-display text-3xl font-bold leading-none tabular-nums">
                {formatPoints(row.score)}
              </span>
              <span className="flex flex-wrap items-center justify-center gap-x-1.5 text-xs">
                <SignedPoints value={row.sessionDelta} />
                {showMovement && <Movement value={row.rankMovement} />}
                <Flags row={row} />
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div id="podium-detail" hidden={!open} className="rounded-xl bg-esports-surface p-3">
        {open && (
          <>
            <p className="mb-2 break-words text-sm font-semibold">{splitRiotId(open.name).main}</p>
            <PlayerDetail row={open} />
          </>
        )}
      </div>
    </div>
  );
}
