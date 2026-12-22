import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/revalidate/route";
import { refreshSite } from "@/lib/cli/refresh-site";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const SECRET = "my-cron-secret";
let requested: string[];

/** The site under test is the real route handler. */
const site: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  requested.push(`${request.method} ${request.url}`);
  return POST(request);
};

beforeEach(() => {
  requested = [];
  vi.mocked(revalidatePath).mockClear();
  process.env.CRON_SECRET = SECRET;
});

afterEach(() => {
  delete process.env.CRON_SECRET;
});

describe("Refreshing the site after a CLI write", () => {
  it("asks the site to refresh its pages", async () => {
    const result = await refreshSite({
      siteUrl: "https://bpm.lol/",
      cronSecret: SECRET,
      fetch: site,
    });

    expect(result).toEqual({ status: "refreshed", siteUrl: "https://bpm.lol/" });
    expect(requested).toEqual(["POST https://bpm.lol/api/revalidate"]);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it.each([
    ["SITE_URL", { cronSecret: SECRET }],
    ["CRON_SECRET", { siteUrl: "https://bpm.lol" }],
    ["both", { siteUrl: "  ", cronSecret: "" }],
  ])("does nothing without %s", async (_name, settings) => {
    expect(await refreshSite({ ...settings, fetch: site })).toEqual({
      status: "skipped",
    });
    expect(requested).toEqual([]);
  });

  it.each([
    [
      "the site refuses the secret",
      { siteUrl: "https://bpm.lol", cronSecret: "other-secret" },
      site,
      /HTTP 401/,
    ],
    [
      "the site cannot be reached",
      { siteUrl: "https://bpm.lol", cronSecret: SECRET },
      (async () => {
        throw new TypeError("fetch failed");
      }) as typeof fetch,
      /fetch failed/,
    ],
    [
      "SITE_URL is not an address",
      { siteUrl: "bpm.lol", cronSecret: SECRET },
      site,
      /SITE_URL/,
    ],
  ])("only warns when %s", async (_case, settings, request, reason) => {
    const result = await refreshSite({ ...settings, fetch: request });

    expect(result.status).toBe("failed");
    const warning = result.status === "failed" ? result.warning : "";
    expect(warning).toMatch(reason);
    expect(warning).toMatch(/first visitor still gets the old page/i);
    expect(warning).not.toContain(settings.cronSecret);
  });
});
