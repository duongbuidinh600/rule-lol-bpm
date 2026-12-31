import Link from "next/link";
import { Standings } from "@/components/leaderboard/standings";
import { buildLeaderboard } from "@/lib/domain/leaderboard";
import { formatVietnamDate } from "@/lib/domain/time";
import type { Match, Roster } from "@/lib/domain/types";

/**
 * The Leaderboard as it stood after this Match's Session. It is recorded with the closing
 * Match only, so the other Matches point there.
 */
export function SessionStandings({
  match,
  sessionMatches,
  roster,
}: {
  match: Match;
  sessionMatches: Match[];
  roster: Roster;
}) {
  const { rows } = buildLeaderboard([match], roster);
  const title = `Bảng xếp hạng cuối buổi ${formatVietnamDate(match.date)}`;

  if (rows.length) {
    return (
      <section className="space-y-1">
        <h2 className="font-display text-xl font-bold uppercase">{title}</h2>
        <Standings rows={rows} label={title} />
      </section>
    );
  }

  const closing = sessionMatches.findIndex((candidate) => candidate.standings.length > 0);

  return (
    <p className="rounded-xl border border-esports-border bg-esports-panel p-4 text-sm text-esports-muted">
      {closing < 0 ? (
        "Bảng xếp hạng chờ chốt cuối buổi."
      ) : (
        <>
          Bảng xếp hạng chốt một lần vào cuối buổi.{" "}
          <Link
            href={`/tran/${encodeURIComponent(sessionMatches[closing].id)}/thong-ke`}
            className="font-semibold text-esports-accent hover:underline"
          >
            Xem ở Trận {closing + 1}
          </Link>
        </>
      )}
    </p>
  );
}
