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
          <BookOpen className="size-4 text-esports-accent" />
          {/* The full label does not fit beside the logo on a 320px screen. */}
          <span>
            Luật<span className="max-sm:sr-only"> tính điểm</span>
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
        {/* Each rule is a card with its step number standing out; the wording is unchanged. */}
        <ol className="space-y-2 text-sm leading-relaxed text-esports-muted [counter-reset:step] *:relative *:rounded-xl *:bg-esports-surface *:py-3 *:pl-12 *:pr-3 *:[counter-increment:step] *:before:absolute *:before:left-3.5 *:before:top-2 *:before:font-display *:before:text-3xl *:before:font-bold *:before:text-esports-accent *:before:content-[counter(step)]">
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
            Dùng BXH đầu buổi cho mọi trận. Nếu một người chưa có hạng, cả hai
            nhận 0 điểm đối đầu. Từ 25/12/2026,{" "}
            <strong className="text-esports-text">hai người cùng Top 4</strong>{" "}
            chỉ chịu phạt đối đầu, không nhận thưởng. Các cặp khác nhận điểm
            ngược dấu. Cách 0–2 hạng, điểm đối đầu tối đa ±0,40. Cách 3–4 hạng,
            người hạng cao được cộng tối đa 0,20. Từ 5 hạng, người hạng cao chỉ
            có thể hòa hoặc bị trừ tối đa 0,50 (5–7 hạng) hoặc 0,60 (từ 8 hạng).
          </li>
          <li>
            <strong className="text-esports-text">Chênh lệch thứ hạng.</strong>{" "}
            Từ 25/12/2026, người xếp cao hơn được cộng ít hơn và bị trừ nhiều hơn
            khi cách đối thủ 3–4 hạng (15%), 5–6 hạng (25%), 7–8 hạng (35%)
            hoặc từ 9 hạng (40%). Chênh 0–2 hạng thì mức này là 0%.
          </li>
          <li>
            <strong className="text-esports-text">Trách nhiệm Top 1–4.</strong>{" "}
            Hạng 1 giảm điểm cộng và tăng mức trừ 20%, hạng 2 là 15%, hạng 3
            là 10% và hạng 4 là 5%. Khi gặp nhau, mỗi người chịu mức của mình.
            Ví dụ, hạng 1 gặp hạng 4 thì mỗi bên lần lượt chịu 20% và 5%.
            Chỉ dùng mức cao hơn giữa trách nhiệm và chênh hạng. Bỏ qua nếu
            đồng hạng hoặc thiếu hạng của một bên.
          </li>
          <li>
            <strong className="text-esports-text">Cập nhật bảng chung.</strong>{" "}
            Chỉ cập nhật BXH một lần vào cuối buổi bằng cách cộng tổng điểm các
            trận vào điểm gốc đầu buổi. Buổi đầu bắt đầu từ 0,00. Ví dụ, đang có{" "}
            <strong className="text-esports-gain">+0,77</strong> và buổi đó bị
            trừ <strong className="text-esports-loss">1,50</strong> thì điểm gốc
            mới là <strong className="text-esports-loss">−0,73</strong>.
          </li>
          <li>
            <strong className="text-esports-text">Điểm BXH theo số trận.</strong>{" "}
            Từ buổi 22/12, mốc là số trận trung bình làm tròn của những người
            tham gia ít nhất 80% tổng số trận. Ai dưới mốc bị trừ 10 × (số trận
            thiếu / mốc)². Nếu không ai đạt 80% thì không phạt.
            Ví dụ, chơi 4 trên mốc 9 bị trừ 3,09 điểm. Mỗi buổi tính lại
            từ điểm gốc, không trừ dồn. Dùng hạng sau phạt để chấm buổi sau và chia đội thứ 3. Thứ 5 chia theo tổng điểm BXH sau phạt.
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
