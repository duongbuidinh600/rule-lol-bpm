import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET, PUT } from "@/app/api/team-fund/route";
import { MemoryStore } from "@/lib/adapters/memory/store";
import { StubAdminAuth } from "@/lib/adapters/memory/stub-admin-auth";
import { ADMIN_ACCESS_COOKIE } from "@/lib/auth/session";
import {
  resetServiceOverrides,
  setAdminAuthOverride,
  setStoreOverride,
} from "@/lib/runtime/services";

const ADMIN = {
  userId: "admin-uuid-1",
  email: "admin@bpm.lol",
  password: "super-secret-password",
  role: "admin" as const,
};

let auth: StubAdminAuth;
let store: MemoryStore;
let adminCookie: string;
/** The clock of the Store: each Fund Entry is recorded one hour after the last. */
let hour: number;

beforeEach(async () => {
  hour = 0;
  store = new MemoryStore({
    now: () => new Date(Date.UTC(2026, 11, 22, 10 + hour++)),
  });
  auth = new StubAdminAuth([ADMIN]);
  setStoreOverride(store);
  setAdminAuthOverride(auth);
  const { tokens } = await auth.signIn(ADMIN.email, ADMIN.password);
  adminCookie = `${ADMIN_ACCESS_COOKIE}=${tokens.accessToken}`;
});

afterEach(() => {
  resetServiceOverrides();
});

async function readFund(query = "") {
  const response = await GET(
    new Request(`https://bpm.lol/api/team-fund${query}`),
  );
  return {
    status: response.status,
    cacheControl: response.headers.get("cache-control"),
    body: await response.json(),
  };
}

