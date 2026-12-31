import type { Metadata } from "next";
import { MatchHeader } from "@/components/match/match-header";
import { LaneBoard } from "@/components/match/lane-board";
import { TeamCompare } from "@/components/match/team-compare";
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

  return (
    <div className="space-y-4">
      <MatchHeader match={match} number={number} tab="tong-quan" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
        {/* The team totals come first on a phone and stand aside on a wide screen. */}
        <div className="min-w-0 lg:order-2">
          <TeamCompare match={match} />
        </div>
        <div className="min-w-0">
          <LaneBoard match={match} tags={tags} />
        </div>
      </div>
    </div>
  );
}
