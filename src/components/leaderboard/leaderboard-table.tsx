import { PlayerName } from "@/components/match/player-name";
import { SignedPoints } from "@/components/match/score";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCount, formatPoints } from "@/lib/domain/format";
import type { LeaderboardRow } from "@/lib/domain/leaderboard";
import { RankCell } from "./rank-cell";

const WIDE_HEAD = "hidden text-right sm:table-cell";
const WIDE_CELL = "hidden text-right tabular-nums sm:table-cell";

function Row({ row, showMovement }: { row: LeaderboardRow; showMovement: boolean }) {
  return (
    <TableRow>
      <TableCell className="pl-3 pr-0 sm:pl-4">
        <RankCell rank={row.rank} movement={row.rankMovement} showMovement={showMovement} />
      </TableCell>
      <TableCell className="max-w-0 sm:max-w-none">
        <PlayerName name={row.name} tag={row.tag}>
          {row.pending && !row.memberId && (
            <span className="text-esports-gold">Chờ xác minh</span>
          )}
        </PlayerName>
        <span className="mt-0.5 block text-xs tabular-nums text-esports-muted sm:hidden">
          {formatCount(row.games)} trận · đầu buổi{" "}
          {formatPoints(row.openingScore, { signed: true })}
        </span>
      </TableCell>
      <TableCell className={WIDE_CELL}>{formatCount(row.games)}</TableCell>
      <TableCell className={`${WIDE_CELL} text-esports-muted`}>
        {formatPoints(row.openingScore, { signed: true })}
      </TableCell>
      <TableCell className={WIDE_CELL}>
        <SignedPoints value={row.sessionDelta} className="font-semibold" />
      </TableCell>
      <TableCell className="pr-3 text-right tabular-nums sm:pr-4">
        <span className="block text-base font-bold">{formatPoints(row.score)}</span>
        <SignedPoints value={row.sessionDelta} className="block text-xs sm:hidden" />
      </TableCell>
    </TableRow>
  );
}

export function LeaderboardTable({
  rows,
  label,
}: {
  rows: LeaderboardRow[];
  label: string;
}) {
  // In the first Session everyone is new, so movement says nothing.
  const showMovement = rows.some((row) => row.rankMovement !== null);

  return (
    <Table aria-label={label}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-12 pl-3 pr-0 sm:pl-4">Hạng</TableHead>
          <TableHead>Người chơi</TableHead>
          <TableHead className={WIDE_HEAD}>Trận</TableHead>
          <TableHead className={WIDE_HEAD}>Điểm trước buổi</TableHead>
          <TableHead className={WIDE_HEAD}>Cộng/trừ buổi</TableHead>
          <TableHead className="pr-3 text-right sm:pr-4">Điểm BXH</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <Row key={row.id} row={row} showMovement={showMovement} />
        ))}
      </TableBody>
    </Table>
  );
}
