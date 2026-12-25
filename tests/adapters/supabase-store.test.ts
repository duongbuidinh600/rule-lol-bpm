import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryStore } from "@/lib/adapters/memory/store";
import { mapPostgrestError } from "@/lib/adapters/supabase/errors";
import {
  hydrateDailyLineup,
  hydrateMatches,
  hydrateRoster,
  hydrateSessionReview,
  hydrateTeamFund,
  serializeMatchForDb,
  serializeSessionReviewForDb,
  toNullableUuid,
} from "@/lib/adapters/supabase/mappers";
import { SupabaseStore } from "@/lib/adapters/supabase/store";
import { sourceFingerprint } from "@/lib/domain/analysis";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import type { Roster, SessionReview } from "@/lib/domain/types";
import { StoreConflictError, StoreValidationError } from "@/lib/ports/errors";
import { getStore, resetServiceOverrides } from "@/lib/runtime/services";

const LEDGER_PATH = path.resolve(process.cwd(), "tests/fixtures/ledger-2026-12-17.md");
const LEGACY_PLAYERS_PATH = path.resolve(
  process.cwd(),
  "tests/fixtures/legacy-players.json",
);
const LEGACY_REVIEWS_PATH = path.resolve(
  process.cwd(),
  "tests/fixtures/legacy-reviews.json",
);

const ORIGINAL_SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ORIGINAL_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

afterEach(() => {
  resetServiceOverrides();
  if (ORIGINAL_SUPABASE_URL === undefined) {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  } else {
    process.env.NEXT_PUBLIC_SUPABASE_URL = ORIGINAL_SUPABASE_URL;
  }
  if (ORIGINAL_SERVICE_KEY === undefined) {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  } else {
    process.env.SUPABASE_SERVICE_ROLE_KEY = ORIGINAL_SERVICE_KEY;
  }
});

