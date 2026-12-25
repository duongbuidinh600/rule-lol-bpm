"use client";

import { ChevronDown, Swords } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { isThursday } from "@/lib/domain/score-split";
import { ScoreLineup } from "./score-lineup";
import { DEFAULT_BLUE_SLOTS } from "@/lib/domain/team-split";
import type { RankedMember } from "@/lib/domain/types";
import { CopyLineupButton } from "./copy-lineup-button";
import { publishedOrder, type OrderedPlayer } from "./lineup-draft";
import { LineupTable } from "./lineup-table";
import type { TodayLineup } from "./lineups-api";
import { rankLabel } from "./rank-label";
import { SlotRulesDialog } from "./slot-rules-dialog";

interface PublishedLineupProps {
  snapshot: TodayLineup | null;
  failed: boolean;
  ranked: RankedMember[];
  canEdit: boolean;
  onEdit: () => void;
  onRetry: () => void;
}

function OrderTable({
  order,
  ranked,
}: {
  order: OrderedPlayer[];
  ranked: RankedMember[];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Suất</TableHead>
          <TableHead scope="col">Thành viên</TableHead>
          <TableHead scope="col">Hạng hiện tại</TableHead>
          <TableHead scope="col">Đội</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {order.map((player) => (
          <TableRow key={player.id}>
            <TableCell className="tabular-nums">{player.slot}</TableCell>
            <TableCell className="font-medium">{player.name}</TableCell>
            <TableCell className="tabular-nums text-esports-muted">
              {rankLabel(ranked.find((member) => member.id === player.id))}
            </TableCell>
            <TableCell
              className={
                player.team === "blue"
                  ? "text-esports-blue"
                  : "text-esports-red"
              }
            >
              {player.team === "blue" ? "Xanh" : "Đỏ"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function LineupBody({
  snapshot,
  failed,
  ranked,
  onRetry,
}: Pick<PublishedLineupProps, "snapshot" | "failed" | "ranked" | "onRetry">) {
  if (!snapshot) {
    return failed ? (
      <div role="alert" className="space-y-3">
        <p className="text-sm text-esports-muted">
          Chưa tải được đội hình hôm nay.
        </p>
        <Button type="button" variant="secondary" onClick={onRetry}>
          Thử lại
        </Button>
      </div>
    ) : (
      <p role="status" className="text-sm text-esports-muted">
        Đang tải đội hình…
      </p>
    );
  }

  const { lineup } = snapshot;
  if (!lineup) {
    return (
      <p className="text-sm text-esports-muted">Chưa có đội hình hôm nay.</p>
    );
  }

  if (lineup.balance) {
    return (
      <div className="space-y-4">
        <ScoreLineup
          blue={lineup.blue}
          red={lineup.red}
          balance={lineup.balance}
        />
        <CopyLineupButton key={lineup.revision} lineup={lineup} />
      </div>
    );
  }
  const order = publishedOrder(lineup);
  return (
    <div className="space-y-4">
      {!order && (
        <p className="rounded-lg border border-esports-violet/40 bg-esports-violet/10 px-3 py-2 text-sm">
          {isThursday(snapshot.today)
            ? "Chưa đối chiếu được bảng điểm đầu buổi. Đội hình đã chốt vẫn giữ nguyên."
            : "Đội hình này đã được quản trị viên đổi người giữa hai đội, nên không ghi số suất."}
        </p>
      )}
      <LineupTable lineup={lineup} />
      <CopyLineupButton key={lineup.revision} lineup={lineup} />
      {order && (
        <Collapsible className="border-t border-esports-border pt-3">
          <CollapsibleTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="group -ml-3 max-w-full"
            >
              <ChevronDown className="transition-transform group-data-[state=open]:rotate-180" />
              Xem thứ tự 10 người đã chọn
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-2">
            <OrderTable order={order} ranked={ranked} />
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}

export function PublishedLineup({
  canEdit,
  onEdit,
  ...body
}: PublishedLineupProps) {
  const lineup = body.snapshot?.lineup;
  const scoreOnly = body.snapshot && isThursday(body.snapshot.today);
  const blueSlots =
    lineup?.mode === "slots" && lineup.blueSlots
      ? lineup.blueSlots
      : DEFAULT_BLUE_SLOTS;

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Swords className="size-5 text-esports-blue" />
          <CardTitle>Đội hình thi đấu</CardTitle>
          {lineup && <Badge variant="gain">Đã chốt</Badge>}
          {lineup?.balance ? (
            <Badge variant="gold">Theo điểm BXH</Badge>
          ) : (
            !scoreOnly && lineup?.mode === "custom" && <Badge>Tùy chỉnh</Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SlotRulesDialog blueSlots={blueSlots} scoreOnly={!!scoreOnly} />
          {canEdit && (
            <Button
              type="button"
              size="sm"
              onClick={onEdit}
              disabled={!body.snapshot}
            >
              {lineup
                ? scoreOnly
                  ? "Chọn lại người"
                  : "Chỉnh đội hình"
                : "Chia đội hôm nay"}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <LineupBody {...body} />
      </CardContent>
    </Card>
  );
}
