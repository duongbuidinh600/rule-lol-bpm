import { Badge } from "@/components/ui/badge";
import type { FundEntry } from "@/lib/domain/types";
import { describeFundEntry, type FundEntryView } from "./fund-entry-view";

const AMOUNT_COLOR: Record<FundEntryView["tone"], string> = {
  gain: "text-esports-gain",
  loss: "text-esports-loss",
  gold: "text-esports-gold",
};

export function FundEntryList({ entries }: { entries: FundEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="text-sm text-esports-muted">Chưa có khoản thu chi nào.</p>
    );
  }

  return (
    <ul className="divide-y divide-esports-border">
      {entries.map((entry) => {
        const view = describeFundEntry(entry);
        return (
          <li
            key={entry.revision}
            className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-start gap-3 py-3"
          >
            <Badge variant={view.tone} className="justify-center">
              {view.label}
            </Badge>
            <div className="min-w-0">
              <p className="text-sm font-medium break-words">{entry.reason}</p>
              <p className="text-xs text-esports-muted tabular-nums">
                {view.time}
              </p>
            </div>
            <div className="text-right tabular-nums">
              <p className={`text-sm font-semibold ${AMOUNT_COLOR[view.tone]}`}>
                {view.amount}
              </p>
              <p className="text-xs text-esports-muted">Còn {view.balance}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