describe("SupabaseStore mappers, error translation, and runtime wiring", () => {
  it("round-trips all 6 parsed ledger Matches through DB row serialization and hydration with 100% identical Source Fingerprints", async () => {
    const markdown = await readFile(LEDGER_PATH, "utf8");
    const { matches } = parseLedgerMarkdown(markdown);

    // Attach sample canonical playerIds while keeping participant_ref distinct
    const withPlayerIds = matches.map((game) => ({
      ...game,
      players: game.players.map((p) =>
        p.id === "Cao Minh (MinhNC)"
          ? { ...p, playerId: "cad80700-5391-56f3-8e38-3e7a7a917552" }
          : p,
      ),
      standings: game.standings.map((s) =>
        s.id === "Cao Minh (MinhNC)"
          ? { ...s, playerId: "cad80700-5391-56f3-8e38-3e7a7a917552" }
          : s,
      ),
    }));

    const serialized = withPlayerIds.map((game, idx) =>
      serializeMatchForDb(game, game.seq ?? idx + 1),
    );
    const matchRows = serialized.map((s) => s.matchRow);
    const playerRows = serialized.flatMap((s) => s.playerRows);
    const standingRows = serialized.flatMap((s) => s.standingRows);

    const hydrated = hydrateMatches(matchRows, playerRows, standingRows);
    expect(hydrated).toHaveLength(6);

    // Exact all-CDN Source Fingerprints preserved after DB round-trip
    expect(hydrated.map((g) => sourceFingerprint(g))).toEqual([
      "6c3aeb99",
      "85420124",
      "d97b6df1",
      "d5ed33ba",
      "b7f2026f",
      "bfb32f2d",
    ]);

    // participant_ref, display_name, and canonical playerId remain distinct
    const day15Minh = hydrated[2].players.find(
      (p) => p.id === "Cao Minh (MinhNC)",
    );
    expect(day15Minh?.name).toBe("Tiên kiếm Yone#VN22");
    expect(day15Minh?.playerId).toBe("cad80700-5391-56f3-8e38-3e7a7a917552");

    // 17/12 priority fields and nullable bo_hu_khong preserved accurately
    const day17Game2 = hydrated[5];
    expect(day17Game2.objectives?.blue?.bo_hu_khong).toBeNull();
    expect(day17Game2.standings).toHaveLength(12);
    expect(
      day17Game2.players.find((p) => p.id === "Hirosi#ltd02")?.scoreParts
        ?.noUpperCap,
    ).toBe(true);
  });

  it("hydrates Roster, DailyLineup (slots & custom), TeamFund, and SessionReview accurately", async () => {
    const [playersRaw, reviewsRaw] = await Promise.all([
      readFile(LEGACY_PLAYERS_PATH, "utf8"),
      readFile(LEGACY_REVIEWS_PATH, "utf8"),
    ]);
    const legacyRoster = JSON.parse(playersRaw) as Roster;
    const legacyReviews = JSON.parse(reviewsRaw) as Record<string, SessionReview>;

    const roster = hydrateRoster(
      { id: 1, revision: 27 },
      legacyRoster.members.map((m, idx) => ({
        id: m.id,
        name: m.name,
        source_name: m.sourceName,
        tag: m.tag,
        tag_key: m.tag ? m.tag.normalize("NFC").trim().toLowerCase() : null,
        roles: m.roles,
        estimated_rank: m.estimatedRank ?? null,
        archived: m.archived,
        sort_order: idx,
      })),
      legacyRoster.members.flatMap((m) =>
        m.accounts.map((acc, position) => ({
          player_id: m.id,
          riot_id: acc,
          riot_id_key: acc.normalize("NFC").trim().toLowerCase(),
          position,
        })),
      ),
      [{ riot_id_key: "orphan#vn2", riot_id: "Orphan#VN2" }],
    );

    expect(roster.revision).toBe(27);
    expect(roster.members).toHaveLength(22);
    expect(roster.members.find((m) => m.id === "manual-vdungx-4648")?.accounts).toEqual([
      "vdungx#4648",
      "dangcapso1bpm#4648",
    ]);
    expect(roster.members.find((m) => m.id === "cad80700-5391-56f3-8e38-3e7a7a917552")?.estimatedRank).toBeUndefined();
    expect(roster.unassigned).toEqual(["Orphan#VN2"]);

    // DailyLineup live name resolution in slots and custom modes
    const names = new Map(roster.members.map((m) => [m.id, m.name]));
    const slotsLineup = hydrateDailyLineup(
      {
        match_date: "2026-12-12",
        blue_member_ids: [
          "0c709e41-55d3-5e75-aebf-57747b783199",
          "2426dad2-9e66-51be-bd0b-5a2b27e80b5f",
          "a0db6b27-1c87-5ed5-a5c9-262120f68cde",
          "b28c12b7-2444-5794-aba4-3437c8c0dfcc",
          "cad80700-5391-56f3-8e38-3e7a7a917552",
        ],
        red_member_ids: [
          "82ccf9ad-5ae3-5446-b38b-826148683dd4",
          "a19e5670-a44e-5207-8a5a-4f07e2e09217",
          "86508747-49f4-5b00-82e4-6ed658f02c77",
          "c96176a8-f1b2-574d-8d82-7264930bee42",
          "fa4e726a-acc8-581c-8c5b-47a264b38215",
        ],
        mode: "slots",
        blue_slots: [1, 4, 6, 7, 10],
        revision: 10,
        updated_at: "2026-12-12T10:00:00.000Z",
      },
      names,
    );
    expect(slotsLineup.blue).toEqual([
      "HAShinichi",
      "Sơn",
      "Huy Hưng",
      "Hùng",
      "MinhNC",
    ]);
    expect(slotsLineup.mode).toBe("slots");
    expect(slotsLineup.blueSlots).toEqual([1, 4, 6, 7, 10]);

    const customLineup = hydrateDailyLineup(
      {
        match_date: "2026-12-18",
        blue_member_ids: slotsLineup.memberIds.slice(0, 5),
        red_member_ids: slotsLineup.memberIds.slice(5, 10),
        mode: "custom",
        blue_slots: null,
        revision: 2,
        updated_at: "2026-12-18T12:00:00.000Z",
      },
      names,
    );
    expect(customLineup.mode).toBe("custom");
    expect(customLineup.blueSlots).toBeNull();

    // TeamFund empty, summary-only, and newest-first history
    expect(hydrateTeamFund([], false)).toEqual({
      balance: null,
      revision: 0,
      updatedAt: null,
    });
    expect(hydrateTeamFund([], true)).toEqual({
      balance: null,
      revision: 0,
      updatedAt: null,
      entries: [],
    });
    const fundRows = [
      {
        id: 2,
        revision: 2,
        kind: "expense",
        amount: 150000,
        delta: -150000,
        balance_after: 350000,
        reason: "Nước uống",
        created_at: "2026-12-15T12:00:00.000Z",
        created_by: null,
      },
      {
        id: 1,
        revision: 1,
        kind: "balance",
        amount: 500000,
        delta: 500000,
        balance_after: 500000,
        reason: "Mốc ban đầu",
        created_at: "2026-12-10T12:00:00.000Z",
        created_by: null,
      },
    ];
    const fullFund = hydrateTeamFund(fundRows, true);
    expect(fullFund.balance).toBe(350000);
    expect(fullFund.revision).toBe(2);
    expect(fullFund.entries?.map((e) => e.revision)).toEqual([2, 1]);

    // SessionReview serialization + hydration
    const reviewRow = serializeSessionReviewForDb(legacyReviews["2026-12-17"]);
    const hydratedReview = hydrateSessionReview(reviewRow);
    expect(hydratedReview).toEqual(legacyReviews["2026-12-17"]);
  });

  it("translates Postgres CONFLICT and VALIDATION RPC errors into StoreConflictError (with fresh roster) and StoreValidationError", () => {
    const freshRoster: Roster = { revision: 28, members: [], unassigned: [] };

    const conflictErr = mapPostgrestError(
      {
        code: "P0001",
        message: "CONFLICT: Danh sách vừa thay đổi. Hãy mở lại hồ sơ trước khi lưu.",
        details: "CONFLICT",
      },
      { roster: freshRoster, revision: freshRoster.revision },
    );
    expect(conflictErr).toBeInstanceOf(StoreConflictError);
    expect(conflictErr.message).toBe(
      "Danh sách vừa thay đổi. Hãy mở lại hồ sơ trước khi lưu.",
    );
    expect((conflictErr as StoreConflictError).status).toBe(409);
    expect((conflictErr as StoreConflictError).roster?.revision).toBe(28);

    const validationErr = mapPostgrestError({
      code: "P0001",
      message: "VALIDATION: Tag này đã gắn với MinhNC.",
      details: "VALIDATION",
    });
    expect(validationErr).toBeInstanceOf(StoreValidationError);
    expect(validationErr.message).toBe("Tag này đã gắn với MinhNC.");
    expect((validationErr as StoreValidationError).status).toBe(400);

    // Non-UUID admin identifiers coerce safely to null while real UUIDs pass through
    expect(toNullableUuid("cad80700-5391-56f3-8e38-3e7a7a917552")).toBe(
      "cad80700-5391-56f3-8e38-3e7a7a917552",
    );
    expect(toNullableUuid("admin-1")).toBeNull();
    expect(toNullableUuid(null)).toBeNull();
  });

  it("lists complete Matches when the rows exceed the Data API's 1000-row response cap", async () => {
    const { matches } = parseLedgerMarkdown(await readFile(LEDGER_PATH, "utf8"));
    const rows = Array.from({ length: 120 }, (_, index) =>
      serializeMatchForDb(
        { ...matches[1], id: `match-${String(index).padStart(3, "0")}` },
        index + 1,
      ),
    );
    const tables: Record<string, object[]> = {
      matches: rows.map((row) => row.matchRow),
      match_players: rows.flatMap((row) => row.playerRows),
      session_standings: rows.flatMap((row) => row.standingRows),
    };
    expect(tables.match_players.length).toBeGreaterThan(1000);
    expect(tables.session_standings.length).toBeGreaterThan(1000);

    const cappedFetch: typeof fetch = async (input) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const table = url.pathname.split("/").at(-1) ?? "";
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const limit = Number(url.searchParams.get("limit") ?? 1000);
      return Response.json(
        tables[table].slice(offset, offset + Math.min(limit, 1000)),
      );
    };
    const store = new SupabaseStore(
      createClient("http://supabase.test", "test-key", {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch: cappedFetch },
      }),
    );

    const listed = await store.listMatches();
    expect(listed).toHaveLength(120);
    for (const match of listed) {
      expect(match.players).toHaveLength(matches[1].players.length);
      expect(match.standings).toHaveLength(matches[1].standings.length);
    }
  });

  /** Answers as the Data API does for the query parameters that reading Matches uses. */
  async function ledgerProject() {
    const { matches } = parseLedgerMarkdown(await readFile(LEDGER_PATH, "utf8"));
    const rows = matches.map((match, index) => serializeMatchForDb(match, index + 1));
    const tables: Record<string, object[]> = {
      matches: rows.map((row) => row.matchRow),
      match_players: rows.flatMap((row) => row.playerRows),
      session_standings: rows.flatMap((row) => row.standingRows),
    };
    const reads: Array<{ table: string; columns: string[]; rows: number }> = [];
    const answer: typeof fetch = async (input) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const table = url.pathname.split("/").at(-1) ?? "";
      const columns = (url.searchParams.get("select") ?? "")
        .split(",")
        .map((column) => column.trim());
      const ids = /^in\.\((.*)\)$/.exec(url.searchParams.get("match_id") ?? "");
      const wanted = ids?.[1].split(",").map((id) => id.replaceAll('"', ""));
      const found = tables[table].filter(
        (row) => !wanted || wanted.includes((row as { match_id: string }).match_id),
      );
      const ordered =
        url.searchParams.get("order") === "seq.desc" ? [...found].reverse() : found;
      const limit = Number(url.searchParams.get("limit") ?? 1000);
      const page = ordered
        .slice(0, limit)
        .map((row) =>
          Object.fromEntries(
            Object.entries(row).filter(([key]) => columns.includes(key)),
          ),
        );
      reads.push({ table, columns, rows: page.length });
      return Response.json(page);
    };
    const store = new SupabaseStore(
      createClient("http://supabase.test", "test-key", {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch: answer },
      }),
    );
    return { store, matches, reads };
  }

  it("reads the history for the public pages without the heavy columns of each player", async () => {
    const { store, reads } = await ledgerProject();

    const listed = await store.listMatches({ playerDetail: false });

    const asked = reads.find((read) => read.table === "match_players")?.columns;
    for (const column of ["stats", "loadout", "utility", "score_parts"]) {
      expect(asked).not.toContain(column);
    }
    expect(asked).toContain("grade");
    expect(listed).toHaveLength(6);
    expect(listed[0].players[0]).not.toHaveProperty("stats");
  });

  it("reads only the last Match when only that one is wanted", async () => {
    const { store, matches, reads } = await ledgerProject();

    const last = await store.getLastMatch();

    expect(last?.id).toBe(matches.at(-1)?.id);
    expect(last?.players).toHaveLength(10);
    expect(reads.find((read) => read.table === "matches")?.rows).toBe(1);
    const players = reads.find((read) => read.table === "match_players");
    expect(players?.rows).toBe(10);
    expect(players?.columns).not.toContain("stats");
    expect(players?.columns).not.toContain("loadout");
  });

  it("replaces the Match history in one database call, so it cannot be half applied", async () => {
    const { matches } = parseLedgerMarkdown(await readFile(LEDGER_PATH, "utf8"));
    const calls: Array<{ path: string; body: Record<string, unknown> }> = [];
    let reply = () => Response.json(["VN2-OLD"]);
    const store = new SupabaseStore(
      createClient("http://supabase.test", "test-key", {
        auth: { persistSession: false, autoRefreshToken: false },
        global: {
          fetch: async (input, init) => {
            const url = new URL(
              input instanceof Request ? input.url : String(input),
            );
            calls.push({
              path: url.pathname,
              body: JSON.parse(String(init?.body)),
            });
            return reply();
          },
        },
      }),
    );

    await expect(
      store.replaceMatches(matches, { allowRemoval: true }),
    ).resolves.toEqual({ importedCount: 6, removedIds: ["VN2-OLD"] });
    expect(calls.map((call) => call.path)).toEqual([
      "/rest/v1/rpc/replace_match_history",
    ]);
    expect(calls[0].body.p_allow_removal).toBe(true);
    expect(calls[0].body.p_matches).toHaveLength(6);
    expect(calls[0].body.p_players).toHaveLength(60);
    expect(calls[0].body.p_standings).toHaveLength(10 + 12 + 12);

    reply = () =>
      Response.json(
        {
          code: "P0001",
          message:
            "VALIDATION: Import would remove 1 stored Match(es): VN2-OLD.",
          details: "VALIDATION",
        },
        { status: 400 },
      );
    const refused = store.replaceMatches(matches);
    await expect(refused).rejects.toThrow(StoreValidationError);
    await expect(refused).rejects.toThrow(/^Import would remove 1/);
    expect(calls[1].body.p_allow_removal).toBe(false);
  });

  it("wires SupabaseStore in getStore() when Supabase env vars are set and falls back to MemoryStore when unset", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    expect(getStore()).toBeInstanceOf(MemoryStore);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
    expect(getStore()).toBeInstanceOf(SupabaseStore);
  });
});

