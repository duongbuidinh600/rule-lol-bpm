import Link from "next/link";
import { ChartColumn, ChevronDown } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { analysisLink } from "@/lib/domain/analysis";
import { MISSING_VALUE, splitRiotId } from "@/lib/domain/format";
import type { Session, SessionScore } from "@/lib/domain/sessions";
import { formatVietnamDate } from "@/lib/domain/time";
import { MatchCard } from "./match-card";
import { PlayerName } from "./player-name";
import { GradeBadge, SignedPoints } from "./score";

const STICKY = "sticky left-0 z-10 bg-esports-panel";

function ScoreMatrix({ session, scores }: { session: Session; scores: SessionScore[] }) {
  const date = formatVietnamDate(session.date);

  return (
    <Table aria-label={`Điểm từng người ngày ${date}`}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={`${STICKY} pl-3 sm:pl-4`}>Người chơi</TableHead>
          {session.matches.map((match, index) => (
            <TableHead key={match.id} className="whitespace-nowrap px-1.5 text-center sm:px-3">
              <Link
                href={`/tran/${encodeURIComponent(match.id)}/thong-ke`}
                className="rounded-sm hover:text-esports-violet"
              >
                Trận {index + 1}
              </Link>
            </TableHead>
          ))}
          <TableHead className="pr-3 text-right sm:pr-4">Tổng buổi</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {scores.map((score) => (
          <TableRow key={score.id}>
            <TableCell className={`${STICKY} max-w-36 pl-3 pr-1 sm:max-w-none sm:pl-4`}>
              <Link
                href={analysisLink(session.date, score.id)}
                aria-label={`Phân tích ${splitRiotId(score.name).main} ngày ${date}`}
                className="group flex min-w-0 items-center gap-2 rounded-sm"
              >
                <PlayerName
                  name={score.name}
                  tag={score.tag}
                  className="group-hover:text-esports-violet"
                />
                <ChartColumn
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-esports-violet/70"
                />
              </Link>
            </TableCell>
            {score.results.map((result, index) => (
              <TableCell key={session.matches[index].id} className="px-1.5 text-center sm:px-3">
                {result ? (
                  <span className="inline-flex flex-col items-center gap-1 sm:flex-row sm:gap-2">
                    <GradeBadge grade={result.grade} />
                    <SignedPoints value={result.delta} className="text-xs sm:w-12 sm:text-right" />
                  </span>
                ) : (
                  <span className="text-esports-muted">
                    <span aria-hidden="true">{MISSING_VALUE}</span>
                    <span className="sr-only">Không tham gia</span>
                  </span>
                )}
              </TableCell>
            ))}
            <TableCell className="pr-3 text-right sm:pr-4">
              <SignedPoints value={score.total} className="font-bold" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** One Session: its Matches, every participant's grades, and the Session totals. */
export function SessionCard({
  session,
  scores,
  defaultOpen,
}: {
  session: Session;
  scores: SessionScore[];
  defaultOpen: boolean;
}) {
  const date = formatVietnamDate(session.date);

  return (
    <details
      id={`buoi-${session.date}`}
      data-session={session.date}
      open={defaultOpen}
      className="group scroll-mt-20 overflow-hidden rounded-xl border border-esports-border bg-esports-panel"
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 hover:bg-esports-surface/50 [&::-webkit-details-marker]:hidden">
        <h2 className="text-lg font-bold tabular-nums">{date}</h2>
        <span className="text-sm text-esports-muted">{session.matches.length} trận</span>
        {!session.finalized && <Badge variant="gold">Chờ chốt cuối buổi</Badge>}
        <ChevronDown
          aria-hidden="true"
          className="ml-auto size-5 text-esports-muted transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="border-t border-esports-border">
        <div className="grid gap-2 p-3 sm:grid-cols-2 sm:p-4">
          {session.matches.map((match, index) => (
            <MatchCard key={match.id} match={match} label={`Trận ${index + 1}`} />
          ))}
        </div>
        <div className="border-t border-esports-border">
          <ScoreMatrix session={session} scores={scores} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-esports-border p-4">
          <p className="text-sm text-esports-muted">
            Đối chiếu từng trận với người cùng vị trí.
          </p>
          <Button variant="secondary" size="sm" asChild>
            <Link href={analysisLink(session.date)}>
              <ChartColumn />
              Phân tích cá nhân
            </Link>
          </Button>
        </div>
      </div>
    </details>
  );
}
