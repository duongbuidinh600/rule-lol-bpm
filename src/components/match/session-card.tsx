import Link from "next/link";
import { ChartColumn } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { analysisLink } from "@/lib/domain/analysis";
import { splitRiotId } from "@/lib/domain/format";
import type { Session, SessionScore } from "@/lib/domain/sessions";
import { formatVietnamDate } from "@/lib/domain/time";
import { MatchCard } from "./match-card";
import { GradeBadge, SignedPoints } from "./score";

/** The bar grows right of the middle line for a gain and left of it for a loss. */
function DivergingBar({ value, max }: { value: number; max: number }) {
  const width = max ? (Math.abs(value) / max) * 50 : 0;
  return (
    <span aria-hidden="true" className="relative block h-3.5">
      <span className="absolute inset-y-0 left-1/2 w-px bg-esports-border" />
      <span
        className={value > 0 ? "absolute inset-y-0 rounded bg-esports-gain" : "absolute inset-y-0 rounded bg-esports-loss"}
        style={value > 0 ? { left: "50%", width: `${width}%` } : { right: "50%", width: `${width}%` }}
      />
    </span>
  );
}

function ScoreChart({ session, scores }: { session: Session; scores: SessionScore[] }) {
  const date = formatVietnamDate(session.date);
  const max = Math.max(...scores.map((score) => Math.abs(score.total ?? 0)), 0);

  return (
    <section className="rounded-2xl bg-esports-panel p-4">
      <h2 className="font-display text-xl font-bold uppercase">Cộng/trừ cả buổi</h2>
      <ul aria-label={`Điểm từng người ngày ${date}`} className="mt-1 divide-y divide-esports-border/60">
        {scores.map((score) => (
          <li key={score.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,7rem)_3.5rem] items-center gap-x-3 py-1">
            <Link
              href={analysisLink(session.date, score.id)}
              aria-label={`Phân tích ${splitRiotId(score.name).main} ngày ${date}`}
              className="flex min-h-11 min-w-0 items-center text-sm font-semibold hover:text-esports-accent"
            >
              <span className="truncate" title={score.name}>{splitRiotId(score.name).main}</span>
            </Link>
            <DivergingBar value={score.total ?? 0} max={max} />
            <SignedPoints value={score.total} className="text-right font-display text-lg font-bold" />
            <ul className="col-span-3 flex flex-wrap gap-x-4 gap-y-1 pb-1 text-xs text-esports-muted">
              {score.results.map((result, index) => (
                <li key={session.matches[index].id} className="flex items-center gap-1.5">
                  Trận {index + 1}
                  {result ? (
                    <>
                      <GradeBadge grade={result.grade} />
                      <SignedPoints value={result.delta} />
                    </>
                  ) : (
                    <span>· không đánh</span>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Star({ scores }: { scores: SessionScore[] }) {
  const best = scores.find((score) => (score.total ?? 0) > 0);
  if (!best) return null;
  return (
    <section className="rounded-2xl bg-esports-panel p-4">
      <h2 className="font-display text-xl font-bold uppercase">Ngôi sao buổi đấu</h2>
      <p className="flex flex-wrap items-center gap-x-3">
        <SignedPoints value={best.total} className="font-display text-6xl font-bold" />
        <span className="min-w-0 break-words font-semibold">{splitRiotId(best.name).main}</span>
      </p>
    </section>
  );
}

/** One Session: its Matches, its best player, and every participant's Session total. */
export function SessionCard({ session, scores }: { session: Session; scores: SessionScore[] }) {
  const date = formatVietnamDate(session.date);

  return (
    <section aria-label={`Buổi ${date}`} className="grid items-start gap-4 xl:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <p className="flex flex-wrap items-center gap-2 text-sm text-esports-muted">
          <span className="tabular-nums">{date} · {session.matches.length} trận</span>
          {!session.finalized && <Badge variant="gold">Chờ chốt cuối buổi</Badge>}
        </p>
        {session.matches.map((match, index) => (
          <MatchCard key={match.id} match={match} label={`Trận ${index + 1}`} />
        ))}
        <Star scores={scores} />
        <Button asChild>
          <Link href={analysisLink(session.date)}>
            <ChartColumn />
            Phân tích cá nhân
          </Link>
        </Button>
      </div>
      <ScoreChart session={session} scores={scores} />
    </section>
  );
}
