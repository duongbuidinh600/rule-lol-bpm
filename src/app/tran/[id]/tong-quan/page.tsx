import type { Metadata } from "next";
import { MatchHeader } from "@/components/match/match-header";
import { OverviewTeam } from "@/components/match/overview-team";
import { statMaxima, teamGroups } from "@/lib/domain/match-view";
import { loadMatch } from "../load-match";

export const revalidate = 60;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Tổng quan trận ${(await params).id}` };
}

export default async function MatchOverviewPage({ params }: Props) {
  const { match, number, tags } = await loadMatch((await params).id);
  const maxima = statMaxima(match);

  return (
    <div className="space-y-4">
      <MatchHeader match={match} number={number} tab="tong-quan" />
      {teamGroups(match).map((team) => (
        <OverviewTeam key={team.side} match={match} team={team} maxima={maxima} tags={tags} />
      ))}
    </div>
  );
}
