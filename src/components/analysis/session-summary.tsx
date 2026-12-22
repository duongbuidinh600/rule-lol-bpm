import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatCount, formatDuration } from "@/lib/domain/format";
import { Disclosure } from "./disclosure";
import type { MatchResultView, SessionView } from "./session-view";

function Winner({ side }: { side: MatchResultView["winner"] }) {
  if (side === "blue") {
    return <span className="text-esports-blue">Đội Xanh thắng</span>;
  }
  if (side === "red") {
    return <span className="text-esports-red">Đội Đỏ thắng</span>;
  }
  return <span className="text-esports-muted">Chưa rõ kết quả</span>;
}

/** What happened in the Session: the Match results, then the authored overview. */
export function SessionSummary({
  matches,
  overview,
}: Pick<SessionView, "matches" | "overview">) {
  const [lead, ...rest] = overview;
  return (
    <section
      aria-label="Diễn biến buổi đấu"
      className="overflow-hidden rounded-xl border border-esports-border bg-esports-panel"
    >
      <ul className="divide-y divide-esports-border">
        {matches.map((match) => (
          <li key={match.id}>
            <Link
              href={`/tran/${encodeURIComponent(match.id)}/tong-quan`}
              className="flex min-h-11 items-center gap-3 px-4 py-2.5 text-sm hover:bg-esports-surface"
            >
              <span className="font-semibold">Trận {match.number}</span>
              <span className="min-w-0 flex-1 truncate">
                <Winner side={match.winner} />
              </span>
              <span className="tabular-nums">
                <span className="text-esports-blue">
                  {formatCount(match.killsBlue)}
                </span>
                {" – "}
                <span className="text-esports-red">
                  {formatCount(match.killsRed)}
                </span>
              </span>
              <span className="tabular-nums text-esports-muted">
                {formatDuration(match.duration)}
              </span>
              <ChevronRight className="size-4 text-esports-muted" />
            </Link>
          </li>
        ))}
      </ul>

      {lead ? (
        <>
          <div className="border-t border-esports-border p-4">
            <h2 className="text-sm font-semibold">
              Diễn biến và chênh lệch hai đội
            </h2>
            <p className="mt-2 max-w-3xl leading-7 text-esports-muted">{lead}</p>
          </div>
          {rest.length ? (
            <Disclosure title="Đọc tiếp diễn biến">
              <div className="max-w-3xl space-y-3 leading-7 text-esports-muted">
                {rest.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </Disclosure>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
