import { ChevronDown } from "lucide-react";
import { metrics, scoreRows } from "@/lib/domain/analysis";
import { MISSING_VALUE, splitRiotId } from "@/lib/domain/format";
import { awardOf, type TeamGroup } from "@/lib/domain/match-view";
import type { Match, MatchPlayer } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { AwardBadge, ChampionPortrait } from "./champion-portrait";
import { PlayerName } from "./player-name";
import { GradeBadge, SignedPoints } from "./score";
import { TEAM_CARD_CLASS, TeamTitle } from "./team-title";

const ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-3 gap-y-1.5 px-3 py-2.5 lg:grid-cols-[minmax(0,1.4fr)_5rem_5.5rem_minmax(0,1fr)_5rem_7.5rem_1rem]";
const WIDE = "hidden text-sm lg:block";

const hasScoreParts = (player: MatchPlayer) => Boolean(player.scoreParts);

function Summary({ match, player, tag }: { match: Match; player: MatchPlayer; tag: string }) {
  const kda = metrics(match, player).kda.replaceAll("/", " / ");
  const opponent = player.opponent ? splitRiotId(player.opponent).main : MISSING_VALUE;

  return (
    <>
      <span className="flex min-w-0 items-center gap-2.5">
        <ChampionPortrait player={player} />
        <PlayerName name={player.name} tag={tag} className="text-sm">
          <span className="truncate">{player.champion}</span>
          <AwardBadge award={awardOf(match, player.id)} />
        </PlayerName>
      </span>
      <span className={WIDE}>{player.role || MISSING_VALUE}</span>
      <span className={cn(WIDE, "text-right tabular-nums")}>{kda}</span>
      <span className={cn(WIDE, "truncate text-esports-muted")}>{opponent}</span>
      <span className={cn(WIDE, "text-right")}>
        <SignedPoints value={player.matchup} />
      </span>
      <span className="flex items-center justify-end gap-2">
        <GradeBadge grade={player.grade} />
        <SignedPoints value={player.delta} className="w-12 text-right text-sm font-bold" />
      </span>
      {hasScoreParts(player) ? (
        <ChevronDown
          aria-hidden="true"
          className="size-4 text-esports-muted transition-transform group-open:rotate-180"
        />
      ) : (
        <span />
      )}
      {/* Phones have no room for the columns above, so they read as one line. */}
      <span className="col-span-3 text-xs tabular-nums text-esports-muted lg:hidden">
        {player.role || MISSING_VALUE} · {kda} · vs {opponent} · đối đầu{" "}
        <SignedPoints value={player.matchup} />
      </span>
    </>
  );
}

function PlayerRow(props: { match: Match; player: MatchPlayer; tag: string }) {
  if (!hasScoreParts(props.player)) {
    return (
      <div className={ROW_GRID}>
        <Summary {...props} />
      </div>
    );
  }

  return (
    <details className="group">
      <summary
        className={cn(
          ROW_GRID,
          "cursor-pointer list-none hover:bg-esports-surface/50 [&::-webkit-details-marker]:hidden",
        )}
      >
        <Summary {...props} />
      </summary>
      <dl className="grid grid-cols-2 gap-2 bg-esports-bg/50 p-3 sm:grid-cols-4">
        {scoreRows(props.player).map(([label, value]) => (
          <div key={label} className="rounded-lg border border-esports-border px-2.5 py-1.5">
            <dt className="text-[0.6875rem] text-esports-muted">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** One team of the "Thống kê" tab: lane opponents, grades, and how each score was built. */
export function StatsTeam({
  match,
  team,
  tags,
}: {
  match: Match;
  team: TeamGroup;
  /** Group tag by participant reference. */
  tags: Map<string, string>;
}) {
  return (
    <section className={TEAM_CARD_CLASS[team.side]}>
      <div className="border-b border-esports-border bg-esports-surface/40 px-3 py-3">
        <TeamTitle team={team} />
      </div>
      <div
        aria-hidden="true"
        className={cn(
          ROW_GRID,
          "hidden border-b border-esports-border py-2 text-xs font-semibold uppercase tracking-wider text-esports-muted lg:grid",
        )}
      >
        <span>Người chơi</span>
        <span>Vị trí</span>
        <span className="text-right">K/D/A</span>
        <span>Đối thủ</span>
        <span className="text-right">Đối đầu</span>
        <span className="text-right">Hạng · Điểm</span>
      </div>
      <div className="divide-y divide-esports-border/70">
        {team.players.map((player) => (
          <PlayerRow
            key={player.id}
            match={match}
            player={player}
            tag={tags.get(player.id) ?? ""}
          />
        ))}
      </div>
    </section>
  );
}
