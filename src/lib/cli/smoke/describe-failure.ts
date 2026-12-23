import { type FunctionName, type TableName } from "./project";

const MUTABLE = "0001_mutable_entities_and_rpcs.sql";
const HISTORY = "0002_history_and_reviews.sql";

const MIGRATION_OF: Record<TableName | FunctionName, string> = {
  roster_meta: MUTABLE,
  players: MUTABLE,
  player_accounts: MUTABLE,
  unassigned_accounts: MUTABLE,
  daily_lineups: MUTABLE,
  fund_entries: MUTABLE,
  matches: HISTORY,
  match_players: HISTORY,
  session_standings: HISTORY,
  session_reviews: HISTORY,
  update_player_profile: MUTABLE,
  upsert_daily_lineup: MUTABLE,
  append_fund_entry: MUTABLE,
  replace_match_history: "0003_replace_match_history.sql",
  save_session_match: "0004_record_session_match.sql",
  remove_session_match: "0004_record_session_match.sql",
};

/** How the Data API and Postgres say that a table or a function does not exist. */
const MISSING =
  /Could not find the (table|function)|(relation|function) .+ does not exist/i;

/** One line of text for anything a check can throw. */
export function describeFailure(error: unknown): string {
  const { message } = (error ?? {}) as { message?: unknown };
  const text = typeof message === "string" && message ? message : String(error);
  // The store's errors keep only the message, so the object is read from the text.
  const missing = MISSING.test(text)
    ? Object.entries(MIGRATION_OF).find(([name]) =>
        new RegExp(`\\b${name}\\b`).test(text),
      )
    : undefined;
  if (missing) {
    const [name, file] = missing;
    return `${name} is missing: apply supabase/migrations/${file} in the SQL editor`;
  }
  return text.replace(/\s+/g, " ").trim();
}
