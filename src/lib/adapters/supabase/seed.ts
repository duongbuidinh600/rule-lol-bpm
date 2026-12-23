import type { SupabaseClient } from "@supabase/supabase-js";
import type { Roster } from "@/lib/domain/types";
import { cleanTag, normalizeKey } from "@/lib/domain/validators";
import {
  isRosterSeeded,
  selectMissingFundEntries,
  selectNewerLineups,
} from "../seed-plan";
import { mapPostgrestError } from "./errors";
import type { DailyLineupRow, PlayerAccountRow } from "./rows";
import type {
  SeedDailyLineupRecord,
  SeedFundEntryRecord,
  SeedMutableDataInput,
  SeedMutableDataResult,
} from "@/lib/ports/seed";
import { getTeamFund } from "./fund";

async function getRosterRevision(client: SupabaseClient): Promise<number> {
  const { data, error } = await client
    .from("roster_meta")
    .select("revision")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw mapPostgrestError(error);
  return data ? Number(data.revision) : 0;
}

async function planLineups(
  client: SupabaseClient,
  lineups: SeedDailyLineupRecord[],
): Promise<SeedDailyLineupRecord[]> {
  if (lineups.length === 0) return [];
  const { data, error } = await client
    .from("daily_lineups")
    .select("match_date, revision")
    .in(
      "match_date",
      lineups.map((lineup) => lineup.matchDate),
    );
  if (error) throw mapPostgrestError(error);
  const stored = (data ?? []) as Pick<
    DailyLineupRow,
    "match_date" | "revision"
  >[];
  return selectNewerLineups(
    new Map(stored.map((row) => [row.match_date, Number(row.revision)])),
    lineups,
  );
}

async function planFundEntries(
  client: SupabaseClient,
  entries: SeedFundEntryRecord[],
): Promise<SeedFundEntryRecord[]> {
  if (entries.length === 0) return [];
  const { entries: stored = [] } = await getTeamFund(client, {
    includeHistory: true,
  });
  return selectMissingFundEntries(stored, entries);
}

async function upsertPlayers(
  client: SupabaseClient,
  roster: Roster,
  nowIso: string,
): Promise<number> {
  const rows = roster.members.map((member, index) => {
    const tag = cleanTag(member.tag ?? "");
    return {
      id: member.id,
      name: member.name,
      source_name: member.sourceName,
      tag,
      tag_key: tag ? normalizeKey(tag) : null,
      roles: member.roles ?? [],
      estimated_rank: member.estimatedRank ?? null,
      archived: Boolean(member.archived),
      sort_order: index,
      updated_at: nowIso,
    };
  });
  if (rows.length === 0) return 0;
  const { error } = await client
    .from("players")
    .upsert(rows, { onConflict: "id" });
  if (error) throw mapPostgrestError(error);
  return rows.length;
}

function toRiotId(rawAccount: string): {
  riot_id: string;
  riot_id_key: string;
} {
  const riotId = rawAccount.trim().normalize("NFC");
  return { riot_id: riotId, riot_id_key: normalizeKey(riotId) };
}

/** Removes the accounts of the seeded players and any row that holds one of the keys. */
async function clearAccounts(
  client: SupabaseClient,
  playerIds: string[],
  riotIdKeys: ReadonlySet<string>,
): Promise<void> {
  if (playerIds.length > 0) {
    const { error } = await client
      .from("player_accounts")
      .delete()
      .in("player_id", playerIds);
    if (error) throw mapPostgrestError(error);
  }
  for (const key of riotIdKeys) {
    for (const table of ["player_accounts", "unassigned_accounts"]) {
      const { error } = await client
        .from(table)
        .delete()
        .eq("riot_id_key", key);
      if (error) throw mapPostgrestError(error);
    }
  }
}

