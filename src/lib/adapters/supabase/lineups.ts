import type { SupabaseClient } from "@supabase/supabase-js";
import { BLUE_SLOTS_DEC25 } from "@/lib/domain/team-split";
import { todayInVietnam } from "@/lib/domain/time";
import type { DailyLineup } from "@/lib/domain/types";
import { parseLineupFields } from "@/lib/domain/validators";
import type { UpsertDailyLineupInput } from "@/lib/ports/store";
import { isPostgrestConflict, mapPostgrestError } from "./errors";
import { hydrateDailyLineup, toNullableUuid } from "./mappers";
import type { DailyLineupRow } from "./rows";
import { checked } from "./query";

async function loadMemberNamesByIds(
  client: SupabaseClient,
  ids: string[],
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await client
    .from("players")
    .select("id, name")
    .in("id", ids);
  if (error) throw mapPostgrestError(error);
  return new Map(
    ((data as Array<{ id: string; name: string }>) ?? []).map((row) => [
      row.id,
      row.name,
    ]),
  );
}

export async function getDailyLineup(
  client: SupabaseClient,
  date: string,
): Promise<DailyLineup | null> {
  const { data, error } = await client
    .from("daily_lineups")
    .select("*")
    .eq("match_date", date)
    .maybeSingle();

  if (error) throw mapPostgrestError(error);
  if (!data) return null;

  const row = data as DailyLineupRow;
  const allIds = [...row.blue_member_ids, ...row.red_member_ids];
  const namesById = await loadMemberNamesByIds(client, allIds);
  return hydrateDailyLineup(row, namesById);
}

export async function upsertDailyLineup(
  client: SupabaseClient,
  input: UpsertDailyLineupInput,
  adminUserId: string,
  todayDate?: string,
): Promise<DailyLineup> {
  const today = todayDate ?? todayInVietnam();
  const fields = checked(parseLineupFields(input, today));

  const args = {
    p_match_date: today,
    p_expected_revision: fields.revision,
    p_blue_member_ids: fields.blue,
    p_red_member_ids: fields.red,
    p_mode: fields.mode,
    p_blue_slots: fields.blueSlots,
    p_admin_user_id: toNullableUuid(adminUserId),
  };
  let { data, error } = input.balance
    ? await client.rpc("confirm_score_split", {
        p_match_date: today,
        p_expected_revision: fields.revision,
        p_blue_member_ids: fields.blue,
        p_red_member_ids: fields.red,
        p_balance: input.balance,
        p_admin_user_id: args.p_admin_user_id,
      })
    : await client.rpc("upsert_daily_lineup", args);
  // Pre-0005 databases support an implicit preset for slot-based lineups.
  // Only retry a rejected Dec 25 preset, preserving revision and both sides.
  if (
    error?.code === "23514" &&
    error.message.includes("daily_lineups_mode_blue_slots_check") &&
    today >= "2026-12-25" && fields.mode === "slots" &&
    fields.blueSlots?.join() === BLUE_SLOTS_DEC25.join()
  ) {
    ({ data, error } = await client.rpc("upsert_daily_lineup", { ...args, p_blue_slots: null }));
  }

  if (error) {
    if (isPostgrestConflict(error)) {
      const current = await getDailyLineup(client, today);
      throw mapPostgrestError(error, { revision: current?.revision ?? 0 });
    }
    throw mapPostgrestError(error);
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    DailyLineupRow | undefined;
  if (!row) {
    throw new Error("upsert_daily_lineup returned no row.");
  }

  const allIds = [...row.blue_member_ids, ...row.red_member_ids];
  const namesById = await loadMemberNamesByIds(client, allIds);
  return hydrateDailyLineup(row, namesById);
}
