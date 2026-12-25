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
  scoreOnly,
}: {
  blueSlots: readonly number[];
  scoreOnly: boolean;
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
            {scoreOnly
              ? "Thứ 5 · Cân bằng tổng điểm BXH"
              : "10 người đã chọn được xếp theo hạng từ cao xuống thấp và nhận suất từ 1 đến 10."}
          </DialogDescription>
        </DialogHeader>
        {scoreOnly ? (
          <ul className="list-disc space-y-2 pl-5 text-sm text-esports-muted">
            <li>
              Cả 10 người phải có điểm BXH chính thức sau phạt thiếu trận. Điểm
              0 và điểm âm đều được tính.
            </li>
            <li>
              Hệ thống xét 126 cách chia 5–5 và chọn cách có tổng điểm hai đội
              gần nhau nhất.
            </li>
            <li>
              Nếu bằng nhau, ưu tiên ít cặp đồng đội trùng với đội hình đã chốt
              thứ 3 cùng tuần. Nếu vẫn hòa hoặc thiếu đội hình thứ 3, chọn
              phương án đầu tiên theo thứ tự BXH.
            </li>
            <li>
              Admin chọn người và chốt kết quả tự động. Không thể đổi bên thủ
              công. Khi thay người, hệ thống chia lại cả hai đội.
            </li>
          </ul>
        ) : (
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
              Riêng thứ 5, hệ thống xét 126 cách chia để cân bằng tổng điểm BXH
              của 10 người có điểm chính thức. Không đổi bên thủ công.
            </li>
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