describe("Dec 25 slot preset across Supabase schema versions", () => {
  it.each([true, false])("round trips the new preset (previous schema: %s)", async (previous) => {
    const date = "2026-12-25";
    const blue = ["m1", "m3", "m6", "m8", "m10"];
    const red = ["m2", "m4", "m5", "m7", "m9"];
    const preset = [1, 3, 6, 8, 10];
    const attempts: unknown[] = [];
    const row = {
      match_date: date, blue_member_ids: blue, red_member_ids: red,
      mode: "slots", blue_slots: previous ? null : preset, revision: 2,
    };
    const answer: typeof fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.endsWith("/players")) return Response.json([]);
      if (url.pathname.endsWith("/daily_lineups")) return Response.json([row]);
      const args = JSON.parse(String(init?.body));
      attempts.push(args.p_blue_slots);
      expect(args).toMatchObject({
        p_blue_member_ids: blue, p_red_member_ids: red, p_mode: "slots", p_expected_revision: 1,
      });
      if (previous && args.p_blue_slots !== null) {
        return Response.json({
          code: "23514", message: "violates check constraint daily_lineups_mode_blue_slots_check",
        }, { status: 400 });
      }
      return Response.json([row]);
    };
    const store = new SupabaseStore(createClient("http://supabase.test", "test-key", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: answer },
    }));
    const saved = await store.upsertDailyLineup({ date, blue, red, revision: 1 }, "admin", date);
    expect(attempts).toEqual(previous ? [preset, null] : [preset]);
    expect(saved).toMatchObject({ mode: "slots", blueSlots: preset, memberIds: [...blue, ...red] });
    expect(await store.getDailyLineup(date)).toEqual(saved);
  });
});
