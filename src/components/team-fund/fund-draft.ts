import type { FundEntryKind } from "@/lib/domain/types";
import { parseVndAmount } from "@/lib/domain/validators";

/** What the Admin has typed, exactly as typed. */
export interface FundDraft {
  kind: FundEntryKind;
  amount: string;
  reason: string;
}

export const EMPTY_FUND_DRAFT: FundDraft = {
  kind: "income",
  amount: "",
  reason: "",
};

export type ParsedFundDraft =
  | {
      ok: true;
      entry: { kind: FundEntryKind; amount: number; reason: string };
    }
  | { ok: false; error: string };

export function parseFundDraft(draft: FundDraft): ParsedFundDraft {
  const amount = parseVndAmount(draft.amount);
  if (amount === null || (amount === 0 && draft.kind !== "balance")) {
    return { ok: false, error: "Nhập số tiền hợp lệ, ví dụ 500.000." };
  }
  const reason = draft.reason.trim();
  if (!reason) return { ok: false, error: "Hãy nhập lý do." };
  return { ok: true, entry: { kind: draft.kind, amount, reason } };
}
