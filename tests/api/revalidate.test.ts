import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/revalidate/route";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

beforeEach(() => {
  vi.mocked(revalidatePath).mockClear();
  delete process.env.CRON_SECRET;
});

afterEach(() => {
  delete process.env.CRON_SECRET;
});

async function refresh(authorization?: string) {
  const response = await POST(
    new Request("https://bpm.lol/api/revalidate", {
      method: "POST",
      headers: authorization ? { Authorization: authorization } : {},
    }),
  );
  return {
    status: response.status,
    cacheControl: response.headers.get("cache-control"),
    body: await response.json(),
  };
}

describe("POST /api/revalidate", () => {
  it("refreshes every page for a caller that knows CRON_SECRET", async () => {
    process.env.CRON_SECRET = "my-cron-secret";

    expect(await refresh("Bearer my-cron-secret")).toEqual({
      status: 200,
      cacheControl: "no-store",
      body: { ok: true },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it.each([
    ["no Authorization header", undefined],
    ["a wrong secret", "Bearer wrong-secret"],
    ["the secret without Bearer", "my-cron-secret"],
  ])("refuses %s", async (_case, authorization) => {
    process.env.CRON_SECRET = "my-cron-secret";

    expect((await refresh(authorization)).status).toBe(401);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ["unset", undefined],
    ["blank", "   "],
  ])("refuses everything when CRON_SECRET is %s", async (_case, secret) => {
    if (secret !== undefined) process.env.CRON_SECRET = secret;

    for (const authorization of [undefined, "Bearer ", "Bearer undefined"]) {
      expect((await refresh(authorization)).status).toBe(401);
    }
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
