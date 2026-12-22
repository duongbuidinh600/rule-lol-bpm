import type { FundEntry } from "@/lib/domain/types";
import { formatVietnamDateTime } from "@/lib/domain/time";
import { formatVnd } from "@/lib/domain/validators";

export interface FundEntryView {
  label: "Thu" | "Chi" | "Mốc";
  tone: "gain" | "loss" | "gold";
  amount: string;
  balance: string;
  time: string;
}

/** The entry is named after its change. No change, as in the opening entry, is a milestone. */
export function describeFundEntry(entry: FundEntry): FundEntryView {
  const shared = {
    balance: formatVnd(entry.balance),
    time: formatVietnamDateTime(entry.updatedAt),
  };
  const { delta } = entry;
  if (!delta) {
    return { ...shared, label: "Mốc", tone: "gold", amount: shared.balance };
  }
  return delta > 0
    ? { ...shared, label: "Thu", tone: "gain", amount: `+${formatVnd(delta)}` }
    : { ...shared, label: "Chi", tone: "loss", amount: `−${formatVnd(-delta)}` };
}