async function writeFund(
  body: unknown,
  { cookie = adminCookie, origin = "https://bpm.lol" } = {},
) {
  const response = await PUT(
    new Request("https://bpm.lol/api/team-fund", {
      method: "PUT",
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: await response.json() };
}

describe("GET /api/team-fund", () => {
  it("answers a guest about an empty fund with no balance and no-store", async () => {
    expect(await readFund()).toEqual({
      status: 200,
      cacheControl: "no-store",
      body: { balance: null, revision: 0, updatedAt: null },
    });
  });

  it("adds an empty history when asked for one", async () => {
    expect((await readFund("?history=1")).body).toEqual({
      balance: null,
      revision: 0,
      updatedAt: null,
      entries: [],
    });
  });
});

describe("PUT /api/team-fund", () => {
  const firstEntry = {
    kind: "balance",
    amount: 1_000_000,
    reason: "Số dư đầu kỳ",
    revision: 0,
  };

  it("refuses a guest with 401 and records nothing", async () => {
    const response = await writeFund(firstEntry, { cookie: "" });

    expect(response.status).toBe(401);
    expect((await readFund()).body.revision).toBe(0);
  });

  it("records set balance, income, and expense as a running ledger, newest first", async () => {
    expect(await writeFund(firstEntry)).toEqual({
      status: 200,
      body: {
        balance: 1_000_000,
        revision: 1,
        updatedAt: "2026-12-22T10:00:00.000Z",
      },
    });
    await writeFund({
      kind: "income",
      amount: 500_000,
      reason: "  Đóng quỹ tháng 12  ",
      revision: 1,
    });
    await writeFund({
      kind: "expense",
      amount: 200_000,
      reason: "Tiền nước",
      revision: 2,
    });
    await writeFund({
      kind: "balance",
      amount: 900_000,
      reason: "Đối chiếu lại quỹ",
      revision: 3,
    });

    expect((await readFund("?history=1")).body).toEqual({
      balance: 900_000,
      revision: 4,
      updatedAt: "2026-12-22T13:00:00.000Z",
      entries: [
        {
          revision: 4,
          kind: "balance",
          amount: 900_000,
          delta: -400_000,
          balance: 900_000,
          reason: "Đối chiếu lại quỹ",
          updatedAt: "2026-12-22T13:00:00.000Z",
        },
        {
          revision: 3,
          kind: "expense",
          amount: 200_000,
          delta: -200_000,
          balance: 1_300_000,
          reason: "Tiền nước",
          updatedAt: "2026-12-22T12:00:00.000Z",
        },
        {
          revision: 2,
          kind: "income",
          amount: 500_000,
          delta: 500_000,
          balance: 1_500_000,
          reason: "Đóng quỹ tháng 12",
          updatedAt: "2026-12-22T11:00:00.000Z",
        },
        {
          revision: 1,
          kind: "balance",
          amount: 1_000_000,
          delta: 1_000_000,
          balance: 1_000_000,
          reason: "Số dư đầu kỳ",
          updatedAt: "2026-12-22T10:00:00.000Z",
        },
      ],
    });
  });

  it("keeps the recording Admin in the ledger", async () => {
    await writeFund(firstEntry);

    const { entries } = await store.getTeamFund({ includeHistory: true });
    expect(entries?.[0].createdBy).toBe(ADMIN.userId);
  });
});

describe("PUT /api/team-fund rejections", () => {
  const UNUSABLE_BALANCE = "Kiểm tra lại số tiền và số dư quỹ.";
  const BAD_AMOUNT = "Khoản thu chi không hợp lệ.";
  const BAD_REASON = "Nhập lý do từ 1 đến 200 ký tự.";

  /** A fund of 300.000 ₫ at revision 1. */
  async function openFund() {
    await writeFund({
      kind: "balance",
      amount: 300_000,
      reason: "Số dư đầu kỳ",
      revision: 0,
    });
    return (await readFund("?history=1")).body;
  }

  const entry = { kind: "income", amount: 100_000, reason: "Quỹ", revision: 1 };

  it.each([
    ["spending more than the fund holds", { kind: "expense", amount: 300_001 }, UNUSABLE_BALANCE],
    ["setting the balance it already has", { kind: "balance", amount: 300_000 }, UNUSABLE_BALANCE],
    ["an income past the largest safe integer", { amount: Number.MAX_SAFE_INTEGER }, UNUSABLE_BALANCE],
    ["a zero income", { amount: 0 }, BAD_AMOUNT],
    ["a zero expense", { kind: "expense", amount: 0 }, BAD_AMOUNT],
    ["a negative balance", { kind: "balance", amount: -1 }, BAD_AMOUNT],
    ["a fraction of a dong", { amount: 1000.5 }, BAD_AMOUNT],
    ["an amount sent as text", { amount: "500.000" }, BAD_AMOUNT],
    ["an amount past the largest safe integer", { amount: 2 ** 53 }, BAD_AMOUNT],
    ["an unknown kind", { kind: "refund" }, BAD_AMOUNT],
    ["a missing revision", { revision: undefined }, BAD_AMOUNT],
    ["a blank reason", { reason: "   " }, BAD_REASON],
    ["a reason over 200 characters", { reason: "a".repeat(201) }, BAD_REASON],
    ["a missing reason", { reason: undefined }, BAD_REASON],
  ])("rejects %s with 400 and leaves the ledger alone", async (_case, change, error) => {
    const before = await openFund();

    expect(await writeFund({ ...entry, ...change })).toEqual({
      status: 400,
      body: { error },
    });
    expect((await readFund("?history=1")).body).toEqual(before);
  });

  it("accepts a reason of exactly 200 characters and spending the whole fund", async () => {
    await openFund();

    const response = await writeFund({
      kind: "expense",
      amount: 300_000,
      reason: "a".repeat(200),
      revision: 1,
    });

    expect(response.status).toBe(200);
    expect(response.body.balance).toBe(0);
  });

  it("starts an empty fund at 0, but not with an expense", async () => {
    const spend = { kind: "expense", amount: 1, reason: "Chi", revision: 0 };
    expect((await writeFund(spend)).status).toBe(400);

    const start = { kind: "balance", amount: 0, reason: "Mở quỹ", revision: 0 };
    expect((await writeFund(start)).status).toBe(200);
    expect((await readFund("?history=1")).body.entries).toMatchObject([
      { revision: 1, delta: 0, balance: 0 },
    ]);
  });

  it("answers a stale revision with 409 and appends nothing", async () => {
    const before = await openFund();

    expect(await writeFund({ ...entry, revision: 0 })).toEqual({
      status: 409,
      body: { error: "Quỹ vừa thay đổi. Hãy kiểm tra số dư rồi nhập lại." },
    });
    expect((await readFund("?history=1")).body).toEqual(before);
  });

  it("refuses a signed-in user without the Admin role with 403", async () => {
    const tokens = auth.issueNonAdminTokens({
      userId: "member-uuid-2",
      email: "member@bpm.lol",
    });

    const response = await writeFund(
      { ...entry, revision: 0 },
      { cookie: `${ADMIN_ACCESS_COOKIE}=${tokens.accessToken}` },
    );

    expect(response.status).toBe(403);
    expect((await readFund()).body.revision).toBe(0);
  });

  it("refuses an Admin request coming from another origin with 403", async () => {
    const response = await writeFund(
      { ...entry, revision: 0 },
      { origin: "https://evil.example" },
    );

    expect(response.status).toBe(403);
    expect((await readFund()).body.revision).toBe(0);
  });
});
