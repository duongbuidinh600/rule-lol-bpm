import { cn } from "@/lib/utils";

export interface FacingPlayer {
  name: string;
  rank?: number | null;
  /** Already formatted. */
  score?: string;
}

function PlayerCard({ player, red }: { player: FacingPlayer; red?: boolean }) {
  return (
    <span
      className={cn(
        "flex min-h-14 min-w-0 items-center gap-1.5 rounded-xl bg-esports-surface px-2 py-2 sm:px-3",
        red ? "flex-row-reverse border-r-4 border-esports-red text-right" : "border-l-4 border-esports-blue",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-semibold leading-tight">{player.name}</span>
        {player.rank != null && (
          <span className="block text-xs text-esports-muted">Hạng {player.rank}</span>
        )}
      </span>
      {player.score && (
        <span className="shrink-0 font-display text-xl font-bold tabular-nums">{player.score}</span>
      )}
    </span>
  );
}

/** Both teams side by side, one card per player. */
export function FacingTeams({ blue, red }: { blue: FacingPlayer[]; red: FacingPlayer[] }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {([["Đội Xanh", blue, false], ["Đội Đỏ", red, true]] as const).map(([label, players, isRed]) => (
        <ul key={label} aria-label={label} className="min-w-0 space-y-2">
          {players.map((player, index) => (
            <li key={index} className="grid">
              <PlayerCard player={player} red={isRed} />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
