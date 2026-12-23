/*
 * The format and limit rules of everything an Admin can write. Both Stores call these;
 * the database functions only keep what the database alone can decide.
 */
import { DEFAULT_BLUE_SLOTS, isValidBlueSlotPreset } from "./team-split";
import type { FundEntryKind, LineupMode, Member, Roster, TeamFundState } from "./types";

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: "validation" | "conflict"; error: string };

export interface MemberEditFields {
  tag: string;
  accounts: string[];
  hasEstimatedRank: boolean;
  estimatedRank: number | null;
}

export interface ValidatedMemberEdit extends MemberEditFields {
  id: string;
  revision: number;
}

export interface LineupFields {
  date: string;
  revision: number;
  blue: unknown[];
  red: unknown[];
  mode: LineupMode;
  blueSlots: number[] | null;
}

export interface ValidatedDailyLineup extends LineupFields {
  blue: string[];
  red: string[];
}

export interface FundFields {
  kind: FundEntryKind;
  amount: number;
  reason: string;
  revision: number;
}

export interface ValidatedFundEntry extends FundFields {
  delta: number;
  balance: number;
}

export const INPUT_LIMITS = {
  tagLength: 32,
  accountsPerMember: 30,
  accountLength: 80,
  fundReasonLength: 200,
  teamSize: 5,
} as const;

const NON_PRINTABLE_REGEX = /[\p{C}\p{Zl}\p{Zp}]/u;
const VND_INPUT_REGEX = /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/;

const NOT_EDITABLE = "Hồ sơ này không thể chỉnh sửa.";
const BAD_SLOTS = "Suất chia đội không hợp lệ.";
const BAD_FUND_ENTRY = "Khoản thu chi không hợp lệ.";

export function normalizeKey(value: string): string {
  return value.normalize("NFC").trim().toLowerCase();
}

