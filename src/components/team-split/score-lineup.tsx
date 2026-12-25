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

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-esports-border">
        <div className="grid grid-cols-3 items-center bg-gradient-to-r from-esports-blue/10 via-esports-surface to-esports-red/10 py-3 text-center text-xs font-semibold tabular-nums">
          <div className="text-esports-blue">
            Đội Xanh
            <strong className="block text-xl sm:text-2xl">
              {formatPoints(balance.blueTotal)}
            </strong>
          </div>
          <div className="text-esports-muted">
            Chênh lệch
            <strong className="block text-lg text-esports-gold">
              {formatPoints(balance.gap)}
            </strong>
          </div>
          <div className="text-esports-red">
            Đội Đỏ
            <strong className="block text-xl sm:text-2xl">
              {formatPoints(balance.redTotal)}
            </strong>
          </div>
        </div>
        <Table className="table-fixed text-center">
          <caption className="sr-only">
            Đội Xanh bên trái, Đội Đỏ bên phải
          </caption>
          <TableBody>
            {blue.map((name, i) => (
              <TableRow key={i}>
                <TableCell className="break-words border-r border-esports-border font-semibold">
                  {name}
                </TableCell>
                <TableCell className="break-words font-semibold">
                  {red[i]}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <details open className="group">
        <summary className="flex cursor-pointer select-none items-center gap-2 text-sm font-semibold">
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
