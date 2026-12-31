import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { loadSession } from "@/components/analysis/load-session";
import { PlayerLayout } from "@/components/analysis/player-layout";
import { PlayerScoreboard } from "@/components/analysis/player-scoreboard";
import { PlayerSwitcher } from "@/components/analysis/player-switcher";
import { SessionSummary } from "@/components/analysis/session-summary";
import { buildSessionView } from "@/components/analysis/session-view";
import { Button } from "@/components/ui/button";
import { formatVietnamDate, isValidIsoDate } from "@/lib/domain/time";

export const revalidate = 60;

/** No date is built ahead of time; each one is cached on its first visit. */
export function generateStaticParams() {
  return [];
}

type PageProps = { params: Promise<{ date: string }> };

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { date } = await params;
  return {
    title: isValidIsoDate(date)
      ? `Phân tích cá nhân ${formatVietnamDate(date)}`
      : "Phân tích cá nhân",
  };
}

function HistoryLink({ date }: { date: string }) {
  const known = isValidIsoDate(date);
  return (
    <Link
      href={known ? `/lich-su?date=${date}` : "/lich-su"}
      className="inline-flex min-h-11 items-center gap-1.5 text-sm text-esports-accent hover:underline"
    >
      <ArrowLeft className="size-4" />
      {known ? `Về lịch sử ngày ${formatVietnamDate(date)}` : "Về lịch sử trận"}
    </Link>
  );
}

export default async function SessionAnalysisPage({ params }: PageProps) {
  const { date } = await params;
  const session = await loadSession(date);
  const view =
    session &&
    buildSessionView(session.matches, session.roster, session.review);

  if (!view) {
    return (
      <div className="space-y-4">
        <HistoryLink date={date} />
        <div className="rounded-xl border border-esports-border bg-esports-panel p-5">
          <h1 className="text-lg font-semibold">Chưa có dữ liệu phân tích</h1>
          <p className="mt-1 text-sm text-esports-muted">
            Chọn ngày có trận đã chốt trong lịch sử.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <HistoryLink date={view.date} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl font-bold leading-tight sm:text-5xl">
            Phân tích cá nhân
          </h1>
          <p className="mt-1 text-sm text-esports-muted">
            {formatVietnamDate(view.date)} · {view.matches.length} trận ·{" "}
            {view.people.length} người chơi
          </p>
        </div>
        <Button asChild variant="secondary">
          <a href={`/phan-tich/${view.date}/bao-cao`}>
            <Download />
            Tải báo cáo cả buổi
          </a>
        </Button>
      </div>

      <SessionSummary matches={view.matches} overview={view.overview} />

      {/* Reading `?player=` happens in the browser; until then the list shows. */}
      <Suspense fallback={<PlayerLayout list={<PlayerScoreboard people={view.people} />} />}>
        <PlayerSwitcher people={view.people} />
      </Suspense>
    </div>
  );
}
