import { describe, expect, it } from "vitest";
import {
  formatVietnamDate,
  formatVietnamDateTime,
  isValidIsoDate,
  todayInVietnam,
} from "@/lib/domain/time";

describe("Vietnam timezone date helpers (Asia/Ho_Chi_Minh)", () => {
  it("computes todayInVietnam accurately across midnight UTC+7 (16:55–17:05 UTC)", () => {
    expect(todayInVietnam(new Date("2026-12-17T16:55:00.000Z"))).toBe("2026-12-17");
    expect(todayInVietnam(new Date("2026-12-17T16:59:59.999Z"))).toBe("2026-12-17");
    expect(todayInVietnam(new Date("2026-12-17T17:00:00.000Z"))).toBe("2026-12-18");
    expect(todayInVietnam(new Date("2026-12-17T17:05:00.000Z"))).toBe("2026-12-18");
    // Year boundary in Vietnam time
    expect(todayInVietnam(new Date("2026-12-31T17:00:00.000Z"))).toBe("2027-01-01");
  });

  it("validates strict ISO calendar dates without rollover", () => {
    expect(isValidIsoDate("2026-12-17")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("2026-1-5")).toBe(false);
    expect(isValidIsoDate("17/12/2026")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);
  });

  it("formats ISO dates to DD/MM/YYYY and timestamps in Asia/Ho_Chi_Minh", () => {
    expect(formatVietnamDate("2026-12-17")).toBe("17/12/2026");
    expect(formatVietnamDate("invalid")).toBe("invalid");
    expect(formatVietnamDate("")).toBe("Chưa rõ ngày");

    const formatted = formatVietnamDateTime("2026-12-17T17:05:00.000Z");
    expect(formatted).toContain("00:05");
    expect(formatted).toContain("18");
    expect(formatted).toContain("12");
  });
});
