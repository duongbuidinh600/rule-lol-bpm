import { DEFAULT_BLUE_SLOTS, isValidBlueSlotPreset } from "./team-split";
import type { FundEntryKind, LineupMode, Roster, TeamFundState } from "./types";

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: "validation" | "conflict"; error: string };

export interface ValidatedMemberEdit {
  id: string;
  revision: number;
  tag: string;
  accounts: string[];
  hasEstimatedRank: boolean;
  estimatedRank: number | null;
}

export interface ValidatedDailyLineup {
  date: string;
  revision: number;
  blue: string[];
  red: string[];
  mode: LineupMode;
  blueSlots: number[] | null;
}

export interface ValidatedFundEntry {
  kind: FundEntryKind;
  amount: number;
  delta: number;
  balance: number;
  reason: string;
  revision: number;
}

const NON_PRINTABLE_REGEX = /[\p{C}\p{Zl}\p{Zp}]/u;
const VND_INPUT_REGEX = /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/;
const vndFormatter = new Intl.NumberFormat("vi-VN");

export function normalizeKey(value: string): string {
  return value.normalize("NFC").trim().toLowerCase();
}

/** A tag is stored without any leading `#`: the site writes that itself. */
export function cleanTag(tag: string): string {
  return tag.replace(/^[#\s]+/, "").trimEnd();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function isPrintable(value: string): boolean {
  return !NON_PRINTABLE_REGEX.test(value);
}

export function validateMemberEditInput(
  raw: unknown,
  roster: Roster,
): ValidationResult<ValidatedMemberEdit> {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      kind: "validation",
      error: "Dữ liệu chỉnh sửa chưa hợp lệ.",
    };
  }
  if (!isSafeInt(raw.revision) || raw.revision !== roster.revision) {
    return {
      ok: false,
      kind: "conflict",
      error: "Danh sách vừa thay đổi. Hãy mở lại hồ sơ trước khi lưu.",
    };
  }

  const member = roster.members.find((p) => p.id === raw.id);
  if (!member || member.archived) {
    return {
      ok: false,
      kind: "validation",
      error: "Hồ sơ này không thể chỉnh sửa.",
    };
  }

  const rawTag = raw.tag;
  const rawAccounts = raw.accounts;
  if (typeof rawTag !== "string" || !Array.isArray(rawAccounts)) {
    return {
      ok: false,
      kind: "validation",
      error: "Dữ liệu tag hoặc Riot ID chưa hợp lệ.",
    };
  }

  const hasEstimatedRank = Object.prototype.hasOwnProperty.call(
    raw,
    "estimatedRank",
  );
  const rawEstimatedRank = raw.estimatedRank;
  let estimatedRank: number | null = null;
  if (hasEstimatedRank && rawEstimatedRank !== null && rawEstimatedRank !== undefined) {
    if (
      !isSafeInt(rawEstimatedRank) ||
      rawEstimatedRank < 1 ||
      rawEstimatedRank > Number.MAX_SAFE_INTEGER
    ) {
      return {
        ok: false,
        kind: "validation",
        error: "Hạng dự kiến phải là số nguyên dương.",
      };
    }
    estimatedRank = rawEstimatedRank;
  }

  const tag = cleanTag(rawTag);
  if (tag.length > 32 || !isPrintable(tag)) {
    return {
      ok: false,
      kind: "validation",
      error: "Tag dùng tối đa 32 ký tự hiển thị.",
    };
  }

  if (
    rawAccounts.length > 30 ||
    rawAccounts.some((account) => typeof account !== "string")
  ) {
    return {
      ok: false,
      kind: "validation",
      error: "Mỗi hồ sơ dùng tối đa 30 Riot ID.",
    };
  }

  const accounts = (rawAccounts as string[]).map((a) =>
    a.trim().normalize("NFC"),
  );
  for (const account of accounts) {
    const hashIdx = account.indexOf("#");
    const gameName = hashIdx >= 0 ? account.slice(0, hashIdx) : "";
    const tagLine = hashIdx >= 0 ? account.slice(hashIdx + 1) : "";
    if (
      hashIdx < 0 ||
      !gameName.trim() ||
      !tagLine.trim() ||
      tagLine.includes("#") ||
      account.length > 80
    ) {
      return {
        ok: false,
        kind: "validation",
        error: "Nhập Riot ID theo dạng Tên#TAG.",
      };
    }
    if (!isPrintable(account)) {
      return {
        ok: false,
        kind: "validation",
        error: "Riot ID chứa ký tự không hợp lệ.",
      };
    }
  }

  const accountKeys = new Set(accounts.map(normalizeKey));
  if (accountKeys.size !== accounts.length) {
    return {
      ok: false,
      kind: "validation",
      error: "Danh sách đang có Riot ID bị lặp.",
    };
  }

  const tagKey = tag ? normalizeKey(tag) : "";
  for (const other of roster.members) {
    if (other.id === member.id || other.archived) continue;
    if (tagKey && other.tag && tagKey === normalizeKey(other.tag)) {
      return {
        ok: false,
        kind: "validation",
        error: `Tag này đã gắn với ${other.name}.`,
      };
    }
    for (const account of other.accounts) {
      if (accountKeys.has(normalizeKey(account))) {
        return {
          ok: false,
          kind: "validation",
          error: `${account} đang gắn với ${other.name}.`,
        };
      }
    }
  }

  return {
    ok: true,
    data: {
      id: member.id,
      revision: raw.revision,
      tag,
      accounts,
      hasEstimatedRank: hasEstimatedRank && rawEstimatedRank !== undefined,
      estimatedRank,
    },
  };
}

