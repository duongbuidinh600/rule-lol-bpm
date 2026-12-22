import type { Metadata } from "next";
import { MatchHeader } from "@/components/match/match-header";
import { SessionStandings } from "@/components/match/session-standings";
import { StatsTeam } from "@/components/match/stats-team";
import { teamGroups } from "@/lib/domain/match-view";
import { loadMatch } from "../load-match";

export const revalidate = 60;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Thống kê trận ${(await params).id}` };
}

export default async function MatchStatisticsPage({ params }: Props) {
  const { match, number, tags, sessionMatches, roster } = await loadMatch((await params).id);

  return (
    <div className="space-y-4">
      <MatchHeader match={match} number={number} tab="thong-ke" />
      {teamGroups(match).map((team) => (
        <StatsTeam key={team.side} match={match} team={team} tags={tags} />
      ))}
      {!match.players.some((player) => player.scoreParts) && (
        <p className="text-sm text-esports-muted">
          Trận này chưa lưu thành phần tính điểm, nên chỉ có điểm đã chốt.
        </p>
      )}
      <SessionStandings match={match} sessionMatches={sessionMatches} roster={roster} />
    </div>
  );
}
