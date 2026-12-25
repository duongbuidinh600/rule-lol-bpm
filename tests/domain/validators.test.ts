import { describe, expect, it } from "vitest";
import { formatVnd } from "@/lib/domain/format";
import type { Roster, TeamFundState } from "@/lib/domain/types";
import {
  parseVndAmount,
  validateDailyLineupInput,
  validateFundEntryInput,
  validateMemberEditInput,
} from "@/lib/domain/validators";

function makeRoster(): Roster {
  return {
    revision: 5,
    unassigned: ["Free#VN2"],
    members: [
      ...Array.from({ length: 10 }, (_, i) => ({
        id: `m-${i + 1}`,
        name: `Member ${i + 1}`,
        sourceName: `Member ${i + 1}`,
        tag: i === 0 ? "tag1" : "",
        accounts: i === 0 ? ["Alpha#VN2"] : [`P${i + 1}#VN2`],
        roles: [],
        archived: false,
        estimatedRank: i === 1 ? 7 : null,
      })),
      {
        id: "m-archived",
        name: "Old Profile",
        sourceName: "Old Profile",
        tag: "oldtag",
        accounts: ["Archived#VN2"],
        roles: [],
        archived: true,
      },
    ],
  };
}

describe("Mutation validators (Member edit, Daily Lineup, Team Fund, VND)", () => {
  it("validates Member profile edits with exact Vietnamese errors and NFC uniqueness", () => {
    const roster = makeRoster();

    // Valid edit stripping leading # from tag and normalizing Riot IDs
    const ok = validateMemberEditInput(
      {
        id: "m-2",
        revision: 5,
        tag: " #newTag ",
        accounts: ["Beta#VN2", "Free#VN2"],
        estimatedRank: 4,
      },
      roster,
    );
    expect(ok).toEqual({
      ok: true,
      data: {
        id: "m-2",
        revision: 5,
        tag: "newTag",
        accounts: ["Beta#VN2", "Free#VN2"],
        hasEstimatedRank: true,
        estimatedRank: 4,
      },
    });

    // Omitting estimatedRank preserves existing (hasEstimatedRank: false)
    const omitEst = validateMemberEditInput(
      { id: "m-2", revision: 5, tag: "", accounts: ["P2#VN2"] },
      roster,
    );
    expect(omitEst.ok && omitEst.data.hasEstimatedRank).toBe(false);

    // Revision conflict
    expect(
      validateMemberEditInput(
        { id: "m-2", revision: 4, tag: "", accounts: [] },
        roster,
      ),
    ).toEqual({
      ok: false,
      kind: "conflict",
      error: "Danh sách vừa thay đổi. Hãy mở lại hồ sơ trước khi lưu.",
    });

    // Archived member non-editable
    expect(
      validateMemberEditInput(
        { id: "m-archived", revision: 5, tag: "", accounts: [] },
        roster,
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Hồ sơ này không thể chỉnh sửa.",
    });

    // Bad estimatedRank
    expect(
      validateMemberEditInput(
        { id: "m-2", revision: 5, tag: "", accounts: [], estimatedRank: 0 },
        roster,
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Hạng dự kiến phải là số nguyên dương.",
    });

    // Tag too long or non-printable
    expect(
      validateMemberEditInput(
        { id: "m-2", revision: 5, tag: "a".repeat(33), accounts: [] },
        roster,
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Tag dùng tối đa 32 ký tự hiển thị.",
    });

    // Bad Riot ID format
    expect(
      validateMemberEditInput(
        { id: "m-2", revision: 5, tag: "", accounts: ["NoHashTag"] },
        roster,
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Nhập Riot ID theo dạng Tên#TAG.",
    });

    // Duplicate Riot ID within accounts (NFC case-insensitive)
    expect(
      validateMemberEditInput(
        {
          id: "m-2",
          revision: 5,
          tag: "",
          accounts: ["Sơn#VN2", "sơn#vn2".normalize("NFD")],
        },
        roster,
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Danh sách đang có Riot ID bị lặp.",
    });

    // Duplicate tag with another active member
    expect(
      validateMemberEditInput(
        { id: "m-2", revision: 5, tag: "TAG1", accounts: [] },
        roster,
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Tag này đã gắn với Member 1.",
    });

    // Duplicate Riot ID with another active member (archived member tag/account IS allowed!)
    expect(
      validateMemberEditInput(
        { id: "m-2", revision: 5, tag: "", accounts: ["alpha#vn2"] },
        roster,
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Alpha#VN2 đang gắn với Member 1.",
    });
    expect(
      validateMemberEditInput(
        { id: "m-2", revision: 5, tag: "oldtag", accounts: ["Archived#VN2"] },
        roster,
      ).ok,
    ).toBe(true);
  });

  it("validates Daily Lineup inputs for both slots and custom modes and enforces Vietnam today date", () => {
    const roster = makeRoster();
    const blue = ["m-1", "m-3", "m-5", "m-8", "m-10"];
    const red = ["m-2", "m-4", "m-6", "m-7", "m-9"];

    // Default slots mode
    const slotsOk = validateDailyLineupInput(
      { date: "2026-12-17", revision: 0, blue, red },
      roster,
      "2026-12-17",
    );
    expect(slotsOk).toEqual({
      ok: true,
      data: {
        date: "2026-12-17",
        revision: 0,
        blue,
        red,
        mode: "slots",
        blueSlots: [1, 3, 6, 8, 10],
      },
    });

    // Legacy preset accepted
    const legacyOk = validateDailyLineupInput(
      {
        date: "2026-12-17",
        revision: 0,
        blue,
        red,
        mode: "slots",
        blueSlots: [1, 4, 6, 7, 10],
      },
      roster,
      "2026-12-17",
    );
    expect(legacyOk.ok && legacyOk.data.blueSlots).toEqual([1, 4, 6, 7, 10]);

    // Custom mode stores blueSlots: null
    const customOk = validateDailyLineupInput(
      {
        date: "2026-12-17",
        revision: 1,
        blue,
        red,
        mode: "custom",
      },
      roster,
      "2026-12-17",
    );
    expect(customOk).toEqual({
      ok: true,
      data: {
        date: "2026-12-17",
        revision: 1,
        blue,
        red,
        mode: "custom",
        blueSlots: null,
      },
    });

    // Rejects non-today date
    expect(
      validateDailyLineupInput(
        { date: "2026-12-16", revision: 0, blue, red },
        roster,
        "2026-12-17",
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Ngày thi đấu đã đổi. Hãy tải lại trang để chốt đội hình hôm nay.",
    });

    // Rejects invalid slot preset or custom with non-null blueSlots
    expect(
      validateDailyLineupInput(
        { date: "2026-12-17", revision: 0, blue, red, blueSlots: [1, 2, 3, 4, 5] },
        roster,
        "2026-12-17",
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Suất chia đội không hợp lệ.",
    });
    expect(
      validateDailyLineupInput(
        {
          date: "2026-12-17",
          revision: 0,
          blue,
          red,
          mode: "custom",
          blueSlots: [1, 3, 6, 8, 10],
        },
        roster,
        "2026-12-17",
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Suất chia đội không hợp lệ.",
    });

    // Rejects archived or duplicate member
    expect(
      validateDailyLineupInput(
        {
          date: "2026-12-17",
          revision: 0,
          blue: ["m-1", "m-3", "m-5", "m-8", "m-archived"],
          red,
        },
        roster,
        "2026-12-17",
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Cần 10 thành viên khác nhau trong danh sách hiện tại.",
    });
  });

  it("validates Team Fund entries including initial zero balance, conflict, negative rejection, and VND formatting", () => {
    const emptyFund: TeamFundState = { balance: null, revision: 0, updatedAt: null };

    // Setting initial balance to 0 IS allowed when current balance is null
    const initZero = validateFundEntryInput(
      { kind: "balance", amount: 0, reason: "Khởi tạo quỹ", revision: 0 },
      emptyFund,
    );
    expect(initZero).toEqual({
      ok: true,
      data: {
        kind: "balance",
        amount: 0,
        delta: 0,
        balance: 0,
        reason: "Khởi tạo quỹ",
        revision: 0,
      },
    });

    const funded: TeamFundState = {
      balance: 500_000,
      revision: 3,
      updatedAt: "2026-12-17T10:00:00Z",
    };

    // Unchanged balance rejected
    expect(
      validateFundEntryInput(
        { kind: "balance", amount: 500_000, reason: "Giữ nguyên", revision: 3 },
        funded,
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Kiểm tra lại số tiền và số dư quỹ.",
    });

    // Expense exceeding balance rejected
    expect(
      validateFundEntryInput(
        { kind: "expense", amount: 600_000, reason: "Chi vượt quỹ", revision: 3 },
        funded,
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Kiểm tra lại số tiền và số dư quỹ.",
    });

    // Revision conflict
    expect(
      validateFundEntryInput(
        { kind: "income", amount: 100_000, reason: "Đóng quỹ", revision: 2 },
        funded,
      ),
    ).toEqual({
      ok: false,
      kind: "conflict",
      error: "Quỹ vừa thay đổi. Hãy kiểm tra số dư rồi nhập lại.",
    });

    // Reason length bounds
    expect(
      validateFundEntryInput(
        { kind: "income", amount: 100_000, reason: "   ", revision: 3 },
        funded,
      ),
    ).toEqual({
      ok: false,
      kind: "validation",
      error: "Nhập lý do từ 1 đến 200 ký tự.",
    });

    // VND parsing & formatting
    expect(parseVndAmount("500.000")).toBe(500_000);
    expect(parseVndAmount("500000")).toBe(500_000);
    expect(parseVndAmount("1.250.000")).toBe(1_250_000);
    expect(parseVndAmount("50.00")).toBeNull();
    expect(parseVndAmount("-500")).toBeNull();
    expect(formatVnd(null)).toBe("Chưa cập nhật");
    expect(formatVnd(500_000)).toBe("500.000 ₫");
  });
});
