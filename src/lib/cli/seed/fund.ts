import type { SeedFundEntryRecord } from "@/lib/adapters/supabase-mappers";
import { INPUT_LIMITS } from "@/lib/domain/validators";
import type { FundEntryKind } from "@/lib/domain/types";

const OPENING_REASON = "Số dư đầu kỳ";

interface LegacyFundEntryPayload {
  revision?: number;
  kind?: FundEntryKind;
  amount?: number;
  delta?: number | null;
  balance?: number;
  reason?: string;
  updatedAt?: string;
}

interface LegacyFundFile {
  balance?: number | null;
  revision?: number;
  updatedAt?: string | null;
  entries?: LegacyFundEntryPayload[];
}

const isSafeInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value);

/** The entries of the file, or one opening entry for a balance without history. */
function sourceEntries(
  raw: LegacyFundFile,
  fallbackTimestamp: string,
): LegacyFundEntryPayload[] {
  if (Array.isArray(raw.entries) && raw.entries.length > 0) return raw.entries;
  const { balance, revision } = raw;
  if (!isSafeInteger(balance) || balance < 0) return [];
  return [
    {
      revision: typeof revision === "number" && revision >= 1 ? revision : 1,
      kind: "balance",
      amount: balance,
      delta: null,
      balance,
      reason: OPENING_REASON,
      updatedAt: fallbackTimestamp,
    },
  ];
}

/** Takes the stored kind, or derives it from the change of the balance. */
function movementOf(
  entry: LegacyFundEntryPayload,
  balanceAfter: number,
): { kind: FundEntryKind; amount: number; delta: number } {
  const { kind, amount, delta } = entry;
  const isKnownKind =
    kind === "income" || kind === "expense" || kind === "balance";
  if (isKnownKind && isSafeInteger(amount) && amount >= 0) {
    return { kind, amount, delta: isSafeInteger(delta) ? delta : 0 };
  }
  if (!delta) return { kind: "balance", amount: balanceAfter, delta: 0 };
  return delta > 0
    ? { kind: "income", amount: delta, delta }
    : { kind: "expense", amount: Math.abs(delta), delta };
}

function toFundRecord(
  entry: LegacyFundEntryPayload,
  idx: number,
  fallbackTimestamp: string,
): SeedFundEntryRecord {
  const balanceAfter = entry.balance;
  if (!isSafeInteger(balanceAfter) || balanceAfter < 0) {
    throw new Error(`Invalid fund balance at entry index ${idx}.`);
  }
  const revision =
    isSafeInteger(entry.revision) && entry.revision >= 1
      ? entry.revision
      : idx + 1;
  const reason = (entry.reason ?? OPENING_REASON)
    .trim()
    .slice(0, INPUT_LIMITS.fundReasonLength);
  if (!reason) {
    throw new Error(`Missing fund entry reason at revision ${revision}.`);
  }
  return {
    revision,
    ...movementOf(entry, balanceAfter),
    balanceAfter,
    reason,
    createdAt: entry.updatedAt || fallbackTimestamp,
  };
}

export function parseLegacyFundEntries(
  raw: LegacyFundFile,
): SeedFundEntryRecord[] {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid legacy Team Fund JSON structure.");
  }
  const fallbackTimestamp = raw.updatedAt || new Date().toISOString();
  return sourceEntries(raw, fallbackTimestamp)
    .map((entry, idx) => toFundRecord(entry, idx, fallbackTimestamp))
    .sort((a, b) => a.revision - b.revision);
}
