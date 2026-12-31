import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatPoints } from "@/lib/domain/format";
import type { BalanceSnapshot } from "@/lib/domain/types";
import { FacingTeams } from "./facing-teams";

interface ScoreLineupProps {
  blue: string[];
  red: string[];
  balance: BalanceSnapshot;
}

/** Only the scores used in the split, even when the Leaderboard later changes. */
export function ScoreLineup({ blue, red, balance }: ScoreLineupProps) {
  const names = [...blue, ...red];
  const order = balance.players
    .map((player, i) => ({
      ...player,
      name: names[i],
      blue: i < 5,
    }))
    .sort((a, b) => a.slot - b.slot);
  const facing = (from: number, to: number) =>
    balance.players.slice(from, to).map((player, i) => ({
      name: names[from + i],
      rank: player.rank,
      score: formatPoints(player.score),
    }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl bg-[linear-gradient(105deg,color-mix(in_srgb,var(--color-esports-blue)_18%,var(--color-esports-bg))_50%,color-mix(in_srgb,var(--color-esports-red)_24%,var(--color-esports-bg))_50%)] px-2 py-4 text-center tabular-nums">
        <p className="font-display text-lg font-bold uppercase text-esports-blue">
          Đội Xanh
          <strong className="block text-4xl text-esports-text sm:text-6xl">
            {formatPoints(balance.blueTotal)}
          </strong>
        </p>
        <p className="rounded-xl bg-esports-bg px-3 py-2 text-xs uppercase text-esports-muted">
          Chênh lệch
          <strong className="block font-display text-2xl text-esports-accent">
            {formatPoints(balance.gap)}
          </strong>
        </p>
        <p className="font-display text-lg font-bold uppercase text-esports-red">
          Đội Đỏ
          <strong className="block text-4xl text-esports-text sm:text-6xl">
            {formatPoints(balance.redTotal)}
          </strong>
        </p>
      </div>
      <FacingTeams
        blue={facing(0, 5)}
        red={facing(5, 10)}
      />
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer select-none items-center gap-2 text-sm font-semibold">
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
          Bảng điểm 10 người
        </summary>
        <p className="my-2 text-xs leading-5 text-esports-muted">
          Chênh lệch nhỏ nhất trong 126 cách chia theo điểm BXH sau phạt thiếu
          trận.
          {balance.tiedSplits > 1 &&
            balance.repeatedPairs !== null &&
            ` Có ${balance.tiedSplits} cách cùng mức chênh. Phương án này giữ lại ít cặp đồng đội thứ 3 nhất (${balance.repeatedPairs} cặp).`}
        </p>
        <Table className="tabular-nums [&_td]:px-1.5 [&_td]:py-1.5 [&_th]:px-1.5 sm:[&_td]:px-3 sm:[&_th]:px-3">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Hạng</TableHead>
              <TableHead scope="col">Thành viên</TableHead>
              <TableHead scope="col" className="text-right">
                Điểm BXH
              </TableHead>
              <TableHead scope="col" className="text-right">
                Đội
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.map((player) => (
              <TableRow key={player.slot}>
                <TableCell className="text-esports-muted">
                  #{player.rank}
                </TableCell>
                <TableCell className="break-words font-medium">
                  {player.name}
                </TableCell>
                <TableCell className="text-right font-bold text-esports-gold">
                  {formatPoints(player.score)}
                </TableCell>
                <TableCell className="text-right">
                  <Badge variant={player.blue ? "blue" : "red"}>
                    {player.blue ? "Xanh" : "Đỏ"}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </div>
  );
}
