/* Numbers of the statistics, where a missing value stays missing. */
export const valid = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

export const fmt = (value: number | null | undefined, digits = 0): string =>
  valid(value)
    ? value.toLocaleString("vi-VN", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })
    : "—";

export const signed = (value: number | null | undefined): string =>
  valid(value)
    ? `${value > 0 ? "+" : ""}${fmt(value, 2)}`.replace(/^-/, "−")
    : "—";

export const fraction = (
  value: number | null | undefined,
  total: number | null | undefined,
  scale = 1,
): number | null =>
  valid(value) && valid(total) && total > 0 ? (value / total) * scale : null;

export const difference = (
  left: number | null | undefined,
  right: number | null | undefined,
): number | null => (valid(left) && valid(right) ? left - right : null);

export const sum = (values: Array<number | null | undefined>): number | null =>
  values.length && values.every(valid)
    ? values.reduce((a, b) => a + b, 0)
    : null;
