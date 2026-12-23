import type { SupabaseClient } from "@supabase/supabase-js";
import type { TeamFundState } from "@/lib/domain/types";
import { parseFundFields } from "@/lib/domain/validators";
import type { AppendFundEntryInput } from "@/lib/ports/store";
import { isPostgrestConflict, mapPostgrestError } from "./errors";
import { hydrateTeamFund, toNullableUuid } from "./mappers";
import type { FundEntryRow } from "./rows";
import { checked, fetchAllRows } from "./query";

const FUND_COLUMNS =
  "id, revision, kind, amount, delta, balance_after, reason, created_at, created_by";

function fetchFundEntryRows(client: SupabaseClient): Promise<FundEntryRow[]> {
  return fetchAllRows<FundEntryRow>((from, to) =>
    client
      .from("fund_entries")
      .select(FUND_COLUMNS)
      .order("revision", { ascending: false })
      .range(from, to),
  );
}

export async function getTeamFund(
  client: SupabaseClient,
  options: { includeHistory?: boolean } = {},
): Promise<TeamFundState> {
  if (options.includeHistory) {
    return hydrateTeamFund(await fetchFundEntryRows(client), true);
  }

  const { data, error } = await client
    .from("fund_entries")
    .select(FUND_COLUMNS)
    .order("revision", { ascending: false })
    .limit(1);

  if (error) throw mapPostgrestError(error);
  return hydrateTeamFund((data as FundEntryRow[]) ?? [], false);
}

export async function appendFundEntry(
  client: SupabaseClient,
  input: AppendFundEntryInput,
  adminUserId: string,
): Promise<TeamFundState> {
  const fields = checked(parseFundFields(input));

  const { data, error } = await client.rpc("append_fund_entry", {
    p_kind: fields.kind,
    p_amount: fields.amount,
    p_reason: fields.reason,
    p_expected_revision: fields.revision,
    p_admin_user_id: toNullableUuid(adminUserId),
  });

  if (error) {
    if (isPostgrestConflict(error)) {
      const current = await getTeamFund(client);
      throw mapPostgrestError(error, { revision: current.revision });
    }
    throw mapPostgrestError(error);
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    FundEntryRow | undefined;
  if (!row) {
    throw new Error("append_fund_entry returned no row.");
  }

  return {
    balance: Number(row.balance_after),
    revision: Number(row.revision),
    updatedAt: row.created_at,
  };
}
