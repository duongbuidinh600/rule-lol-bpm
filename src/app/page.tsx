import Link from "next/link";
import { Standings } from "@/components/leaderboard/standings";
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
    <section aria-labelledby="recent-title" className="space-y-2">
      <h2 id="recent-title" className="font-display text-xl font-bold uppercase">Trận gần đây</h2>
      {recent.map(({ match, label }) => (
        <MatchCard key={match.id} match={match} label={label} />
      ))}
      {recent.length ? (
        <Link href="/lich-su" className="flex min-h-11 items-center justify-center text-sm font-semibold text-esports-accent hover:underline">
          Xem toàn bộ lịch sử
        </Link>
      ) : (
        <p className="text-sm text-esports-muted">Chờ chốt trận đầu.</p>
      )}
    </section>
  );
}

function UnrankedList({ members }: { members: UnrankedMember[] }) {
  return (
    <div>
      <h2 className="text-xs font-semibold uppercase tracking-wider text-esports-muted">
        Chưa xếp hạng · {members.length}
      </h2>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {members.map((member) => (
          <li
            key={member.memberId}
            title={member.name}
            className="max-w-full break-words rounded-full bg-esports-panel px-3 py-1.5 text-xs"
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

  const headLink = "underline underline-offset-4 hover:text-esports-text";

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <LegacyHashRedirect />
      <div className="min-w-0 space-y-4">
        <header>
          <h1 className="text-4xl font-bold leading-tight sm:text-5xl">Bảng xếp hạng</h1>
          <p className="text-sm text-esports-muted">
            {board.date && `Sau buổi ${formatVietnamDate(board.date)} · `}
            <Link href="/lich-su" className={headLink}>{matches.length} trận</Link>
            {" · "}
            <Link href="/nguoi-choi" className={headLink}>{memberCount} thành viên</Link>
          </p>
        </header>
        {board.rows.length ? (
          <Standings rows={board.rows} label="Bảng xếp hạng chung" podium />
        ) : (
          <p className="rounded-2xl bg-esports-panel p-4 text-sm text-esports-muted">
            Chưa có trận đã chốt. Bảng sẽ cập nhật sau khi buổi đầu được ghi vào sổ.
          </p>
        )}
        {board.unranked.length > 0 && <UnrankedList members={board.unranked} />}
        <p className="text-xs leading-5 text-esports-muted">
          Hệ thống đang trong giai đoạn phát triển. Mọi thắc mắc về thứ hạng chúng tôi không giải quyết
        </p>
      </div>
      <aside className="min-w-0 space-y-5">
        <RecentMatches matches={matches} />
        <div data-slot="team-fund" className="empty:hidden">
          <TeamFundCard />
        </div>
        <DownloadLinks />
      </aside>
    </div>
  );
}
