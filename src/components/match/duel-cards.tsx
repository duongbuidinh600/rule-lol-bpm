import { metrics, scoreRows } from "@/lib/domain/analysis";
import { lanePairs } from "@/lib/domain/arena-view";
import { MISSING_VALUE, splitRiotId } from "@/lib/domain/format";
import { awardOf } from "@/lib/domain/match-view";
import type { Match, MatchPlayer, TeamSide } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { AwardBadge, ChampionPortrait } from "./champion-portrait";
import { GradeBadge, SignedPoints } from "./score";

function Duelist({ match, player, tag, side }: { match: Match; player: MatchPlayer; tag: string; side: TeamSide }) {
  const name = splitRiotId(player.name);
  const opponent = player.opponent ? splitRiotId(player.opponent).main : MISSING_VALUE;
  const head = (
    <span className="block space-y-1.5">
      <span className="flex min-w-0 items-center gap-2">
        <ChampionPortrait player={player} />
        <span className="min-w-0">
          <span className={cn("block break-words text-sm font-semibold leading-tight", side === "blue" ? "text-esports-blue" : "text-esports-red")}>
            {name.main}
          </span>
          <span className="block truncate text-xs text-esports-muted">{tag ? `#${tag}` : name.tag}</span>
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-x-2">
        <GradeBadge grade={player.grade} />
        <SignedPoints value={player.delta} className="font-display text-3xl font-bold" />
        <AwardBadge award={awardOf(match, player.id)} />
      </span>
      <span className="block text-xs text-esports-muted">
        Đối đầu <SignedPoints value={player.matchup} />
      </span>
    </span>
  );
  const facts: Array<[string, string]> = [
    ["Tướng", player.champion || MISSING_VALUE],
    ["K/D/A", metrics(match, player).kda.replaceAll("/", " / ")],
    ["Đối thủ", opponent],
    ...((player.scoreParts ? scoreRows(player) : []) as Array<[string, string]>),
  ];

  return (
    <details className="group min-w-0">
      <summary className="min-h-11 cursor-pointer list-none rounded-xl p-2 hover:bg-esports-surface [&::-webkit-details-marker]:hidden">
        {head}
        <span className="mt-1 block text-xs font-semibold text-esports-accent group-open:hidden">
          {player.scoreParts ? "Cách tính điểm" : "Chi tiết"}
        </span>
      </summary>
      <dl className="mt-1 space-y-1 rounded-xl bg-esports-bg/60 p-2 text-xs">
        {facts.map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-2">
            <dt className="text-esports-muted">{label}</dt>
            <dd className="break-words text-right font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** The "Thống kê" tab: one card per lane, with the grade and score of both opponents. */
export function DuelCards({ match, tags }: { match: Match; tags: Map<string, string> }) {
  return (
    <ul aria-label="Điểm theo vị trí" className="grid items-start gap-2 lg:grid-cols-5">
      {lanePairs(match).map(({ role, blue, red }) => (
        <li key={`${blue?.id}-${red?.id}`} className="rounded-2xl bg-esports-panel p-2">
          <h2 className="text-center font-display text-lg font-bold uppercase text-esports-muted">
            {role || MISSING_VALUE}
          </h2>
          <div className="grid grid-cols-2 items-start gap-2 lg:grid-cols-1 lg:divide-y lg:divide-esports-border">
            {blue ? <Duelist match={match} player={blue} tag={tags.get(blue.id) ?? ""} side="blue" /> : <div />}
            {red && <Duelist match={match} player={red} tag={tags.get(red.id) ?? ""} side="red" />}
          </div>
        </li>
      ))}
    </ul>
  );
}
