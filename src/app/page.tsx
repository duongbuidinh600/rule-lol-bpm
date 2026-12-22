import Link from "next/link";
import { LeaderboardTable } from "@/components/leaderboard/leaderboard-table";
import { SummaryCards } from "@/components/leaderboard/summary-cards";
import { LegacyHashRedirect } from "@/components/layout/legacy-hash-redirect";
import { DownloadLinks } from "@/components/match/download-links";
import { MatchCard } from "@/components/match/match-card";
import { TeamFundCard } from "@/components/team-fund/team-fund-card";
import { splitRiotId } from "@/lib/domain/format";
import { buildLeaderboard, type UnrankedMember } from "@/lib/domain/leaderboard";
import { groupSessions } from "@/lib/domain/sessions";
import { formatVietnamDate } from "@/lib/domain/time";
import type { Match } from "@/lib/domain/types";
import { getStore } from "@/lib/runtime/services";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const revalidate = 60;

const RECENT_MATCHES = 3;

function RecentMatches({ matches }: { matches: Match[] }) {
  const recent = groupSessions(matches)
    .flatMap((session) =>
      session.matches
        .map((match, index) => ({
          match,
          label: `${formatVietnamDate(session.date)} · Trận ${index + 1}`,
        }))
        .reverse(),
    )
    .slice(0, RECENT_MATCHES);

  return (
    <Card>
      <CardHeader className="p-4 pb-3">
        <CardTitle>Trận gần đây</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 p-4 pt-0">
        {recent.map(({ match, label }) => (
          <MatchCard key={match.id} match={match} label={label} />
        ))}
        {recent.length ? (
          <Link
            href="/lich-su"
            className="block rounded-md py-2 text-center text-sm font-semibold text-esports-violet hover:underline"
          >
            Xem toàn bộ lịch sử
          </Link>
        ) : (
          <p className="text-sm text-esports-muted">Chờ chốt trận đầu.</p>
        )}
      </CardContent>
    </Card>
  );
}

function UnrankedList({ members }: { members: UnrankedMember[] }) {
  return (
    <div className="border-t border-esports-border p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-esports-muted">
        Chưa xếp hạng · {members.length}
      </h3>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {members.map((member) => (
          <li
            key={member.memberId}
            title={member.name}
            className="rounded-md border border-esports-border bg-esports-surface/50 px-2 py-1 text-xs"
          >
            {splitRiotId(member.name).main}
            {member.tag && <span className="text-esports-muted"> #{member.tag}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default async function HomePage() {
  const store = getStore();
  const [matches, roster] = await Promise.all([store.listMatches({ playerDetail: false }), store.getRoster()]);
  const board = buildLeaderboard(matches, roster);
  const memberCount = roster.members.filter((member) => !member.archived).length;

  return (
    <div className="space-y-5">
      <LegacyHashRedirect />
      <header className="hero-arena flex min-h-36 flex-col justify-center rounded-xl border border-esports-border bg-esports-panel p-5 sm:min-h-44 sm:px-10">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Bảng xếp hạng</h1>
        <p className="mt-1 text-sm text-esports-muted">
          Custom 5v5 Summoner&apos;s Rift
          {board.date && ` · chốt sau buổi ${formatVietnamDate(board.date)}`}
        </p>
      </header>

      <SummaryCards memberCount={memberCount} matchCount={matches.length}>
        <TeamFundCard />
      </SummaryCards>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-esports-border p-4">
            <CardTitle>Thứ hạng hiện tại</CardTitle>
          </CardHeader>
          {board.rows.length ? (
            <LeaderboardTable rows={board.rows} label="Bảng xếp hạng chung" />
          ) : (
            <p className="p-4 text-sm text-esports-muted">
              Chưa có trận đã chốt. Bảng sẽ cập nhật sau khi buổi đầu được ghi vào sổ.
            </p>
          )}
          {board.unranked.length > 0 && <UnrankedList members={board.unranked} />}
        </Card>
        <aside className="space-y-4">
          <RecentMatches matches={matches} />
          <DownloadLinks />
        </aside>
      </div>
    </div>
  );
}
