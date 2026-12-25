"use client";

import * as React from "react";
import { BookOpen, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LEDGER_DOWNLOAD, RULES_DOWNLOAD } from "@/lib/downloads";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function RulesDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm" className="gap-1.5">
          <BookOpen className="size-4 text-esports-violet" />
          {/* The full label does not fit beside the logo on a 320px screen. */}
          <span>
            Luật<span className="max-[359px]:sr-only"> tính điểm</span>
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Luật tính điểm</DialogTitle>
          <DialogDescription>
            Quy tắc chấm điểm custom 5v5 Summoner&apos;s Rift của nhóm BPM LoL.
          </DialogDescription>
        </DialogHeader>
        <ol className="list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-esports-muted">
          <li>
            <strong className="text-esports-text">Chấm theo vị trí.</strong> Mỗi
            người nhận hạng chữ từ D đến S+ dựa trên màn trình diễn.
          </li>
          <li>
            <strong className="text-esports-text">Tính điểm trận.</strong> Từ
            25/12/2026, nếu đạt B, C hoặc D, hạng 1 đầu buổi bị trừ thêm 0,75
            điểm cơ sở, hạng 2 trừ thêm 0,50 và hạng 3 trừ thêm 0,25, kể cả
            khi thắng. Hạng 8–10 được thưởng thêm
            khi đạt A trở lên. Thắng cộng 0,25, thua trừ 0,25.
          </li>
          <li>
            <strong className="text-esports-text">
              Hệ số vị trí từ 17/12/2026.
            </strong>{" "}
            Sau khi tính thắng thua và đối đầu, điểm dương nhân 1,05 cho Top,
            Rừng, Mid và ADC, nhân 0,80 cho Support. Điểm âm và 0 giữ nguyên ở
            bước này.
          </li>
          <li>
            <strong className="text-esports-text">
              Đối đầu cùng vị trí.
            </strong>{" "}
            Cả buổi dùng chung điểm và thứ hạng trên BXH đầu buổi. Cách 0–2
            hạng, điểm đối đầu tối đa ±0,40. Cách 3–4 hạng, người hạng cao được
            cộng tối đa 0,20. Từ 5 hạng, người hạng cao không được cộng đối đầu
            và có thể bị trừ tối đa 0,50 (5–7 hạng) hoặc 0,60 (từ 8 hạng). Người
            còn lại nhận điểm ngược dấu. Nếu một người chưa có hạng, cả hai nhận
            0 điểm đối đầu.
          </li>
          <li>
            <strong className="text-esports-text">Top 1–3 gặp đối thủ ngoài Top 4.</strong>{" "}
            Từ 25/12/2026, khi đối thủ cùng vị trí xếp hạng 5 trở xuống trên BXH
            đầu buổi, điểm cộng giảm và mức trừ tăng 20% cho hạng 1, 15% cho
            hạng 2 và 10% cho hạng 3. Tính sau hệ số vị trí, trước khi giới hạn
            điểm trận ở ±2,50.
          </li>
          <li>
            <strong className="text-esports-text">Cập nhật bảng chung.</strong>{" "}
            Chỉ cập nhật BXH một lần vào cuối buổi bằng cách cộng tổng điểm các
            trận vào điểm đầu buổi. Buổi đầu bắt đầu từ 0,00. Ví dụ, đang có{" "}
            <strong className="text-esports-gain">+0,77</strong> và buổi đó bị
            trừ <strong className="text-esports-loss">1,50</strong> thì điểm BXH
            mới là <strong className="text-esports-loss">−0,73</strong>.
          </li>
        </ol>
        <div className="mt-2 flex flex-wrap gap-2.5 border-t border-esports-border pt-4">
          <Button asChild>
            <a href={RULES_DOWNLOAD.href} download={RULES_DOWNLOAD.fileName}>
              <Download className="size-4" />
              {RULES_DOWNLOAD.label}
            </a>
          </Button>
          <Button variant="secondary" asChild>
            <a href={LEDGER_DOWNLOAD.href} download={LEDGER_DOWNLOAD.fileName}>
              <Download className="size-4" />
              {LEDGER_DOWNLOAD.label}
            </a>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
