import { describe, expect, it } from "vitest";
import {
  formatCount,
  formatDuration,
  formatPoints,
  splitRiotId,
} from "@/lib/domain/format";

describe("display formatting", () => {
  it("writes points with two decimals, a comma, and a real minus sign", () => {
    expect(formatPoints(0.77, { signed: true })).toBe("+0,77");
    expect(formatPoints(-1.5, { signed: true })).toBe("−1,50");
    expect(formatPoints(0, { signed: true })).toBe("0,00");
    expect(formatPoints(12.3)).toBe("12,30");
  });

  it("groups counts by thousands", () => {
    expect(formatCount(37663)).toBe("37.663");
  });

  it("writes a duration as minutes and two-digit seconds", () => {
    expect(formatDuration(1512)).toBe("25:12");
    expect(formatDuration(1505)).toBe("25:05");
  });

  it("shows missing values as a dash, never as zero", () => {
    expect(formatPoints(null)).toBe("—");
    expect(formatCount(undefined)).toBe("—");
    expect(formatDuration(null)).toBe("—");
  });

  it("splits a Riot ID into game name and tag line", () => {
    expect(splitRiotId("Tiên kiếm Yone#VN22")).toEqual({
      main: "Tiên kiếm Yone",
      tag: "#VN22",
    });
    expect(splitRiotId("HuyNQ")).toEqual({ main: "HuyNQ", tag: "" });
  });
});