async function replaceAccounts(
  client: SupabaseClient,
  roster: Roster,
): Promise<{ accountsCount: number; unassignedCount: number }> {
  const accountRows: PlayerAccountRow[] = roster.members.flatMap((member) =>
    member.accounts.map((rawAccount, position) => ({
      player_id: member.id,
      ...toRiotId(rawAccount),
      position,
    })),
  );
  const assignedKeys = new Set(accountRows.map((row) => row.riot_id_key));
  await clearAccounts(
    client,
    roster.members.map((member) => member.id),
    assignedKeys,
  );

  if (accountRows.length > 0) {
    const { error } = await client.from("player_accounts").insert(accountRows);
    if (error) throw mapPostgrestError(error);
  }

  const unassignedRows = roster.unassigned
    .map(toRiotId)
    .filter((row) => !assignedKeys.has(row.riot_id_key));
  if (unassignedRows.length > 0) {
    const { error } = await client
      .from("unassigned_accounts")
      .upsert(unassignedRows, { onConflict: "riot_id_key" });
    if (error) throw mapPostgrestError(error);
  }

  return {
    accountsCount: accountRows.length,
    unassignedCount: unassignedRows.length,
  };
}

/** Writes the revision last, so a stored revision means the roster is complete. */
async function seedRoster(
  client: SupabaseClient,
  roster: Roster,
  storedRevision: number,
) {
  const nowIso = new Date().toISOString();
  const playersCount = await upsertPlayers(client, roster, nowIso);
  const accounts = await replaceAccounts(client, roster);
  const rosterRevision = Math.max(storedRevision, roster.revision);
  const { error } = await client
    .from("roster_meta")
    .upsert(
      { id: 1, revision: rosterRevision, updated_at: nowIso },
      { onConflict: "id" },
    );
  if (error) throw mapPostgrestError(error);
  return { playersCount, ...accounts, rosterRevision };
}

async function seedLineups(
  client: SupabaseClient,
  lineups: SeedDailyLineupRecord[],
): Promise<number> {
  if (lineups.length === 0) return 0;
  const nowIso = new Date().toISOString();
  const rows = lineups.map((lineup) => ({
    match_date: lineup.matchDate,
    blue_member_ids: lineup.blueMemberIds,
    red_member_ids: lineup.redMemberIds,
    mode: lineup.mode,
    blue_slots: lineup.mode === "custom" ? null : lineup.blueSlots,
    revision: Math.max(1, lineup.revision),
    updated_at: lineup.updatedAt ?? nowIso,
  }));
  const { error } = await client
    .from("daily_lineups")
    .upsert(rows, { onConflict: "match_date" });
  if (error) throw mapPostgrestError(error);
  return rows.length;
}

async function seedFundEntries(
  client: SupabaseClient,
  entries: SeedFundEntryRecord[],
): Promise<number> {
  if (entries.length === 0) return 0;
  const rows = [...entries]
    .sort((a, b) => a.revision - b.revision)
    .map((entry) => ({
      revision: entry.revision,
      kind: entry.kind,
      amount: entry.amount,
      delta: entry.delta,
      balance_after: entry.balanceAfter,
      reason: entry.reason,
      created_at: entry.createdAt,
    }));
  const { error } = await client.from("fund_entries").insert(rows);
  if (error) throw mapPostgrestError(error);
  return rows.length;
}

/**
 * Idempotently seeds mutable entities (roster + revision, historical daily
 * lineups, and optional append-only fund entries) for the one-time legacy
 * seed CLI and real-Supabase smoke checks. Data that changed since an earlier
 * seed is kept, see `seed-plan.ts`.
 */
export async function seedMutableData(
  client: SupabaseClient,
  input: SeedMutableDataInput,
): Promise<SeedMutableDataResult> {
  // Plan every write first, so that a refused Team Fund leaves the database untouched.
  const storedRevision = input.roster ? await getRosterRevision(client) : null;
  const rosterSkipped =
    input.roster !== undefined &&
    isRosterSeeded(storedRevision ?? 0, input.roster.revision);
  const roster = rosterSkipped ? undefined : input.roster;
  const lineups = await planLineups(client, input.dailyLineups ?? []);
  const fundEntries = await planFundEntries(client, input.fundEntries ?? []);

  const seeded = roster
    ? await seedRoster(client, roster, storedRevision ?? 0)
    : {
        playersCount: 0,
        accountsCount: 0,
        unassignedCount: 0,
        rosterRevision: storedRevision,
      };
  const lineupsCount = await seedLineups(client, lineups);
  const fundEntriesCount = await seedFundEntries(client, fundEntries);

  return { ...seeded, rosterSkipped, lineupsCount, fundEntriesCount };
}
