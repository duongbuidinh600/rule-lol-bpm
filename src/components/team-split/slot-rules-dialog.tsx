"use client";

import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { remainingSlots } from "@/lib/domain/team-split";

export function SlotRulesDialog({
  blueSlots,
}: {
  blueSlots: readonly number[];
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          <Info />
          Luật chia đội
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Luật chia đội</DialogTitle>
          <DialogDescription>
            10 người đã chọn được xếp theo hạng từ cao xuống thấp và nhận suất
            từ 1 đến 10.
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-2 pl-5 text-sm text-esports-muted">
          <li>
            <strong className="text-esports-blue">Đội Xanh</strong> lấy suất{" "}
            <span className="tabular-nums">{blueSlots.join(" · ")}</span>.
          </li>
          <li>
            <strong className="text-esports-red">Đội Đỏ</strong> lấy suất{" "}
            <span className="tabular-nums">
              {remainingSlots(blueSlots).join(" · ")}
            </span>
            .
          </li>
          <li>
            Nếu trùng hạng, hạng đã chốt đứng trước hạng dự kiến. Người cùng
            hạng đã chốt giữ thứ tự trên BXH. Người cùng hạng dự kiến xếp theo
            tên.
          </li>
          <li>Người chưa có hạng đứng cuối, theo thứ tự tên.</li>
          <li>
            Quản trị viên có thể đổi người giữa hai đội trước khi chốt. Đội hình
            đã đổi không ghi số suất.
          </li>
        </ul>
      </DialogContent>
    </Dialog>
  );
}
