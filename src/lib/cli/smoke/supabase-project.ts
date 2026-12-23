import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  mapPostgrestError,
  type PostgrestLikeError,
} from "@/lib/adapters/supabase-mappers";
import {
  createSupabaseServiceClient,
  SupabaseStore,
} from "@/lib/adapters/supabase-store";
import type { FunctionName, SmokeProject, TableName } from "./project";

const NOBODY = "bpm-smoke-none";
const NO_DATE = "1900-01-01";

/*
 * The public key's attempts must change nothing, even where they are wrongly allowed:
 * the update and the delete match no row, and the insert breaks a NOT NULL column.
 */
const ATTEMPT_ON: Record<
  TableName,
  { column: string; matchesNothing: string | number }
> = {
  roster_meta: { column: "id", matchesNothing: -1 },
  players: { column: "id", matchesNothing: NOBODY },
  player_accounts: { column: "player_id", matchesNothing: NOBODY },
  unassigned_accounts: { column: "riot_id_key", matchesNothing: NOBODY },
  daily_lineups: { column: "match_date", matchesNothing: NO_DATE },
  fund_entries: { column: "revision", matchesNothing: -1 },
  matches: { column: "id", matchesNothing: NOBODY },
  match_players: { column: "match_id", matchesNothing: NOBODY },
  session_standings: { column: "match_id", matchesNothing: NOBODY },
  session_reviews: { column: "session_date", matchesNothing: NO_DATE },
};

/** Arguments that each function rejects before it writes, should the call get through. */
const CALL_OF: Record<FunctionName, Record<string, unknown>> = {
  update_player_profile: {
    p_player_id: NOBODY,
    p_expected_revision: -1,
    p_tag: "",
    p_tag_key: null,
    p_accounts: [],
    p_account_keys: [],
  },
  upsert_daily_lineup: {
    p_match_date: null,
    p_expected_revision: -1,
    p_blue_member_ids: [],
    p_red_member_ids: [],
    p_mode: "none",
  },
  append_fund_entry: {
    p_kind: "none",
    p_amount: 0,
    p_reason: "",
    p_expected_revision: -1,
  },
  // An empty history removes nothing: the function refuses while Matches are stored.
  replace_match_history: {
    p_matches: [],
    p_players: [],
    p_standings: [],
    p_allow_removal: false,
  },
  // No history was last changed then, so the function reports a conflict.
  save_session_match: {
    p_match: {},
    p_players: [],
    p_standings: [],
    p_ledger_entry: "",
    p_expected_version: "1970-01-01T00:00:00Z",
  },
  remove_session_match: {
    p_id: NOBODY,
    p_expected_version: "1970-01-01T00:00:00Z",
  },
};

export interface SupabaseSmokeOptions {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

function assertDone({ error }: { error: PostgrestLikeError | null }): void {
  if (error) throw mapPostgrestError(error);
}

/** What the public key and the Auth endpoint answer, as a visitor sees it. */
function publicAccess(
  url: string,
  anonKey: string,
): Pick<SmokeProject, "anonAccess" | "anonCall" | "authSettings"> {
  const anon = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    async anonAccess(table, action) {
      const { column, matchesNothing } = ATTEMPT_ON[table];
      const from = anon.from(table);
      const attempt = {
        read: () => from.select("*").limit(1),
        insert: () => from.insert({ [column]: null }),
        update: () =>
          from.update({ [column]: matchesNothing }).eq(column, matchesNothing),
        delete: () => from.delete().eq(column, matchesNothing),
      }[action];
      return (await attempt()).error;
    },

    async anonCall(fn) {
      return (await anon.rpc(fn, CALL_OF[fn])).error;
    },

    async authSettings() {
      const response = await fetch(`${url}/auth/v1/settings`, {
        headers: { apikey: anonKey },
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        throw new Error(`the Auth settings answered HTTP ${response.status}`);
      }
      return (await response.json()) as { disable_signup?: unknown };
    },
  };
}

/** Reads and removes, with the service-role key, what the checks wrote. */
function testData(
  service: SupabaseClient,
): Pick<
  SmokeProject,
  | "listLineupDates"
  | "deleteFundEntries"
  | "deleteDailyLineup"
  | "reopenRosterSeed"
> {
  return {
    async listLineupDates() {
      const { data, error } = await service
        .from("daily_lineups")
        .select("match_date")
        .order("match_date", { ascending: true });
      if (error) throw mapPostgrestError(error);
      return (data as { match_date: string }[]).map((row) => row.match_date);
    },

    async deleteFundEntries(reason) {
      assertDone(
        await service.from("fund_entries").delete().eq("reason", reason),
      );
    },

    async deleteDailyLineup(date) {
      assertDone(
        await service.from("daily_lineups").delete().eq("match_date", date),
      );
    },

    async reopenRosterSeed() {
      assertDone(
        await service.from("roster_meta").update({ revision: 0 }).eq("id", 1),
      );
    },
  };
}

export function createSupabaseSmokeProject(
  options: SupabaseSmokeOptions,
): SmokeProject {
  const url = options.url.replace(/\/+$/, "");
  const service = createSupabaseServiceClient(url, options.serviceRoleKey);

  return {
    store: new SupabaseStore(service),

    async tableError(table) {
      return (await service.from(table).select("*").limit(0)).error;
    },

    ...publicAccess(url, options.anonKey),
    ...testData(service),
  };
}
