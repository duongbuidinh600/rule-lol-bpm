import { Suspense } from "react";
import type { Metadata } from "next";
import { DownloadLinks } from "@/components/match/download-links";
import { SessionBrowser, SessionTabs } from "@/components/match/session-browser";
import { SessionCard } from "@/components/match/session-card";
import { groupSessions, sessionScores } from "@/lib/domain/sessions";
import { formatVietnamDate } from "@/lib/domain/time";
import { getStore } from "@/lib/runtime/services";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Lịch sử trận",
};

export default async function MatchHistoryPage() {
  const store = getStore();
  const [matches, roster] = await Promise.all([store.listMatches({ playerDetail: false }), store.getRoster()]);
  const sessions = groupSessions(matches).map((session) => ({
    date: session.date,
    label: formatVietnamDate(session.date).slice(0, 5),
    meta: `${session.matches.length} trận`,
    content: <SessionCard session={session} scores={sessionScores(session, roster)} />,
  }));

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl font-bold leading-tight sm:text-5xl">Lịch sử trận</h1>
          <p className="text-sm text-esports-muted">
            Các buổi đấu custom 5v5 theo ngày (giờ Việt Nam).
          </p>
        </div>
      </header>

      {sessions.length ? (
        <Suspense fallback={<SessionTabs sessions={sessions} />}>
          <SessionBrowser sessions={sessions} />
        </Suspense>
      ) : (
        <p className="rounded-2xl bg-esports-panel p-5 text-sm text-esports-muted">
          Chưa có trận đã chốt. Kết quả sẽ xuất hiện ở đây sau khi được ghi vào sổ.
        </p>
      )}
      <DownloadLinks />
    </div>
  );
}
