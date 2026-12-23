import { RiotIcon } from "@/components/riot/riot-icon";
import { metrics } from "@/lib/domain/analysis";
import { formatCount, formatPoints, MISSING_VALUE, splitRiotId } from "@/lib/domain/format";
import {
  awardOf,
  kdaRatio,
  type StatTotals,
  type TeamGroup,
} from "@/lib/domain/match-view";
import { buildRunePage } from "@/lib/domain/rune-page";
import type { Match, MatchPlayer, TeamObjectives } from "@/lib/domain/types";
import { getRuneCatalog } from "@/lib/riot-assets";
import { cn } from "@/lib/utils";
import { AwardBadge, ChampionPortrait } from "./champion-portrait";
import { PlayerName } from "./player-name";
import { RunePopover } from "./rune-popover";
import { TEAM_CARD_CLASS, TeamTitle } from "./team-title";

/** Phones stack each player; wide screens line the same cells up in columns. */
const ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-3 lg:grid-cols-[minmax(0,1fr)_13.5rem_7.5rem_repeat(4,5rem)]";

const STATS: Array<{ key: keyof StatTotals; label: string; bar: string }> = [
  { key: "gold", label: "Vàng", bar: "bg-esports-gold" },
  { key: "cs", label: "CS", bar: "bg-esports-violet" },
  { key: "damage", label: "Sát thương", bar: "bg-esports-red" },
  { key: "vision", label: "Tầm nhìn", bar: "bg-esports-blue" },
];

const OBJECTIVES: Array<{ key: keyof TeamObjectives; label: string }> = [
  { key: "tru", label: "Trụ" },
  { key: "rong", label: "Rồng" },
  { key: "baron", label: "Baron" },
  { key: "su_gia", label: "Sứ Giả" },
  { key: "bo_hu_khong", label: "Bọ Hư Không" },
  { key: "rong_ngan_tuoi", label: "Rồng Ngàn Tuổi" },
];

function Objectives({ match, team }: { match: Match; team: TeamGroup }) {
  const own = match.objectives?.[team.side];
  const shown = OBJECTIVES.filter(({ key }) => {
    // The Elder Dragon is rare enough to be listed only when somebody took it.
    if (key === "rong_ngan_tuoi") {
      return Object.values(match.objectives ?? {}).some((side) => (side?.[key] ?? 0) > 0);
    }
    return own?.[key] != null;
  });

  return (
    <ul aria-label="Mục tiêu" className="col-span-2 flex flex-wrap gap-1 lg:col-span-1">
      {shown.map(({ key, label }) => (
        <li
          key={key}
          className="rounded-md border border-esports-border bg-esports-surface px-1.5 py-0.5 text-[0.6875rem] text-esports-muted"
        >
          {label}{" "}
          <strong className="tabular-nums text-esports-text">{formatCount(own?.[key])}</strong>
        </li>
      ))}
    </ul>
  );
}

/** Kills, deaths, and assists, with the ratio and kill participation underneath. */
function Combat({ match, player }: { match: Match; player: MatchPlayer }) {
  const { kda, kp } = metrics(match, player);
  const ratio = kdaRatio(player);

  return (
    <div className="text-right tabular-nums">
      <p className="text-sm font-semibold">
        <span className="sr-only">K/D/A </span>
        {kda.replaceAll("/", " / ")}
      </p>
      <p className="flex flex-col whitespace-nowrap text-[0.6875rem] text-esports-muted lg:flex-row lg:justify-end lg:gap-2">
        {ratio !== null && (
          <span
            className={cn(
              ratio >= 5 && "font-semibold text-esports-gold",
              ratio >= 3 && ratio < 5 && "text-esports-gain",
              ratio < 1 && "text-esports-loss",
            )}
          >
            KDA {formatPoints(ratio)}
          </span>
        )}
        {kp !== null && kp <= 100 && <span>KP {Math.round(kp)}%</span>}
      </p>
    </div>
  );
}

