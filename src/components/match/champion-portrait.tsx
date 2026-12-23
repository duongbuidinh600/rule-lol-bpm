import { RiotIcon } from "@/components/riot/riot-icon";
import { MISSING_VALUE } from "@/lib/domain/format";
import type { Award } from "@/lib/domain/match-view";
import type { MatchPlayer } from "@/lib/domain/types";
import { Badge } from "@/components/ui/badge";

export function ChampionPortrait({ player }: { player: MatchPlayer }) {
  const level = player.loadout?.level;

  return (
    <span className="relative inline-flex shrink-0">
      <RiotIcon name={player.champion || MISSING_VALUE} src={player.portrait} size={40} />
      {level ? (
        <span className="absolute -bottom-1 -right-1 rounded border border-esports-border bg-esports-bg px-1 text-[0.625rem] font-bold leading-tight tabular-nums">
          <span className="sr-only">Cấp </span>
          {level}
        </span>
      ) : null}
    </span>
  );
}

export function AwardBadge({ award }: { award: Award | null }) {
  if (!award) return null;
  return (
    <Badge variant={award === "MVP" ? "gold" : "default"} className="px-1 py-0 text-[0.625rem]">
      {award}
    </Badge>
  );
}
