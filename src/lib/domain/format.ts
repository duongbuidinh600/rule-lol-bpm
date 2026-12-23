/** Shown for a missing value. Missing data is never turned into 0. */
export const MISSING_VALUE = "—";

const pointsFormatter = new Intl.NumberFormat("vi-VN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const countFormatter = new Intl.NumberFormat("vi-VN");

export function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Scores and score changes, such as `12,30`, or `+0,77` and `−1,50` when signed. */
export function formatPoints(
  value: number | null | undefined,
  { signed = false }: { signed?: boolean } = {},
): string {
  if (!isNumber(value)) return MISSING_VALUE;
  const text = pointsFormatter.format(value).replace(/^-/, "−");
  return signed && value > 0 ? `+${text}` : text;
}

/** Whole amounts such as gold or damage, grouped as in `37.663`. */
export function formatCount(value: number | null | undefined): string {
  return isNumber(value) ? countFormatter.format(value) : MISSING_VALUE;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!isNumber(seconds)) return MISSING_VALUE;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Splits `GameName#TAG` so that the tag line can be shown in a quieter style. */
export function splitRiotId(name: string): { main: string; tag: string } {
  const hashIndex = name.indexOf("#");
  if (hashIndex < 0) return { main: name, tag: "" };
  return { main: name.slice(0, hashIndex), tag: name.slice(hashIndex) };
}

const vndFormatter = new Intl.NumberFormat("vi-VN");

export function formatVnd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Chưa cập nhật";
  }
  return `${vndFormatter.format(value)} ₫`;
}
