import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { SupabaseStore } from "@/lib/adapters/supabase/store";
import { computeBalancedSplit } from "@/lib/domain/score-split";

const date = "2026-12-31";
const ten = [7.43, 6.83, 4.22, 2.66, 2.19, 1.19, 0.92, -2.05, -3.43, -5.65].map(
  (score, i) => ({
    id: "m" + i,
    name: "Member " + i,
    tag: "",
    rank: i + 1,
    games: 10,
    estimated: false,
    score,
  }),
);
const { blue, red, balance } = computeBalancedSplit(ten)!;
const request = {
  date,
  revision: 0,
  mode: "custom" as const,
  blueSlots: null,
  blue: blue.map((m) => m.id),
  red: red.map((m) => m.id),
  balance,
};

function setup(errorCode?: string) {
  const writes: string[] = [];
  const row = {
    match_date: date,
    mode: "custom",
    blue_slots: null,
    revision: 1,
    blue_member_ids: request.blue,
    red_member_ids: request.red,
    ...(!errorCode && { balance }),
  };
  let openingDate: string | null = null;
  const answer: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const table = url.pathname.split("/").pop();
    if (init?.method === "POST") {
      writes.push(table!);
      const args = JSON.parse(String(init.body));
      expect(args.p_expected_revision).toBe(0);
      expect(args.p_blue_member_ids).toEqual(request.blue);
      expect(args.p_red_member_ids).toEqual(request.red);
      if (table === "confirm_score_split") {
        expect(args.p_balance).toEqual(balance);
        if (errorCode)
          return Response.json(
            { code: errorCode, message: "confirm_score_split unavailable" },
            { status: 404 },
          );
      }
      return Response.json([row]);
    }
    switch (table) {
      case "daily_lineups":
        return Response.json(
          url.searchParams.get("match_date") === "eq." + date ? [row] : [],
        );
      case "players":
        return Response.json(
          ten.map((m, i) => ({ ...m, sort_order: i, source_name: m.name })),
        );
      case "matches":
        openingDate = url.searchParams.get("match_date");
        return Response.json([
          { id: "prev", match_date: "2026-12-29", scoring_rule: "" },
        ]);
      case "session_standings":
        return Response.json(
          ten.map((m) => ({
            rank: m.rank,
            player_id: m.id,
            participant_ref: m.id,
            display_name: m.name,
            score: m.score,
            games: 10,
          })),
        );
      default:
        return Response.json([]);
    }
  };
  const store = new SupabaseStore(
    createClient("http://supabase.test", "test-key", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: answer },
    }),
  );
  return { writes, store, opening: () => openingDate };
}

describe("Thursday score snapshot rollout", () => {
  it.each([true, false])(
    "keeps the same scores after reload (migration applied: %s)",
    async (migrated) => {
      const { store, writes, opening } = setup(
        migrated ? undefined : "PGRST202",
      );
      const saved = await store.upsertDailyLineup(request, "admin", date);
      expect(saved.balance).toEqual(balance);
      expect(await store.getDailyLineup(date)).toEqual(saved);
      expect(writes).toEqual(
        migrated
          ? ["confirm_score_split"]
          : ["confirm_score_split", "upsert_daily_lineup"],
      );
      expect(opening()).toBe(migrated ? null : "lt." + date);
    },
  );
  it("does not retry a permissions failure", async () => {
    const { store, writes } = setup("42501");
    await expect(
      store.upsertDailyLineup(request, "admin", date),
    ).rejects.toThrow();
    expect(writes).toEqual(["confirm_score_split"]);
  });
});