/** A tag is stored without any leading `#`: the site writes that itself. */
export function cleanTag(tag: string): string {
  return tag.replace(/^[#\s]+/, "").trimEnd();
}

const valid = <T>(data: T): ValidationResult<T> => ({ ok: true, data });

const invalid = (error: string): ValidationResult<never> => ({
  ok: false,
  kind: "validation",
  error,
});

const conflict = (error: string): ValidationResult<never> => ({
  ok: false,
  kind: "conflict",
  error,
});

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function isPrintable(value: string): boolean {
  return !NON_PRINTABLE_REGEX.test(value);
}

/** Why a Riot ID is not written as Name#TAG, or null when it is. */
function accountError(account: string): string | null {
  const [gameName, tagLine, ...more] = account.split("#");
  if (
    more.length > 0 ||
    !gameName.trim() ||
    !tagLine?.trim() ||
    account.length > INPUT_LIMITS.accountLength
  ) {
    return "Nhập Riot ID theo dạng Tên#TAG.";
  }
  return isPrintable(account) ? null : "Riot ID chứa ký tự không hợp lệ.";
}

function parseAccounts(raw: unknown[]): ValidationResult<string[]> {
  if (
    raw.length > INPUT_LIMITS.accountsPerMember ||
    !raw.every((account): account is string => typeof account === "string")
  ) {
    return invalid(`Mỗi hồ sơ dùng tối đa ${INPUT_LIMITS.accountsPerMember} Riot ID.`);
  }
  const accounts = raw.map((account) => account.trim().normalize("NFC"));
  const error = accounts.map(accountError).find(Boolean);
  if (error) return invalid(error);
  if (new Set(accounts.map(normalizeKey)).size !== accounts.length) {
    return invalid("Danh sách đang có Riot ID bị lặp.");
  }
  return valid(accounts);
}

/** The tag, Riot IDs, and Estimated Rank of a Member edit. */
export function parseMemberEditFields(
  raw: object,
): ValidationResult<MemberEditFields> {
  const input = raw as Record<string, unknown>;
  if (typeof input.tag !== "string" || !Array.isArray(input.accounts)) {
    return invalid("Dữ liệu tag hoặc Riot ID chưa hợp lệ.");
  }
  const hasEstimatedRank = input.estimatedRank !== undefined;
  const estimatedRank = hasEstimatedRank ? input.estimatedRank : null;
  if (estimatedRank !== null && !(isSafeInt(estimatedRank) && estimatedRank >= 1)) {
    return invalid("Hạng dự kiến phải là số nguyên dương.");
  }
  const tag = cleanTag(input.tag).normalize("NFC");
  if (tag.length > INPUT_LIMITS.tagLength || !isPrintable(tag)) {
    return invalid(`Tag dùng tối đa ${INPUT_LIMITS.tagLength} ký tự hiển thị.`);
  }
  const accounts = parseAccounts(input.accounts);
  if (!accounts.ok) return accounts;
  return valid({ tag, accounts: accounts.data, hasEstimatedRank, estimatedRank });
}

/** Why another active Member's tag or Riot ID rules these fields out, or null. */
function takenBy(
  { tag, accounts }: MemberEditFields,
  others: Member[],
): string | null {
  const tagKey = tag ? normalizeKey(tag) : "";
  const accountKeys = new Set(accounts.map(normalizeKey));
  for (const other of others) {
    if (tagKey && other.tag && tagKey === normalizeKey(other.tag)) {
      return `Tag này đã gắn với ${other.name}.`;
    }
    const taken = other.accounts.find((a) => accountKeys.has(normalizeKey(a)));
    if (taken) return `${taken} đang gắn với ${other.name}.`;
  }
  return null;
}

export function validateMemberEditInput(
  raw: unknown,
  roster: Roster,
): ValidationResult<ValidatedMemberEdit> {
  if (!isPlainObject(raw)) return invalid("Dữ liệu chỉnh sửa chưa hợp lệ.");
  if (!isSafeInt(raw.revision) || raw.revision !== roster.revision) {
    return conflict("Danh sách vừa thay đổi. Hãy mở lại hồ sơ trước khi lưu.");
  }
  const member = roster.members.find((p) => p.id === raw.id);
  if (!member || member.archived) return invalid(NOT_EDITABLE);

  const fields = parseMemberEditFields(raw);
  if (!fields.ok) return fields;
  const others = roster.members.filter((m) => m.id !== member.id && !m.archived);
  const error = takenBy(fields.data, others);
  if (error) return invalid(error);
  return valid({ id: member.id, revision: raw.revision, ...fields.data });
}

/** The Slots of the chosen mode: a preset for "slots", none for a "custom" split. */
function parseBlueSlots(mode: LineupMode, raw: unknown): ValidationResult<number[] | null> {
  if (mode === "custom") {
    return raw === undefined || raw === null ? valid(null) : invalid(BAD_SLOTS);
  }
  const slots = raw === undefined ? [...DEFAULT_BLUE_SLOTS] : raw;
  return Array.isArray(slots) && isValidBlueSlotPreset(slots as number[])
    ? valid([...(slots as number[])])
    : invalid(BAD_SLOTS);
}

const isTeam = (team: unknown): team is unknown[] =>
  Array.isArray(team) && team.length === INPUT_LIMITS.teamSize;

/** Everything about a Daily Lineup that needs no list of Members. */
export function parseLineupFields(
  raw: object,
  todayDate: string,
): ValidationResult<LineupFields> {
  const input = raw as Record<string, unknown>;
  const { revision, blue, red } = input;
  if (input.date !== todayDate || !isSafeInt(revision) || revision < 0) {
    return invalid("Ngày thi đấu đã đổi. Hãy tải lại trang để chốt đội hình hôm nay.");
  }
  const mode = input.mode === undefined ? "slots" : input.mode;
  if (mode !== "slots" && mode !== "custom") return invalid(BAD_SLOTS);
  const blueSlots = parseBlueSlots(mode, input.blueSlots);
  if (!blueSlots.ok) return blueSlots;
  if (!isTeam(blue) || !isTeam(red)) {
    return invalid(`Mỗi đội cần đúng ${INPUT_LIMITS.teamSize} người.`);
  }
  return valid({ date: todayDate, revision, blue, red, mode, blueSlots: blueSlots.data });
}

export function validateDailyLineupInput(
  raw: unknown,
  roster: Roster,
  todayDate: string,
): ValidationResult<ValidatedDailyLineup> {
  if (!isPlainObject(raw)) return invalid("Dữ liệu gửi lên chưa hợp lệ.");
  const fields = parseLineupFields(raw, todayDate);
  if (!fields.ok) return fields;

  const activeIds = new Set(
    roster.members.filter((m) => !m.archived).map((m) => m.id),
  );
  const { blue, red } = fields.data;
  const allIds = [...blue, ...red];
  if (
    !allIds.every((id): id is string => typeof id === "string" && activeIds.has(id)) ||
    new Set(allIds).size !== INPUT_LIMITS.teamSize * 2
  ) {
    return invalid("Cần 10 thành viên khác nhau trong danh sách hiện tại.");
  }
  return valid({ ...fields.data, blue: blue as string[], red: red as string[] });
}

const isFundKind = (kind: unknown): kind is FundEntryKind =>
  kind === "income" || kind === "expense" || kind === "balance";

/** A Team Fund entry without the balance it would lead to. */
export function parseFundFields(raw: object): ValidationResult<FundFields> {
  const input = raw as Record<string, unknown>;
  const { kind, amount, revision } = input;
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (!reason || reason.length > INPUT_LIMITS.fundReasonLength) {
    return invalid(`Nhập lý do từ 1 đến ${INPUT_LIMITS.fundReasonLength} ký tự.`);
  }
  // A balance may be set to zero; money moved may not be nothing.
  const minAmount = kind === "balance" ? 0 : 1;
  if (
    !isFundKind(kind) ||
    !isSafeInt(amount) ||
    amount < minAmount ||
    !isSafeInt(revision) ||
    revision < 0
  ) {
    return invalid(BAD_FUND_ENTRY);
  }
  return valid({ kind, amount, reason, revision });
}

function balanceAfter(
  { kind, amount }: FundFields,
  before: number,
): number {
  if (kind === "balance") return amount;
  return before + (kind === "income" ? amount : -amount);
}

export function validateFundEntryInput(
  raw: unknown,
  currentState: TeamFundState,
): ValidationResult<ValidatedFundEntry> {
  if (!isPlainObject(raw)) return invalid("Dữ liệu không hợp lệ.");
  const fields = parseFundFields(raw);
  if (!fields.ok) return fields;
  if (fields.data.revision !== currentState.revision) {
    return conflict("Quỹ vừa thay đổi. Hãy kiểm tra số dư rồi nhập lại.");
  }
  const before = currentState.balance ?? 0;
  const balance = balanceAfter(fields.data, before);
  if (balance < 0 || !Number.isSafeInteger(balance) || currentState.balance === balance) {
    return invalid("Kiểm tra lại số tiền và số dư quỹ.");
  }
  return valid({ ...fields.data, delta: balance - before, balance });
}

export function parseVndAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!VND_INPUT_REGEX.test(trimmed)) return null;
  const value = Number(trimmed.replaceAll(".", ""));
  return Number.isSafeInteger(value) ? value : null;
}
