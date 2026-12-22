import { describe, expect, it } from "vitest";
import { describeFundEntry } from "@/components/team-fund/fund-entry-view";
import type { FundEntry } from "@/lib/domain/types";

const entry: FundEntry = {
  revision: 2,
  delta: 500_000,
  balance: 1_500_000,
  reason: "Đóng quỹ",
  updatedAt: "2026-12-21T18:30:00.000Z",
};

describe("describeFundEntry", () => {
  it("shows money in as Thu with a plus sign and the running balance", () => {
    expect(describeFundEntry(entry)).toEqual({
      label: "Thu",
      tone: "gain",
      amount: "+500.000 ₫",
      balance: "1.500.000 ₫",
      // 18:30 UTC is already the next day in Vietnam.
      time: expect.stringMatching(/01:30.*22\/12\/26|22\/12\/26.*01:30/),
    });
  });

  it("shows money out as Chi with a minus sign", () => {
    expect(
      describeFundEntry({ ...entry, delta: -200_000, balance: 1_300_000 }),
    ).toMatchObject({
      label: "Chi",
      tone: "loss",
      amount: "−200.000 ₫",
      balance: "1.300.000 ₫",
    });
  });

  it.each([
    ["the legacy opening entry without a change", null],
    ["a change of zero", 0],
  ])("shows %s as the Mốc milestone with its balance", (_case, delta) => {
    expect(describeFundEntry({ ...entry, delta })).toMatchObject({
      label: "Mốc",
      tone: "gold",
      amount: "1.500.000 ₫",
      balance: "1.500.000 ₫",
    });
  });
});