function StatMeter({
  label,
  value,
  max,
  bar,
}: {
  label: string;
  value: number | null | undefined;
  max: number | null;
  bar: string;
}) {
  const share = value != null && max ? (value / max) * 100 : 0;

  return (
    <div className="min-w-0 text-right">
      <span className="block truncate text-[0.625rem] uppercase text-esports-muted lg:sr-only">
        {label}
      </span>
      <span
        className={cn(
          "block text-sm tabular-nums",
          value != null && value === max && "font-bold text-esports-gold",
        )}
      >
        {formatCount(value)}
      </span>
      <span aria-hidden="true" className="mt-1 block h-1 rounded-full bg-esports-surface">
        <span className={cn("block h-full rounded-full", bar)} style={{ width: `${share}%` }} />
      </span>
    </div>
  );
}

function Equipment({ player }: { player: MatchPlayer }) {
  const items = player.loadout?.items ?? [];
  const roleItem = player.loadout?.roleItem;
  if (!items.length && !roleItem) {
    return <p className="col-span-2 text-esports-muted lg:col-span-1">{MISSING_VALUE}</p>;
  }

  return (
    <ul aria-label="Trang bị cuối trận" className="col-span-2 flex flex-wrap gap-0.5 lg:col-span-1">
      {items.map((item, index) => (
        <li key={index}>
          <RiotIcon name={item.name} src={item.src} size={24} labelled className="rounded" />
        </li>
      ))}
      {roleItem && (
        <li className="ml-1">
          <RiotIcon
            name={roleItem.name}
            src={roleItem.src}
            size={24}
            labelled
            className="rounded-full border-esports-violet/60"
          />
        </li>
      )}
    </ul>
  );
}

function PlayerIdentity({
  match,
  player,
  tag,
}: {
  match: Match;
  player: MatchPlayer;
  tag: string;
}) {
  const runePage = buildRunePage(player.loadout, getRuneCatalog());
  const playerName = splitRiotId(player.name).main;

  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <ChampionPortrait player={player} />
      <span className="flex shrink-0 flex-col gap-0.5">
        {player.loadout?.spells.map((spell, index) => (
          <RiotIcon
            key={index}
            name={spell.name}
            src={spell.src}
            size={19}
            labelled
            className="rounded text-[0.5rem]"
          />
        ))}
      </span>
      {runePage && (
        <RunePopover player={playerName} keystone={player.loadout!.runes[0]} page={runePage} />
      )}
      <PlayerName name={player.name} tag={tag} className="ml-1 text-sm">
        <span className="truncate">{player.champion}</span>
        <AwardBadge award={awardOf(match, player.id)} />
      </PlayerName>
    </div>
  );
}

/** One team of the "Tổng quan" tab: objectives, totals, builds, and statistics. */
export function OverviewTeam({
  match,
  team,
  maxima,
  tags,
}: {
  match: Match;
  team: TeamGroup;
  maxima: StatTotals;
  /** Group tag by participant reference. */
  tags: Map<string, string>;
}) {
  return (
    <section className={TEAM_CARD_CLASS[team.side]}>
      <div className={cn(ROW_GRID, "border-b border-esports-border bg-esports-surface/40")}>
        <div className="col-span-2 lg:col-span-1">
          <TeamTitle team={team} />
        </div>
        <Objectives match={match} team={team} />
        <p className="hidden text-right text-[0.625rem] uppercase text-esports-muted lg:block">
          K / D / A
        </p>
        <dl className="col-span-2 grid grid-cols-4 gap-3 lg:contents">
          {STATS.map(({ key, label }) => (
            <div key={key} className="text-right">
              <dt className="truncate text-[0.625rem] uppercase text-esports-muted">{label}</dt>
              <dd className="text-sm font-bold tabular-nums">{formatCount(team.totals[key])}</dd>
            </div>
          ))}
        </dl>
      </div>

      <ul className="divide-y divide-esports-border/70">
        {team.players.map((player) => (
          <li key={player.id} className={ROW_GRID}>
            <PlayerIdentity match={match} player={player} tag={tags.get(player.id) ?? ""} />
            <div className="lg:order-2">
              <Combat match={match} player={player} />
            </div>
            <Equipment player={player} />
            <div className="col-span-2 grid grid-cols-4 gap-3 lg:order-3 lg:contents">
              {STATS.map(({ key, label, bar }) => (
                <div key={key} className="lg:order-3">
                  <StatMeter label={label} value={player.stats?.[key]} max={maxima[key]} bar={bar} />
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
