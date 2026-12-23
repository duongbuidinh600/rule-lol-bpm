import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "supabase/migrations");
const MIGRATION_1 = path.join(
  MIGRATIONS_DIR,
  "0001_mutable_entities_and_rpcs.sql",
);
const MIGRATION_2 = path.join(
  MIGRATIONS_DIR,
  "0002_history_and_reviews.sql",
);

const MIGRATION_3 = path.join(
  MIGRATIONS_DIR,
  "0003_replace_match_history.sql",
);

const MIGRATION_4 = path.join(
  MIGRATIONS_DIR,
  "0004_record_session_match.sql",
);

describe("Supabase SQL migrations contract", () => {
  it("0001 defines all mutable tables, constraints, strict RLS with zero anon/authenticated policies, and three atomic RPCs", async () => {
    const sql = await readFile(MIGRATION_1, "utf8");

    // Required mutable tables
    const mutableTables = [
      "roster_meta",
      "players",
      "player_accounts",
      "unassigned_accounts",
      "daily_lineups",
      "fund_entries",
    ];
    for (const table of mutableTables) {
      expect(sql).toMatch(
        new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}\\b`, "i"),
      );
      expect(sql).toMatch(
        new RegExp(
          `ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`,
          "i",
        ),
      );
    }

    // Zero anon/authenticated RLS policies
    expect(sql).not.toMatch(/\bCREATE\s+POLICY\b/i);

    // Key schema constraints from spec & ADRs
    expect(sql).toMatch(/players\s*\([\s\S]*?\bid\s+TEXT\s+PRIMARY KEY\b/i);
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX IF NOT EXISTS[\s\S]*?ON public\.players\s*\(\s*tag_key\s*\)\s*WHERE\s+NOT\s+archived\s+AND\s+tag_key\s+IS\s+NOT\s+NULL/i,
    );
    expect(sql).toMatch(
      /player_accounts[\s\S]*?player_id\s+TEXT\s+NOT NULL\s+REFERENCES public\.players\(id\)\s+ON DELETE CASCADE/i,
    );
    expect(sql).toMatch(/riot_id_key\s+TEXT\s+NOT NULL\s+UNIQUE/i);
    expect(sql).toMatch(/mode\s+TEXT\s+NOT NULL\s+CHECK\s*\(\s*mode\s+IN\s*\(\s*'slots'\s*,\s*'custom'\s*\)\s*\)/i);
    expect(sql).toMatch(/ARRAY\[1,\s*3,\s*5,\s*8,\s*10\]/i);
    expect(sql).toMatch(/ARRAY\[1,\s*4,\s*6,\s*7,\s*10\]/i);
    expect(sql).toMatch(/balance_after\s+BIGINT\s+NOT NULL\s+CHECK\s*\(\s*balance_after\s*>=\s*0\s*\)/i);
    expect(sql).toMatch(/char_length\(reason\)\s+BETWEEN\s+1\s+AND\s+200/i);

    // Three atomic Postgres RPCs with SECURITY DEFINER, search_path, CONFLICT signaling, and service_role-only EXECUTE
    const rpcs = [
      "update_player_profile",
      "upsert_daily_lineup",
      "append_fund_entry",
    ];
    for (const rpc of rpcs) {
      expect(sql).toMatch(
        new RegExp(`CREATE OR REPLACE FUNCTION public\\.${rpc}\\b`, "i"),
      );
      expect(sql).toMatch(
        new RegExp(
          `REVOKE ALL ON FUNCTION public\\.${rpc}\\([^)]*\\) FROM PUBLIC, anon, authenticated;`,
          "i",
        ),
      );
      expect(sql).toMatch(
        new RegExp(
          `GRANT EXECUTE ON FUNCTION public\\.${rpc}\\([^)]*\\) TO service_role;`,
          "i",
        ),
      );
    }

    // Security & concurrency mechanics
    expect((sql.match(/SECURITY DEFINER/gi) ?? []).length).toBeGreaterThanOrEqual(3);
    expect((sql.match(/SET search_path = public/gi) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(sql).toMatch(/FROM public\.roster_meta[\s\S]*?FOR UPDATE/i);
    expect(sql).toMatch(/p_update_estimated_rank/i);
    expect(sql).toMatch(/ON CONFLICT \(match_date\) DO NOTHING/i);
    expect(sql).toMatch(/pg_advisory_xact_lock/i);
    expect((sql.match(/RAISE EXCEPTION 'CONFLICT:/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it("0002 defines matches, match_players, session_standings, session_reviews with participant_ref + nullable player_id FK and strict RLS", async () => {
    const sql = await readFile(MIGRATION_2, "utf8");

    const historyTables = [
      "matches",
      "match_players",
      "session_standings",
      "session_reviews",
    ];
    for (const table of historyTables) {
      expect(sql).toMatch(
        new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}\\b`, "i"),
      );
      expect(sql).toMatch(
        new RegExp(
          `ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`,
          "i",
        ),
      );
    }

    // Zero anon/authenticated RLS policies
    expect(sql).not.toMatch(/\bCREATE\s+POLICY\b/i);

    // Preserves both participant_ref and nullable player_id FK on match_players and session_standings
    expect(sql).toMatch(
      /match_players[\s\S]*?participant_ref\s+TEXT\s+NOT NULL[\s\S]*?player_id\s+TEXT\s+REFERENCES public\.players\(id\)\s+ON DELETE SET NULL/i,
    );
    expect(sql).toMatch(
      /session_standings[\s\S]*?participant_ref\s+TEXT\s+NOT NULL[\s\S]*?player_id\s+TEXT\s+REFERENCES public\.players\(id\)\s+ON DELETE SET NULL/i,
    );
    expect(sql).toMatch(/PRIMARY KEY\s*\(\s*match_id\s*,\s*slot_order\s*\)/i);
    expect(sql).toMatch(/PRIMARY KEY\s*\(\s*match_id\s*,\s*participant_ref\s*\)/i);
    expect(sql).toMatch(
      /session_reviews[\s\S]*?session_date\s+DATE\s+PRIMARY KEY[\s\S]*?reviewed_matches\s+JSONB[\s\S]*?players\s+JSONB/i,
    );
  });

  it("0003 replaces the Match history in one function that only service_role may call", async () => {
    const sql = await readFile(MIGRATION_3, "utf8");

    expect(sql).toMatch(
      /CREATE OR REPLACE FUNCTION public\.replace_match_history\b/i,
    );
    expect(sql).toMatch(/SECURITY DEFINER\s+SET search_path = public/i);
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.replace_match_history\([^)]*\) FROM PUBLIC, anon, authenticated;/i,
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.replace_match_history\([^)]*\) TO service_role;/i,
    );
    // Supabase's API roles refuse a DELETE without WHERE, also inside a function.
    expect(sql).not.toMatch(/DELETE FROM public\.\w+\s*;/i);
  });

  it("0004 records and removes one Match in functions that only service_role may call, behind the import's lock", async () => {
    const sql = await readFile(MIGRATION_4, "utf8");
    const importSql = await readFile(MIGRATION_3, "utf8");
    const lock = "PERFORM pg_advisory_xact_lock(hashtextextended('public.matches', 0));";

    expect(importSql).toContain(lock);
    for (const name of ["save_session_match", "remove_session_match"]) {
      const body = sql.split(`CREATE OR REPLACE FUNCTION public.${name}(`)[1]?.split("$$;")[0];
      expect(body).toContain(lock);
      expect(body).toMatch(/SECURITY DEFINER\s+SET search_path = public/i);
      expect(sql).toMatch(
        new RegExp(
          `REVOKE ALL ON FUNCTION public\\.${name}\\([^)]*\\) FROM PUBLIC, anon, authenticated;`,
          "i",
        ),
      );
      expect(sql).toMatch(
        new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${name}\\([^)]*\\) TO service_role;`, "i"),
      );
    }
    expect(sql).not.toMatch(/DELETE FROM public\.\w+\s*;/i);
  });

  it("grants table access to service_role only, without relying on Supabase default privileges", async () => {
    const tablesByMigration: Array<[string, string[]]> = [
      [
        MIGRATION_1,
        [
          "roster_meta",
          "players",
          "player_accounts",
          "unassigned_accounts",
          "daily_lineups",
          "fund_entries",
        ],
      ],
      [
        MIGRATION_2,
        ["matches", "match_players", "session_standings", "session_reviews"],
      ],
    ];
    for (const [file, tables] of tablesByMigration) {
      const sql = await readFile(file, "utf8");
      const granted =
        sql.match(
          /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE([^;]*)TO service_role;/,
        )?.[1] ?? "";
      const revoked =
        sql.match(
          /REVOKE ALL ON TABLE([^;]*)FROM PUBLIC, anon, authenticated;/,
        )?.[1] ?? "";
      for (const table of tables) {
        expect(granted).toMatch(new RegExp(`public\\.${table}\\b`));
        expect(revoked).toMatch(new RegExp(`public\\.${table}\\b`));
      }
      expect(sql).not.toMatch(/\bGRANT\b[^;]*\bTO\b[^;]*\b(anon|authenticated)\b/i);
    }
    expect(await readFile(MIGRATION_1, "utf8")).toContain(
      "GRANT USAGE, SELECT ON SEQUENCE public.fund_entries_id_seq TO service_role;",
    );
  });
});
