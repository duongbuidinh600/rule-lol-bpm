import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { SupabaseStore } from "@/lib/adapters/supabase/store";
import { StoreConflictError, StoreValidationError } from "@/lib/ports/errors";
import { recordedMatches } from "../scoring/replay-fixture";

/** A Store whose Data API gives this answer, and the requests it received. */
function project(body: unknown, status = 200) {
  const requests: Array<{ url: URL; body: any }> = [];
  const answer: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    requests.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    return Response.json(body, { status });
  };
  const client = createClient("http://supabase.test", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: answer },
  });
  return { store: new SupabaseStore(client), requests };
}

const MATCH = recordedMatches()[7];
const OPTIONS = { ledgerEntry: "### entry", expectedVersion: "2026-12-22T14:00:00.123456+00:00" };

describe("SupabaseStore: recording a Match", () => {
  it("sends the whole Match, its entry, and the untouched version in one call", async () => {
    const { store, requests } = project(null);
    await store.saveSessionMatch(MATCH, OPTIONS);

    expect(requests).toHaveLength(1);
    expect(requests[0].url.pathname).toBe("/rest/v1/rpc/save_session_match");
    expect(requests[0].body).toMatchObject({
      p_match: { id: MATCH.id, seq: 8, session_standings: true },
      p_ledger_entry: "### entry",
      p_expected_version: OPTIONS.expectedVersion,
    });
    expect(requests[0].body.p_players).toHaveLength(10);
    expect(requests[0].body.p_standings).toHaveLength(12);
  });

  it("removes a Match by its ID, with the untouched version", async () => {
    const { store, requests } = project(null);
    await store.removeSessionMatch(MATCH.id, OPTIONS.expectedVersion);

    expect(requests).toHaveLength(1);
    expect(requests[0].url.pathname).toBe("/rest/v1/rpc/remove_session_match");
    expect(requests[0].body).toEqual({
      p_id: MATCH.id,
      p_expected_version: OPTIONS.expectedVersion,
    });
  });

  it.each([
    ["CONFLICT", StoreConflictError],
    ["VALIDATION", StoreValidationError],
  ])("turns a %s of the function into its Store error", async (details, kind) => {
    const { store } = project({ code: "P0001", message: `${details}: no`, details }, 400);
    await expect(store.saveSessionMatch(MATCH, OPTIONS)).rejects.toBeInstanceOf(kind);
    await expect(
      store.removeSessionMatch(MATCH.id, OPTIONS.expectedVersion),
    ).rejects.toBeInstanceOf(kind);
  });

  it("reads the newest change as the version, and an empty history as ''", async () => {
    const { store, requests } = project([{ updated_at: OPTIONS.expectedVersion }]);
    expect(await store.getHistoryVersion()).toBe(OPTIONS.expectedVersion);
    expect(requests[0].url.searchParams.get("order")).toBe("updated_at.desc");
    expect(await project([]).store.getHistoryVersion()).toBe("");
  });

  it("lists the entries, and none on a project without migration 0004", async () => {
    const { store } = project([{ id: "VN2-1", ledger_entry: "### a" }]);
    expect(await store.listLedgerEntries()).toEqual([{ matchId: "VN2-1", entry: "### a" }]);

    const missing = { code: "42703", message: "column matches.ledger_entry does not exist" };
    expect(await project(missing, 400).store.listLedgerEntries()).toEqual([]);
    const denied = { code: "42501", message: "permission denied" };
    await expect(project(denied, 403).store.listLedgerEntries()).rejects.toThrow("denied");
  });
});
