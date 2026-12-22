"use client";

import * as React from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatVietnamDate } from "@/lib/domain/time";
import { LineupTable } from "./lineup-table";
import type { TodayLineup } from "./lineups-api";

interface StaleNoticeProps {
  reason: "new-day" | "new-lineup";
  seenDate: string;
  snapshot: TodayLineup;
  onContinue: () => void;
  onDiscard: () => void;
}

/** Stands in for the confirm button until the Admin has seen what changed. */
export function StaleNotice({
  reason,
  seenDate,
  snapshot,
  onContinue,
  onDiscard,
}: StaleNoticeProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const today = formatVietnamDate(snapshot.today);
  const { lineup } = snapshot;

  React.useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "nearest" });
  }, [reason, snapshot.today, lineup?.revision]);

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="space-y-3 rounded-lg border border-esports-gold/50 bg-esports-gold/10 p-4"
    >
      <p className="flex items-center gap-2 font-semibold text-esports-gold">
        <TriangleAlert className="size-4 shrink-0" />
        {reason === "new-day"
          ? "Đã sang ngày mới, đội hình chưa được chốt"
          : "Đội hình đã được chốt trong lúc bạn chọn"}
      </p>
      <p className="text-sm">
        {reason === "new-day"
          ? `Bản nháp này được chọn cho ngày ${formatVietnamDate(seenDate)}. Hôm nay là ${today}, hãy kiểm tra lại trước khi chốt.`
          : `Đây là đội hình đang được công bố cho ngày ${today}. Chốt tiếp sẽ thay thế đội hình này.`}
      </p>
      {lineup && <LineupTable lineup={lineup} />}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onContinue}>
          {reason === "new-day"
            ? `Chia đội cho ngày ${today}`
            : "Vẫn dùng đội hình của tôi"}
        </Button>
        <Button type="button" variant="secondary" onClick={onDiscard}>
          {lineup ? "Giữ đội hình đã chốt" : "Bỏ bản nháp"}
        </Button>
      </div>
    </div>
  );
}
