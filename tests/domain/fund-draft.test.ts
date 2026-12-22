import { describe, expect, it } from "vitest";
import { parseFundDraft } from "@/components/team-fund/fund-draft";

const draft = { kind: "income" as const, amount: "500.000", reason: "Đóng quỹ" };

describe("parseFundDraft", () => {
  it("turns dot-separated VND and a trimmed reason into the values to save", () => {
    expect(
      parseFundDraft({ ...draft, amount: " 1.250.000 ", reason: "  Đóng quỹ " }),
    ).toEqual({
      ok: true,
      entry: { kind: "income", amount: 1_250_000, reason: "Đóng quỹ" },
    });
  });

  it("lets only the balance be set to 0", () => {
    expect(parseFundDraft({ ...draft, kind: "balance", amount: "0" })).toEqual({
      ok: true,
      entry: { kind: "balance", amount: 0, reason: "Đóng quỹ" },
    });
  });

  it.each([
    ["a zero income", { amount: "0" }],
    ["a zero expense", { kind: "expense" as const, amount: "0" }],
    ["an empty amount", { amount: "" }],
    ["a comma as the separator", { amount: "500,000" }],
    ["a misplaced dot", { amount: "50.00" }],
    ["a negative amount", { amount: "-500" }],
    ["an amount past the largest safe integer", { amount: "9007199254740992" }],
  ])("explains how to write the amount for %s", (_case, change) => {
    expect(parseFundDraft({ ...draft, ...change })).toEqual({
      ok: false,
      error: "Nhập số tiền hợp lệ, ví dụ 500.000.",
    });
  });

  it("asks for a reason when it is blank", () => {
    expect(parseFundDraft({ ...draft, reason: "  " })).toEqual({
      ok: false,
      error: "Hãy nhập lý do.",
    });
  });
});
