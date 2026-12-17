export const VIETNAM_TIME_ZONE = "Asia/Ho_Chi_Minh";

const vietnamDatePartsFormatter = new Intl.DateTimeFormat("en", {
  timeZone: VIETNAM_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const vietnamDateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: VIETNAM_TIME_ZONE,
  dateStyle: "short",
  timeStyle: "short",
});

export function todayInVietnam(now: Date = new Date()): string {
  const parts = Object.fromEntries(
    vietnamDatePartsFormatter.formatToParts(now).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() + 1 === month &&
    parsed.getUTCDate() === day
  );
}

export function formatVietnamDate(isoDate?: string | null): string {
  if (!isoDate) return "Chưa rõ ngày";
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return isoDate.split("-").reverse().join("/");
  }
  return isoDate;
}

export function formatVietnamDateTime(timestamp: string | Date): string {
  const date = typeof timestamp === "string" ? new Date(timestamp) : timestamp;
  if (Number.isNaN(date.getTime())) return "—";
  return vietnamDateTimeFormatter.format(date);
}
