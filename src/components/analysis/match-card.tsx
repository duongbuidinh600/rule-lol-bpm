import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { RiotIcon } from "@/components/riot/riot-icon";
import { Badge, gradeToBadgeVariant, type BadgeVariant } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatDuration,
  formatPoints,
  MISSING_VALUE,
  splitRiotId,
} from "@/lib/domain/format";
import { cn } from "@/lib/utils";
import { Disclosure } from "./disclosure";
import { scoreTone } from "@/components/ui/score-tone";
import type {
  AuditStatus,
  MatchOutcome,
  PersonMatchView,
} from "./session-view";

const OUTCOMES: Record<MatchOutcome, { label: string; variant: BadgeVariant }> = {
  win: { label: "Thắng", variant: "gain" },
  loss: { label: "Thua", variant: "loss" },
  unknown: { label: "Chưa rõ kết quả", variant: "secondary" },
};

const AUDIT_HINTS: Record<AuditStatus, { label: string; tone: string }> = {
  match: { label: "Khớp điểm đã chốt", tone: "text-esports-gain" },
  mismatch: { label: "Chênh lệch, cần đối soát", tone: "text-esports-loss" },
  unverified: { label: "Thiếu bảng tính gốc", tone: "text-esports-muted" },
};

function MatchHeader({ match }: { match: PersonMatchView }) {
  const outcome = OUTCOMES[match.outcome];
  return (
    <header className="flex items-center gap-3 p-4">
      <RiotIcon name={match.champion} src={match.portrait} size={44} />
      <div className="min-w-0 flex-1">
        <h3 className="flex flex-wrap items-center gap-x-2 font-semibold">
          Trận {match.number}
          <Badge variant={outcome.variant}>{outcome.label}</Badge>
        </h3>
        <p className="truncate text-sm text-esports-muted">
          {match.champion || "Chưa rõ tướng"} ·{" "}
          {match.role || "Chưa rõ vị trí"} · {formatDuration(match.duration)}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        <Badge variant={gradeToBadgeVariant(match.grade)}>
          {match.grade || MISSING_VALUE}
        </Badge>
        <strong className={cn("tabular-nums", scoreTone(match.delta))}>
          {formatPoints(match.delta, { signed: true })}
        </strong>
      </div>
    </header>
  );
}

function Commentary({ match }: { match: PersonMatchView }) {
  if (match.commentary) {
    return (
      <div className="px-4 pb-4">
        <h4 className="font-semibold leading-snug">{match.commentary.title}</h4>
        <p className="mt-2 leading-7 text-esports-text/90">
          {match.commentary.text}
        </p>
      </div>
    );
  }
  return (
    <ul className="list-disc space-y-1 pb-4 pl-9 pr-4 text-sm leading-6">
      {match.observations.length ? (
        match.observations.map((text) => <li key={text}>{text}</li>)
      ) : (
        <li>Chưa đủ thống kê để nhận xét màn trình diễn.</li>
      )}
    </ul>
  );
}

function BuildReview({ build }: { build: NonNullable<PersonMatchView["build"]> }) {
  return (
    <Disclosure title="Lên đồ" hint={build.status}>
      <p className="text-sm font-medium text-esports-violet">{build.status}</p>
      <p className="mt-2 leading-7 text-esports-muted">{build.text}</p>
      {build.source ? (
        <a
          href={build.source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-block text-sm text-esports-violet underline underline-offset-4"
        >
          Đối chiếu dữ liệu Riot · {build.source.patch}
        </a>
      ) : null}
    </Disclosure>
  );
}

function Comparison({ match }: { match: PersonMatchView }) {
  const opponent = match.opponentName
    ? splitRiotId(match.opponentName).main
    : "Chưa xác định";
  return (
    <Disclosure
      title="Chỉ số đối chiếu"
      hint={`Bạn và ${opponent}`}
      open={!match.commentary}
    >
      <Table aria-label={`So sánh cùng vị trí trận ${match.number}`}>
        <TableHeader>
          <TableRow>
            <TableHead className="px-0">Chỉ số</TableHead>
            <TableHead className="px-2 text-right">Bạn</TableHead>
            <TableHead className="max-w-28 px-0 text-right normal-case tracking-normal">
              <span className="block truncate">{opponent}</span>
              <span className="block truncate font-normal">
                {match.opponentChampion ?? "Đối thủ"}
              </span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {match.rows.map(([label, own, other]) => (
            <TableRow key={label}>
              <th scope="row" className="py-2 text-left font-normal text-esports-muted">
                {label}
              </th>
              <TableCell className="px-2 py-2 text-right font-semibold tabular-nums">
                {own}
              </TableCell>
              <TableCell className="px-0 py-2 text-right tabular-nums">
                {other}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Disclosure>
  );
}

function ScoreAuditPanel({ audit }: { audit: PersonMatchView["audit"] }) {
  const hint = AUDIT_HINTS[audit.status];
  return (
    <Disclosure
      title="Giải thích điểm"
      hint={<span className={hint.tone}>{hint.label}</span>}
    >
      <dl className="divide-y divide-esports-border text-sm">
        {audit.rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 py-1.5">
            <dt className="text-esports-muted">{label}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm leading-6 text-esports-muted">
        {audit.explanation}
      </p>
      <p className="mt-2 text-xs text-esports-muted">
        Phiên bản chấm: {audit.scoringRule || "Chưa lưu"}
      </p>
    </Disclosure>
  );
}

export function MatchCard({ match }: { match: PersonMatchView }) {
  return (
    <article className="overflow-hidden rounded-xl border border-esports-border bg-esports-panel">
      <MatchHeader match={match} />
      <Commentary match={match} />
      {match.build ? <BuildReview build={match.build} /> : null}
      <Comparison match={match} />
      <ScoreAuditPanel audit={match.audit} />
      {match.missing.length ? (
        <div className="border-t border-esports-border bg-esports-surface/60 px-4 py-3 text-sm">
          <p className="font-semibold text-esports-gold">Dữ liệu cần bổ sung</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-esports-muted">
            {match.missing.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <Link
        href={`/tran/${encodeURIComponent(match.matchId)}/tong-quan`}
        className="flex min-h-11 items-center justify-end gap-1.5 border-t border-esports-border px-4 py-2 text-sm font-medium text-esports-violet hover:bg-esports-surface"
      >
        Xem trận đấu
        <ArrowRight className="size-4" />
      </Link>
    </article>
  );
}
