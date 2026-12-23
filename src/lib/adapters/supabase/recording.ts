import type { SupabaseClient } from "@supabase/supabase-js";
import type { Match } from "@/lib/domain/types";
import type { SaveSessionMatchOptions, StoredLedgerEntry } from "@/lib/ports/store";
import { mapPostgrestError } from "./errors";
import { serializeMatchForDb } from "./mappers";

/** Postgres's code for a column that does not exist. */
const UNDEFINED_COLUMN = "42703";

/** The exact text of the newest `updated_at`, which `save_session_match` compares. */
export async function getHistoryVersion(client: SupabaseClient): Promise<string> {
  const { data, error } = await client
    .from("matches")
    .select("updated_at")
    .order("updated_at", { ascending: false })
    .limit(1);
  if (error) throw mapPostgrestError(error);
  return (data?.[0]?.updated_at as string | undefined) ?? "";
}

export async function listLedgerEntries(
  client: SupabaseClient,
): Promise<StoredLedgerEntry[]> {
  const { data, error } = await client
    .from("matches")
    .select("id, ledger_entry")
    .not("ledger_entry", "is", null)
    .order("seq", { ascending: true });
  // Before migration 0004 nothing can have been recorded, and the import must still run.
  if (error?.code === UNDEFINED_COLUMN) return [];
  if (error) throw mapPostgrestError(error);
  return (data ?? []).map((row) => ({
    matchId: row.id as string,
    entry: row.ledger_entry as string,
  }));
}

export async function saveSessionMatch(
  client: SupabaseClient,
  match: Match,
  { ledgerEntry, expectedVersion }: SaveSessionMatchOptions,
): Promise<void> {
  const { matchRow, playerRows, standingRows } = serializeMatchForDb(match, match.seq!);
  const { error } = await client.rpc("save_session_match", {
    p_match: matchRow,
    p_players: playerRows,
    p_standings: standingRows,
    p_ledger_entry: ledgerEntry,
    p_expected_version: expectedVersion,
  });
  if (error) throw mapPostgrestError(error);
}

export async function removeSessionMatch(
  client: SupabaseClient,
  id: string,
  expectedVersion: string,
): Promise<void> {
  const { error } = await client.rpc("remove_session_match", {
    p_id: id,
    p_expected_version: expectedVersion,
  });
  if (error) throw mapPostgrestError(error);
}
