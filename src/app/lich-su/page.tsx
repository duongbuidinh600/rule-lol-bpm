import { Suspense } from "react";
import type { Metadata } from "next";
import { DownloadLinks } from "@/components/match/download-links";
import { OpenSessionFromQuery } from "@/components/match/open-session-from-query";
import { SessionCard } from "@/components/match/session-card";
import { groupSessions, sessionScores } from "@/lib/domain/sessions";
import { getStore } from "@/lib/runtime/services";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Lịch sử trận",
};

export default async function MatchHistoryPage() {
  const store = getStore();
  const [matches, roster] = await Promise.all([store.listMatches({ playerDetail: false }), store.getRoster()]);
  const sessions = groupSessions(matches);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Lịch sử trận</h1>
          <p className="mt-1 text-sm text-esports-muted">
            Các buổi đấu custom 5v5 theo ngày (giờ Việt Nam).
          </p>
        </div>
        <DownloadLinks />
      </header>

      {sessions.map((session, index) => (
        <SessionCard
          key={session.date}
          session={session}
          scores={sessionScores(session, roster)}
          defaultOpen={index === 0}
        />
      ))}
      {!sessions.length && (
        <p className="rounded-xl border border-esports-border bg-esports-panel p-5 text-sm text-esports-muted">
          Chưa có trận đã chốt. Kết quả sẽ xuất hiện ở đây sau khi được ghi vào sổ.
        </p>
      )}
      <Suspense fallback={null}>
        <OpenSessionFromQuery />
      </Suspense>
    </div>
  );
}
