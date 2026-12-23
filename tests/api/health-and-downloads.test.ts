import { mkdir, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getLedgerDownload } from "@/app/api/downloads/ledger/route";
import { GET as getRulesDownload } from "@/app/api/downloads/rules/route";
import { MemoryStore } from "@/lib/adapters/memory-store";
import { resetServiceOverrides, setStoreOverride } from "@/lib/runtime/services";

afterEach(() => {
  resetServiceOverrides();
  delete process.env.CRON_SECRET;
});

describe("Healthcheck and Markdown download Route Handlers", () => {
  it("returns 200 on healthy store, 503 on unhealthy store, and honors optional CRON_SECRET when Authorization is sent", async () => {
    const store = new MemoryStore({ healthy: true });
    setStoreOverride(store);

    const okRes = await getHealth(new Request("http://localhost:3000/api/health"));
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toContain("no-store");
    const okBody = (await okRes.json()) as { ok: boolean; timestamp: string };
    expect(okBody.ok).toBe(true);
    expect(okBody.timestamp).toBeTruthy();

    // CRON_SECRET configured: valid Bearer passes, invalid Bearer gets 401, public GET still passes
    process.env.CRON_SECRET = "my-cron-secret";
    const cronOk = await getHealth(
      new Request("http://localhost:3000/api/health", {
        headers: { Authorization: "Bearer my-cron-secret" },
      }),
    );
    expect(cronOk.status).toBe(200);

    const cronBad = await getHealth(
      new Request("http://localhost:3000/api/health", {
        headers: { Authorization: "Bearer wrong-secret" },
      }),
    );
    expect(cronBad.status).toBe(401);

    const publicOk = await getHealth(new Request("http://localhost:3000/api/health"));
    expect(publicOk.status).toBe(200);

    // Unhealthy store returns 503
    store.setHealthy(false);
    const downRes = await getHealth(new Request("http://localhost:3000/api/health"));
    expect(downRes.status).toBe(503);
    const downBody = (await downRes.json()) as { ok: boolean };
    expect(downBody.ok).toBe(false);
  });

  it("downloads root luat-cham-diem-lol.md and lich-su-bang-xep-hang-lol.md with UTF-8 headers", async () => {
    const rulesRes = await getRulesDownload();
    expect(rulesRes.status).toBe(200);
    expect(rulesRes.headers.get("content-type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(rulesRes.headers.get("content-disposition")).toBe(
      `attachment; filename="luat-cham-diem-lol.md"; filename*=UTF-8''luat-cham-diem-lol.md`,
    );
    const rulesText = await rulesRes.text();
    expect(rulesText.length).toBeGreaterThan(500);

    const ledgerRes = await getLedgerDownload();
    expect(ledgerRes.status).toBe(200);
    expect(ledgerRes.headers.get("content-type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(ledgerRes.headers.get("content-disposition")).toBe(
      `attachment; filename="lich-su-bang-xep-hang-lol.md"; filename*=UTF-8''lich-su-bang-xep-hang-lol.md`,
    );
    const ledgerText = await ledgerRes.text();
    expect(ledgerText).toContain("VN2-1675188370");
  });

  it("answers 404 only when the file is missing, and logs any other failure", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const folder = await mkdtemp(path.join(os.tmpdir(), "bpm-download-"));
    const cwd = vi.spyOn(process, "cwd").mockReturnValue(folder);
    try {
      expect((await getRulesDownload()).status).toBe(404);
      expect((await getLedgerDownload()).status).toBe(404);

      // A folder where the file should be: there, but it cannot be read.
      await mkdir(path.join(folder, "luat-cham-diem-lol.md"));
      await mkdir(path.join(folder, "lich-su-bang-xep-hang-lol.md"));
      expect((await getRulesDownload()).status).toBe(500);
      expect((await getLedgerDownload()).status).toBe(500);
      expect(log).toHaveBeenCalled();
    } finally {
      cwd.mockRestore();
      log.mockRestore();
      await rm(folder, { recursive: true, force: true });
    }
  });
});
