import { RiotIcon } from "@/components/riot/riot-icon";
import { metrics } from "@/lib/domain/analysis";
import { lanePairs } from "@/lib/domain/arena-view";
import { formatCount, formatPoints, MISSING_VALUE, splitRiotId } from "@/lib/domain/format";
import { awardOf, kdaRatio, type StatTotals } from "@/lib/domain/match-view";
import { buildRunePage } from "@/lib/domain/rune-page";
import type { Match, MatchPlayer, TeamSide } from "@/lib/domain/types";
import { getRuneCatalog } from "@/lib/riot-assets";
import { cn } from "@/lib/utils";
import { AwardBadge, ChampionPortrait } from "./champion-portrait";
import { RunePopover } from "./rune-popover";

const STATS: Array<{ key: keyof StatTotals; label: string }> = [
  { key: "gold", label: "Vàng" },
  { key: "cs", label: "CS" },
  { key: "damage", label: "Sát thương" },
  { key: "vision", label: "Tầm nhìn" },
];

function Kda({ match, player }: { match: Match; player: MatchPlayer }) {
  return (
    <span className="whitespace-nowrap font-display text-base font-semibold tabular-nums">
      <span className="sr-only">K/D/A </span>
      {metrics(match, player).kda.replaceAll("/", " / ")}
    </span>
  );
}

/** One side of a lane, mirrored for Red. */
function Fighter({ match, player, side }: { match: Match; player?: MatchPlayer; side: TeamSide }) {
  if (!player) return <span className="text-sm text-esports-muted">{MISSING_VALUE}</span>;
  return (
    <span className={cn("flex min-w-0 items-center gap-2", side === "red" && "flex-row-reverse text-right")}>
      <ChampionPortrait player={player} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-semibold" title={player.name}>
          {splitRiotId(player.name).main}
        </span>
        <span className={cn("flex flex-wrap items-center gap-x-1.5", side === "red" && "justify-end")}>
          <Kda match={match} player={player} />
          <AwardBadge award={awardOf(match, player.id)} />
        </span>
        {/* The opened row names each item; here they are a glance. */}
        <span aria-hidden="true" className={cn("hidden gap-0.5 md:flex", side === "red" && "justify-end")}>
          {player.loadout?.items.map((item, index) => (
            <RiotIcon key={index} name={item.name} src={item.src} size={20} className="rounded" />
          ))}
        </span>
      </span>
    </span>
  );
}

/** Everything about one player that the facing row has no room for. */
function Detail({ match, player, tag, side }: { match: Match; player: MatchPlayer; tag: string; side: TeamSide }) {
  const runePage = buildRunePage(player.loadout, getRuneCatalog());
  const name = splitRiotId(player.name);
  const { kp } = metrics(match, player);
  const ratio = kdaRatio(player);
  const items = player.loadout?.items ?? [];
  const roleItem = player.loadout?.roleItem;

  return (
    <div className="min-w-0 space-y-2">
      <p className={cn("break-words text-sm font-semibold", side === "blue" ? "text-esports-blue" : "text-esports-red")}>
        {name.main} <span className="font-normal text-esports-muted">{tag ? `#${tag}` : name.tag}</span>
      </p>
      <p className="text-xs text-esports-muted">
        {player.champion}
        {ratio !== null && ` · KDA ${formatPoints(ratio)}`}
        {kp !== null && kp <= 100 && ` · KP ${Math.round(kp)}%`}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        {player.loadout?.spells.map((spell, index) => (
          <RiotIcon key={index} name={spell.name} src={spell.src} size={24} labelled />
        ))}
        {runePage && (
          <RunePopover player={name.main} keystone={player.loadout!.runes[0]} page={runePage} />
        )}
      </div>
      <ul aria-label="Trang bị cuối trận" className="flex flex-wrap gap-0.5">
        {items.map((item, index) => (
          <li key={index}>
            <RiotIcon name={item.name} src={item.src} size={24} labelled className="rounded" />
          </li>
        ))}
        {roleItem && (
          <li className="ml-1">
            <RiotIcon name={roleItem.name} src={roleItem.src} size={24} labelled className="rounded-full border-esports-accent/60" />
          </li>
        )}
      </ul>
      <dl className="space-y-0.5 text-xs">
        {STATS.map(({ key, label }) => (
          <div key={key} className="flex justify-between gap-2">
            <dt className="text-esports-muted">{label}</dt>
            <dd className="font-semibold tabular-nums">{formatCount(player.stats?.[key])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Damage({ value }: { value: number | null | undefined }) {
  return (
    <span className="hidden text-center sm:block">
      <span className="block font-display text-lg font-bold tabular-nums">{formatCount(value)}</span>
      <span className="block text-[0.6875rem] text-esports-muted">sát thương</span>
    </span>
  );
}

/** The "Tổng quan" tab: opponents face each other, and a tap shows their builds. */
export function LaneBoard({ match, tags }: { match: Match; tags: Map<string, string> }) {
  return (
    <ul aria-label="Đối đầu theo vị trí" className="space-y-2">
      {lanePairs(match).map(({ role, blue, red }) => (
        <li key={`${blue?.id}-${red?.id}`}>
          <details className="group rounded-2xl bg-esports-panel">
            <summary className="grid min-h-16 cursor-pointer list-none grid-cols-[minmax(0,1fr)_2.75rem_minmax(0,1fr)] items-center gap-2 p-2.5 sm:grid-cols-[minmax(0,1fr)_4.5rem_2.75rem_4.5rem_minmax(0,1fr)] [&::-webkit-details-marker]:hidden">
              <Fighter match={match} player={blue} side="blue" />
              <Damage value={blue?.stats?.damage} />
              <span className="text-center font-display text-sm font-bold uppercase text-esports-muted">
                {role || MISSING_VALUE}
              </span>
              <Damage value={red?.stats?.damage} />
              <span className="flex min-w-0 justify-end">
                <Fighter match={match} player={red} side="red" />
              </span>
            </summary>
            <div className="grid grid-cols-2 gap-4 border-t border-esports-border p-3">
              {blue ? <Detail match={match} player={blue} tag={tags.get(blue.id) ?? ""} side="blue" /> : <div />}
              {red && <Detail match={match} player={red} tag={tags.get(red.id) ?? ""} side="red" />}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