export function validateDailyLineupInput(
  raw: unknown,
  roster: Roster,
  todayDate: string,
): ValidationResult<ValidatedDailyLineup> {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      kind: "validation",
      error: "Dữ liệu gửi lên chưa hợp lệ.",
    };
  }

  const revision = raw.revision;
  if (raw.date !== todayDate || !isSafeInt(revision) || revision < 0) {
    return {
      ok: false,
      kind: "validation",
      error: "Ngày thi đấu đã đổi. Hãy tải lại trang để chốt đội hình hôm nay.",
    };
  }

  const rawMode = raw.mode === undefined ? "slots" : raw.mode;
  if (rawMode !== "slots" && rawMode !== "custom") {
    return {
      ok: false,
      kind: "validation",
      error: "Suất chia đội không hợp lệ.",
    };
  }

  let blueSlots: number[] | null = null;
  if (rawMode === "slots") {
    const candidate =
      raw.blueSlots === undefined ? [...DEFAULT_BLUE_SLOTS] : raw.blueSlots;
    if (
      !Array.isArray(candidate) ||
      !isValidBlueSlotPreset(candidate as number[])
    ) {
      return {
        ok: false,
        kind: "validation",
        error: "Suất chia đội không hợp lệ.",
      };
    }
    blueSlots = [...(candidate as number[])];
  } else if (raw.blueSlots !== undefined && raw.blueSlots !== null) {
    return {
      ok: false,
      kind: "validation",
      error: "Suất chia đội không hợp lệ.",
    };
  }

  const blue = raw.blue;
  const red = raw.red;
  if (
    !Array.isArray(blue) ||
    !Array.isArray(red) ||
    blue.length !== 5 ||
    red.length !== 5
  ) {
    return {
      ok: false,
      kind: "validation",
      error: "Mỗi đội cần đúng 5 người.",
    };
  }

  const activeIds = new Set(
    roster.members.filter((m) => !m.archived).map((m) => m.id),
  );
  const allIds = [...blue, ...red];
  if (
    !allIds.every(
      (id): id is string => typeof id === "string" && activeIds.has(id),
    ) ||
    new Set(allIds).size !== 10
  ) {
    return {
      ok: false,
      kind: "validation",
      error: "Cần 10 thành viên khác nhau trong danh sách hiện tại.",
    };
  }

  return {
    ok: true,
    data: {
      date: todayDate,
      revision,
      blue: blue as string[],
      red: red as string[],
      mode: rawMode,
      blueSlots,
    },
  };
}

export function validateFundEntryInput(
  raw: unknown,
  currentState: TeamFundState,
): ValidationResult<ValidatedFundEntry> {
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      kind: "validation",
      error: "Dữ liệu không hợp lệ.",
    };
  }

  const rawReason = raw.reason;
  const reason = typeof rawReason === "string" ? rawReason.trim() : "";
  if (typeof rawReason !== "string" || reason.length < 1 || reason.length > 200) {
    return {
      ok: false,
      kind: "validation",
      error: "Nhập lý do từ 1 đến 200 ký tự.",
    };
  }

  const kind = raw.kind;
  const amount = raw.amount;
  const revision = raw.revision;
  const minAmount = kind === "balance" ? 0 : 1;
  if (
    (kind !== "income" && kind !== "expense" && kind !== "balance") ||
    !isSafeInt(amount) ||
    amount < minAmount ||
    amount > Number.MAX_SAFE_INTEGER ||
    !isSafeInt(revision) ||
    revision < 0
  ) {
    return {
      ok: false,
      kind: "validation",
      error: "Khoản thu chi không hợp lệ.",
    };
  }

  if (revision !== currentState.revision) {
    return {
      ok: false,
      kind: "conflict",
      error: "Quỹ vừa thay đổi. Hãy kiểm tra số dư rồi nhập lại.",
    };
  }

  const before = currentState.balance ?? 0;
  const balance =
    kind === "balance"
      ? amount
      : before + (kind === "income" ? amount : -amount);
  const delta = balance - before;

  if (
    balance < 0 ||
    balance > Number.MAX_SAFE_INTEGER ||
    !Number.isSafeInteger(balance) ||
    currentState.balance === balance
  ) {
    return {
      ok: false,
      kind: "validation",
      error: "Kiểm tra lại số tiền và số dư quỹ.",
    };
  }

  return {
    ok: true,
    data: {
      kind,
      amount,
      delta,
      balance,
      reason,
      revision,
    },
  };
}

export function parseVndAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!VND_INPUT_REGEX.test(trimmed)) return null;
  const value = Number(trimmed.replaceAll(".", ""));
  return Number.isSafeInteger(value) ? value : null;
}

export function formatVnd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Chưa cập nhật";
  }
  return `${vndFormatter.format(value)} ₫`;
}
