import { readFile } from "node:fs/promises";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/mcp/route";
import { MemoryStore } from "@/lib/adapters/memory/store";
import type { Match, Roster } from "@/lib/domain/types";
import { resetServiceOverrides, setStoreOverride } from "@/lib/runtime/services";

let history: Match[];
let roster: Roster;
let store: MemoryStore;

beforeAll(async () => {
  [history, roster] = await Promise.all(
    ["legacy-history.json", "legacy-players.json"].map(async (name) =>
      JSON.parse(await readFile(`tests/fixtures/${name}`, "utf8")),
    ),
  );
});

beforeEach(() => {
  store = new MemoryStore({ roster, matches: history });
  setStoreOverride(store);
});

afterEach(() => {
  resetServiceOverrides();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function send(body: string, headers: Record<string, string> = {}) {
  return POST(
    new Request("http://localhost:3000/api/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        ...headers,
      },
      body,
    }),
  );
}

const call = (name: string, args: object = {}) => ({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name, arguments: args },
});

async function details() {
  const response = await send(
    JSON.stringify(call("get_member_details", { players: ["Dương"] })),
  );
  return response.text();
}

describe("/api/mcp limits", () => {
  it("refuses a batch before any tool runs", async () => {
    const roster = vi.spyOn(store, "getRoster");

    const response = await send(JSON.stringify([call("list_members"), call("list_members")]));

    expect(response.status).toBe(400);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(roster).not.toHaveBeenCalled();
  });

  it("refuses a body over 64 KB, whatever Content-Length says", async () => {
    const roster = vi.spyOn(store, "getRoster");
    const large = JSON.stringify(call("list_members", { padding: "x".repeat(65_536) }));

    const response = await send(large);

    expect(response.status).toBe(413);
    expect(roster).not.toHaveBeenCalled();
  });

  it("opens no subscription stream", async () => {
    const version = "2026-07-28";
    const response = await send(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "subscriptions/listen",
        params: {
          notifications: { toolsListChanged: true },
          _meta: {
            "io.modelcontextprotocol/protocolVersion": version,
            "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" },
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      }),
      { "MCP-Protocol-Version": version, "Mcp-Method": "subscriptions/listen" },
    );

    const ended = await Promise.race([
      response.text(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
    ]);
    expect(ended).toContain('"error"');
  });

  it("reads the history once for calls within 60 seconds, and the roster every time", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const matches = vi.spyOn(store, "listMatches");
    const reviews = vi.spyOn(store, "listSessionReviews");
    const members = vi.spyOn(store, "getRoster");
    const standings = vi.spyOn(store, "getLatestStandings");

    await Promise.all([details(), details()]);
    vi.advanceTimersByTime(59_000);
    await details();

    expect(matches).toHaveBeenCalledTimes(1);
    expect(reviews).toHaveBeenCalledTimes(1);
    expect(members).toHaveBeenCalledTimes(3);
    expect(standings).toHaveBeenCalledTimes(3);

    vi.advanceTimersByTime(1_000);
    await details();

    expect(matches).toHaveBeenCalledTimes(2);
    expect(reviews).toHaveBeenCalledTimes(2);
  });

  it("does not keep a failed read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(store, "listMatches").mockRejectedValueOnce(new Error("down"));

    expect(await details()).toContain("unavailable");
    expect(await details()).toContain("memberProfiles");
  });
});
