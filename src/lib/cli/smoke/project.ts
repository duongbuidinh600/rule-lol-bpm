import type { PostgrestLikeError } from "@/lib/adapters/supabase-mappers";
import type { SeedableStore } from "@/lib/adapters/supabase-store";

export type DatabaseError = PostgrestLikeError;

export const TABLES = [
  "roster_meta",
  "players",
  "player_accounts",
  "unassigned_accounts",
  "daily_lineups",
  "fund_entries",
  "matches",
  "match_players",
  "session_standings",
  "session_reviews",
] as const;
export type TableName = (typeof TABLES)[number];

export const FUNCTIONS = [
  "update_player_profile",
  "upsert_daily_lineup",
  "append_fund_entry",
  "replace_match_history",
  "save_session_match",
  "remove_session_match",
] as const;
export type FunctionName = (typeof FUNCTIONS)[number];

export const TABLE_ACTIONS = ["read", "insert", "update", "delete"] as const;
export type TableAction = (typeof TABLE_ACTIONS)[number];

/** What the smoke check needs from a Supabase project. */
export interface SmokeProject {
  /** The adapter the site and the CLIs run, so that the check tests that code. */
  store: SeedableStore;
  /** Every date with a Daily Lineup, which the Store can only read one at a time. */
  listLineupDates(): Promise<string[]>;
  /** The error when the server's key cannot read the table. */
  tableError(table: TableName): Promise<DatabaseError | null>;
  /** One attempt with the public key, which cannot change data even if let through. */
  anonAccess(table: TableName, action: TableAction): Promise<DatabaseError | null>;
  anonCall(fn: FunctionName): Promise<DatabaseError | null>;
  /** `GET /auth/v1/settings`, which creates nothing. */
  authSettings(): Promise<{ disable_signup?: unknown }>;

  // The Store cannot delete, so the check removes its own test writes through these.
  deleteFundEntries(reason: string): Promise<void>;
  deleteDailyLineup(date: string): Promise<void>;
  /** Sets the roster revision to 0, so that the next seed writes the roster again. */
  reopenRosterSeed(): Promise<void>;
}
