import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_BLUE_SLOTS, isValidBlueSlotPreset } from "@/lib/domain/team-split";
import { todayInVietnam } from "@/lib/domain/time";
import type {
  DailyLineup,
  LineupMode,
  Match,
  Roster,
  SessionReview,
  SessionStanding,
  TeamFundState,
} from "@/lib/domain/types";
import { normalizeKey } from "@/lib/domain/validators";
import { StoreConflictError, StoreValidationError } from "@/lib/ports/errors";
import type {
  AppendFundEntryInput,
  HealthCheckResult,
  LatestStandingsSnapshot,
  Store,
  UpdateMemberProfileInput,
  UpsertDailyLineupInput,
} from "@/lib/ports/store";
import {
  isRosterSeeded,
  selectMissingFundEntries,
  selectNewerLineups,
} from "./seed-plan";
import {
  type DailyLineupRow,
  type FundEntryRow,
  hydrateDailyLineup,
  hydrateMatches,
  hydrateRoster,
  hydrateSessionReview,
  hydrateTeamFund,
  isPostgrestConflict,
  mapPostgrestError,
  type MatchPlayerRow,
  type MatchRow,
  type PlayerAccountRow,
  type PlayerRow,
  type PostgrestLikeError,
  type RosterMetaRow,
  type SeedDailyLineupRecord,
  type SeedFundEntryRecord,
  type SeedMutableDataInput,
  type SeedMutableDataResult,
  serializeMatchForDb,
  serializeSessionReviewForDb,
  type SessionReviewRow,
  type SessionStandingRow,
  toNullableUuid,
  type UnassignedAccountRow,
} from "./supabase-mappers";

const NON_PRINTABLE_REGEX = /[\p{C}\p{Zl}\p{Zp}]/u;

/** Supabase cuts every response at 1000 rows by default, without an error. */
const PAGE_SIZE = 1000;

/** Reads every page of a list query, which must have a unique sort order. */
async function fetchAllRows<T>(
  fetchPage: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown; error: PostgrestLikeError | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await fetchPage(
      rows.length,
      rows.length + PAGE_SIZE - 1,
    );
    if (error) throw mapPostgrestError(error);
    const page = (data as T[] | null) ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

function isSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function isPrintable(value: string): boolean {
  return !NON_PRINTABLE_REGEX.test(value);
}

function preValidateMemberEditFields(input: UpdateMemberProfileInput): {
  tag: string;
  accounts: string[];
  hasEstimatedRank: boolean;
  estimatedRank: number | null;
} {
  if (typeof input.id !== "string" || !input.id.trim()) {
    throw new StoreValidationError("Hồ sơ này không thể chỉnh sửa.");
  }
  if (typeof input.tag !== "string" || !Array.isArray(input.accounts)) {
    throw new StoreValidationError("Dữ liệu tag hoặc Riot ID chưa hợp lệ.");
  }

  const hasEstimatedRank =
    Object.prototype.hasOwnProperty.call(input, "estimatedRank") &&
    input.estimatedRank !== undefined;
  let estimatedRank: number | null = null;
  if (hasEstimatedRank && input.estimatedRank !== null) {
    if (
      !isSafeInt(input.estimatedRank) ||
      input.estimatedRank < 1 ||
      input.estimatedRank > Number.MAX_SAFE_INTEGER
    ) {
      throw new StoreValidationError("Hạng dự kiến phải là số nguyên dương.");
    }
    estimatedRank = input.estimatedRank;
  }

  const tag = input.tag.trim().replace(/^#/, "").trim();
  if (tag.length > 32 || !isPrintable(tag)) {
    throw new StoreValidationError("Tag dùng tối đa 32 ký tự hiển thị.");
  }

  if (
    input.accounts.length > 30 ||
    input.accounts.some((account) => typeof account !== "string")
  ) {
    throw new StoreValidationError("Mỗi hồ sơ dùng tối đa 30 Riot ID.");
  }

  const accounts = input.accounts.map((a) => a.trim().normalize("NFC"));
  for (const account of accounts) {
    const hashIdx = account.indexOf("#");
    const gameName = hashIdx >= 0 ? account.slice(0, hashIdx) : "";
    const tagLine = hashIdx >= 0 ? account.slice(hashIdx + 1) : "";
    if (
      hashIdx < 0 ||
      !gameName.trim() ||
      !tagLine.trim() ||
      tagLine.includes("#") ||
      account.length > 80
    ) {
      throw new StoreValidationError("Nhập Riot ID theo dạng Tên#TAG.");
    }
    if (!isPrintable(account)) {
      throw new StoreValidationError("Riot ID chứa ký tự không hợp lệ.");
    }
  }

  const accountKeys = new Set(accounts.map(normalizeKey));
  if (accountKeys.size !== accounts.length) {
    throw new StoreValidationError("Danh sách đang có Riot ID bị lặp.");
  }

  return { tag, accounts, hasEstimatedRank, estimatedRank };
}

/**
 * Creates a server-only Supabase service-role client over HTTPS with no browser
 * session persistence or background refresh timers.
 */
export function createSupabaseServiceClient(
  url: string,
  serviceRoleKey: string,
): SupabaseClient {
  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export interface SeedableStore extends Store {
  seedMutableData(input: SeedMutableDataInput): Promise<SeedMutableDataResult>;
}

/**
 * Production Store adapter backed by Supabase Postgres over HTTPS via
 * `@supabase/supabase-js` and atomic Postgres RPCs (ADR 0003).
 */
export class SupabaseStore implements SeedableStore {
  constructor(private readonly client: SupabaseClient) {}

  async getRoster(): Promise<Roster> {
    const [metaRes, playersRes, accountsRes, unassignedRes] = await Promise.all([
      this.client
        .from("roster_meta")
        .select("id, revision, updated_at")
        .eq("id", 1)
        .maybeSingle(),
      this.client
        .from("players")
        .select(
          "id, name, source_name, tag, tag_key, roles, estimated_rank, archived, sort_order, updated_at, updated_by",
        )
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      this.client
        .from("player_accounts")
        .select("player_id, riot_id, riot_id_key, position")
        .order("player_id", { ascending: true })
        .order("position", { ascending: true }),
      this.client
        .from("unassigned_accounts")
        .select("riot_id_key, riot_id, created_at")
        .order("created_at", { ascending: true })
        .order("riot_id", { ascending: true }),
    ]);

    if (metaRes.error) throw mapPostgrestError(metaRes.error);
    if (playersRes.error) throw mapPostgrestError(playersRes.error);
    if (accountsRes.error) throw mapPostgrestError(accountsRes.error);
    if (unassignedRes.error) throw mapPostgrestError(unassignedRes.error);

    return hydrateRoster(
      (metaRes.data as RosterMetaRow | null) ?? null,
      (playersRes.data as PlayerRow[]) ?? [],
      (accountsRes.data as PlayerAccountRow[]) ?? [],
      (unassignedRes.data as UnassignedAccountRow[]) ?? [],
    );
  }

  async updateMemberProfile(
    input: UpdateMemberProfileInput,
    adminUserId: string,
  ): Promise<Roster> {
    if (!isSafeInt(input.revision) || input.revision < 0) {
      const freshRoster = await this.getRoster();
      throw new StoreConflictError(
        "Danh sách vừa thay đổi. Hãy mở lại hồ sơ trước khi lưu.",
        { roster: freshRoster, revision: freshRoster.revision },
      );
    }

    const fields = preValidateMemberEditFields(input);

    const { error } = await this.client.rpc("update_player_profile", {
      p_player_id: input.id,
      p_expected_revision: input.revision,
      p_tag: fields.tag,
      p_accounts: fields.accounts,
      p_update_estimated_rank: fields.hasEstimatedRank,
      p_estimated_rank: fields.hasEstimatedRank ? fields.estimatedRank : null,
      p_admin_user_id: toNullableUuid(adminUserId),
    });

    if (error) {
      if (isPostgrestConflict(error)) {
        const freshRoster = await this.getRoster();
        throw mapPostgrestError(error, {
          roster: freshRoster,
          revision: freshRoster.revision,
        });
      }
      throw mapPostgrestError(error);
    }

    return this.getRoster();
  }

  private async loadMemberNamesByIds(
    ids: string[],
  ): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const { data, error } = await this.client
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

  async getDailyLineup(date: string): Promise<DailyLineup | null> {
    const { data, error } = await this.client
      .from("daily_lineups")
      .select(
        "match_date, blue_member_ids, red_member_ids, mode, blue_slots, revision, updated_at, updated_by",
      )
      .eq("match_date", date)
      .maybeSingle();

    if (error) throw mapPostgrestError(error);
    if (!data) return null;

    const row = data as DailyLineupRow;
    const allIds = [...row.blue_member_ids, ...row.red_member_ids];
    const namesById = await this.loadMemberNamesByIds(allIds);
    return hydrateDailyLineup(row, namesById);
  }

  async upsertDailyLineup(
    input: UpsertDailyLineupInput,
    adminUserId: string,
    todayDate?: string,
  ): Promise<DailyLineup> {
    const today = todayDate ?? todayInVietnam();
    if (
      input.date !== today ||
      !isSafeInt(input.revision) ||
      input.revision < 0
    ) {
      throw new StoreValidationError(
        "Ngày thi đấu đã đổi. Hãy tải lại trang để chốt đội hình hôm nay.",
      );
    }

    const mode: LineupMode =
      input.mode === undefined ? "slots" : input.mode;
    if (mode !== "slots" && mode !== "custom") {
      throw new StoreValidationError("Suất chia đội không hợp lệ.");
    }

    let blueSlots: number[] | null = null;
    if (mode === "slots") {
      const candidate =
        input.blueSlots === undefined
          ? [...DEFAULT_BLUE_SLOTS]
          : input.blueSlots;
      if (!Array.isArray(candidate) || !isValidBlueSlotPreset(candidate)) {
        throw new StoreValidationError("Suất chia đội không hợp lệ.");
      }
      blueSlots = [...candidate];
    } else if (input.blueSlots !== undefined && input.blueSlots !== null) {
      throw new StoreValidationError("Suất chia đội không hợp lệ.");
    }

    if (
      !Array.isArray(input.blue) ||
      !Array.isArray(input.red) ||
      input.blue.length !== 5 ||
      input.red.length !== 5
    ) {
      throw new StoreValidationError("Mỗi đội cần đúng 5 người.");
    }

    const { data, error } = await this.client.rpc("upsert_daily_lineup", {
      p_match_date: today,
      p_expected_revision: input.revision,
      p_blue_member_ids: input.blue,
      p_red_member_ids: input.red,
      p_mode: mode,
      p_blue_slots: blueSlots,
      p_admin_user_id: toNullableUuid(adminUserId),
    });

    if (error) {
      if (isPostgrestConflict(error)) {
        const current = await this.getDailyLineup(today);
        throw mapPostgrestError(error, { revision: current?.revision ?? 0 });
      }
      throw mapPostgrestError(error);
    }

    const row = (Array.isArray(data) ? data[0] : data) as
      | DailyLineupRow
      | undefined;
    if (!row) {
      throw new Error("upsert_daily_lineup returned no row.");
    }

    const allIds = [...row.blue_member_ids, ...row.red_member_ids];
    const namesById = await this.loadMemberNamesByIds(allIds);
    return hydrateDailyLineup(row, namesById);
  }

  private fetchFundEntryRows(): Promise<FundEntryRow[]> {
    return fetchAllRows<FundEntryRow>((from, to) =>
      this.client
        .from("fund_entries")
        .select(
          "id, revision, kind, amount, delta, balance_after, reason, created_at, created_by",
        )
        .order("revision", { ascending: false })
        .range(from, to),
    );
  }

  async getTeamFund(
    options: { includeHistory?: boolean } = {},
  ): Promise<TeamFundState> {
    if (options.includeHistory) {
      return hydrateTeamFund(await this.fetchFundEntryRows(), true);
    }

    const { data, error } = await this.client
      .from("fund_entries")
      .select(
        "id, revision, kind, amount, delta, balance_after, reason, created_at, created_by",
      )
      .order("revision", { ascending: false })
      .limit(1);

    if (error) throw mapPostgrestError(error);
    return hydrateTeamFund((data as FundEntryRow[]) ?? [], false);
  }

  async appendFundEntry(
    input: AppendFundEntryInput,
    adminUserId: string,
  ): Promise<TeamFundState> {
    const reason = typeof input.reason === "string" ? input.reason.trim() : "";
    if (
      typeof input.reason !== "string" ||
      reason.length < 1 ||
      reason.length > 200
    ) {
      throw new StoreValidationError("Nhập lý do từ 1 đến 200 ký tự.");
    }

    const minAmount = input.kind === "balance" ? 0 : 1;
    if (
      (input.kind !== "income" &&
        input.kind !== "expense" &&
        input.kind !== "balance") ||
      !isSafeInt(input.amount) ||
      input.amount < minAmount ||
      input.amount > Number.MAX_SAFE_INTEGER ||
      !isSafeInt(input.revision) ||
      input.revision < 0
    ) {
      throw new StoreValidationError("Khoản thu chi không hợp lệ.");
    }

    const { data, error } = await this.client.rpc("append_fund_entry", {
      p_kind: input.kind,
      p_amount: input.amount,
      p_reason: reason,
      p_expected_revision: input.revision,
      p_admin_user_id: toNullableUuid(adminUserId),
    });

    if (error) {
      if (isPostgrestConflict(error)) {
        const current = await this.getTeamFund();
        throw mapPostgrestError(error, { revision: current.revision });
      }
      throw mapPostgrestError(error);
    }

    const row = (Array.isArray(data) ? data[0] : data) as
      | FundEntryRow
      | undefined;
    if (!row) {
      throw new Error("append_fund_entry returned no row.");
    }

    return {
      balance: Number(row.balance_after),
      revision: Number(row.revision),
      updatedAt: row.created_at,
    };
  }

  private async hydrateMatchesByRows(matchRows: MatchRow[]): Promise<Match[]> {
    if (matchRows.length === 0) return [];
    const matchIds = matchRows.map((m) => m.id);
    const [playerRows, standingRows] = await Promise.all([
      fetchAllRows<MatchPlayerRow>((from, to) =>
        this.client
          .from("match_players")
          .select(
            "match_id, slot_order, participant_ref, player_id, display_name, team, role, champion, portrait, kills, deaths, assists, opponent_name, grade, matchup, delta, score_parts, stats, utility, loadout",
          )
          .in("match_id", matchIds)
          .order("match_id", { ascending: true })
          .order("slot_order", { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<SessionStandingRow>((from, to) =>
        this.client
          .from("session_standings")
          .select(
            "match_id, position, rank, participant_ref, player_id, display_name, rank_before, initial_score, score_before, score, games, pending, rank_delta, form",
          )
          .in("match_id", matchIds)
          .order("match_id", { ascending: true })
          .order("position", { ascending: true })
          .range(from, to),
      ),
    ]);

    return hydrateMatches(matchRows, playerRows, standingRows);
  }

  async listMatches(): Promise<Match[]> {
    const matchRows = await fetchAllRows<MatchRow>((from, to) =>
      this.client
        .from("matches")
        .select(
          "id, seq, match_date, result, winner, duration_sec, game_version, scoring_rule, session_standings, kills_blue, kills_red, mvp_ref, ace_ref, bans, objectives",
        )
        .order("seq", { ascending: true })
        .range(from, to),
    );
    return this.hydrateMatchesByRows(matchRows);
  }

  async getMatchById(id: string): Promise<Match | null> {
    const { data, error } = await this.client
      .from("matches")
      .select(
        "id, seq, match_date, result, winner, duration_sec, game_version, scoring_rule, session_standings, kills_blue, kills_red, mvp_ref, ace_ref, bans, objectives",
      )
      .eq("id", id)
      .maybeSingle();

    if (error) throw mapPostgrestError(error);
    if (!data) return null;

    const hydrated = await this.hydrateMatchesByRows([data as MatchRow]);
    return hydrated[0] ?? null;
  }

  async listMatchesByDate(date: string): Promise<Match[]> {
    const { data, error } = await this.client
      .from("matches")
      .select(
        "id, seq, match_date, result, winner, duration_sec, game_version, scoring_rule, session_standings, kills_blue, kills_red, mvp_ref, ace_ref, bans, objectives",
      )
      .eq("match_date", date)
      .order("seq", { ascending: true });

    if (error) throw mapPostgrestError(error);
    return this.hydrateMatchesByRows((data as MatchRow[]) ?? []);
  }

  async getLatestStandings(): Promise<LatestStandingsSnapshot | null> {
    const { data: latestMatch, error: matchErr } = await this.client
      .from("matches")
      .select("id, match_date")
      .eq("session_standings", true)
      .order("seq", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (matchErr) throw mapPostgrestError(matchErr);
    if (!latestMatch) return null;

    const { data: standingRows, error: standingErr } = await this.client
      .from("session_standings")
      .select(
        "match_id, position, rank, participant_ref, player_id, display_name, rank_before, initial_score, score_before, score, games, pending, rank_delta, form",
      )
      .eq("match_id", latestMatch.id)
      .order("position", { ascending: true });

    if (standingErr) throw mapPostgrestError(standingErr);
    const rows = (standingRows as SessionStandingRow[]) ?? [];
    if (rows.length === 0) return null;

    const standings: SessionStanding[] = rows.map((s) => ({
      id: s.participant_ref,
      ...(s.player_id ? { playerId: s.player_id } : {}),
      name: s.display_name,
      rank: s.rank,
      rankBefore: s.rank_before,
      initial: s.initial_score,
      scoreBefore: s.score_before,
      score: s.score,
      games: s.games,
      pending: Boolean(s.pending),
      delta: s.rank_delta,
      form: s.form ?? [],
    }));

    return {
      date: latestMatch.match_date as string,
      matchId: latestMatch.id as string,
      standings,
    };
  }

  async listSessionReviews(): Promise<Record<string, SessionReview>> {
    const { data, error } = await this.client
      .from("session_reviews")
      .select(
        "session_date, basis, overview, item_source, reviewed_matches, players, updated_at",
      )
      .order("session_date", { ascending: true });

    if (error) throw mapPostgrestError(error);
    const result: Record<string, SessionReview> = {};
    for (const row of (data as SessionReviewRow[]) ?? []) {
      result[row.session_date] = hydrateSessionReview(row);
    }
    return result;
  }

  async getSessionReview(date: string): Promise<SessionReview | null> {
    const { data, error } = await this.client
      .from("session_reviews")
      .select(
        "session_date, basis, overview, item_source, reviewed_matches, players, updated_at",
      )
      .eq("session_date", date)
      .maybeSingle();

    if (error) throw mapPostgrestError(error);
    if (!data) return null;
    return hydrateSessionReview(data as SessionReviewRow);
  }

  async upsertMatches(matches: Match[]): Promise<{ importedCount: number }> {
    if (matches.length === 0) {
      return { importedCount: 0 };
    }

    const nowIso = new Date().toISOString();
    const serialized = matches.map((match, idx) =>
      serializeMatchForDb(match, match.seq ?? idx + 1),
    );

    const { error: matchesErr } = await this.client.from("matches").upsert(
      serialized.map((s) => ({ ...s.matchRow, updated_at: nowIso })),
      { onConflict: "id" },
    );
    if (matchesErr) throw mapPostgrestError(matchesErr);

    const allPlayerRows = serialized.flatMap((s) => s.playerRows);
    if (allPlayerRows.length > 0) {
      const { error: playersErr } = await this.client
        .from("match_players")
        .upsert(allPlayerRows, { onConflict: "match_id,slot_order" });
      if (playersErr) throw mapPostgrestError(playersErr);
    }

    // Trim any stale slots and replace standings cleanly per match using exact eq(match_id)
    for (const { matchRow, playerRows, standingRows } of serialized) {
      const { error: trimPlayersErr } = await this.client
        .from("match_players")
        .delete()
        .eq("match_id", matchRow.id)
        .gte("slot_order", playerRows.length);
      if (trimPlayersErr) throw mapPostgrestError(trimPlayersErr);

      const { error: clearStandingsErr } = await this.client
        .from("session_standings")
        .delete()
        .eq("match_id", matchRow.id);
      if (clearStandingsErr) throw mapPostgrestError(clearStandingsErr);

      if (standingRows.length > 0) {
        const { error: standingsErr } = await this.client
          .from("session_standings")
          .upsert(standingRows, { onConflict: "match_id,participant_ref" });
        if (standingsErr) throw mapPostgrestError(standingsErr);
      }
    }

    return { importedCount: matches.length };
  }

  async upsertSessionReviews(
    reviews: SessionReview[],
  ): Promise<{ importedCount: number }> {
    if (reviews.length === 0) {
      return { importedCount: 0 };
    }

    const nowIso = new Date().toISOString();
    const rows = reviews.map((review) => ({
      ...serializeSessionReviewForDb(review),
      updated_at: nowIso,
    }));

    const { error } = await this.client
      .from("session_reviews")
      .upsert(rows, { onConflict: "session_date" });

    if (error) throw mapPostgrestError(error);
    return { importedCount: reviews.length };
  }

  async checkHealth(): Promise<HealthCheckResult> {
    const startedAt = performance.now();
    try {
      const { error } = await this.client
        .from("roster_meta")
        .select("revision")
        .limit(1);
      const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
      return { ok: !error, latencyMs };
    } catch {
      const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
      return { ok: false, latencyMs };
    }
  }

  private async getRosterRevision(): Promise<number> {
    const { data, error } = await this.client
      .from("roster_meta")
      .select("revision")
      .eq("id", 1)
      .maybeSingle();
    if (error) throw mapPostgrestError(error);
    return data ? Number(data.revision) : 0;
  }

  private async planLineups(
    lineups: SeedDailyLineupRecord[],
  ): Promise<SeedDailyLineupRecord[]> {
    if (lineups.length === 0) return [];
    const { data, error } = await this.client
      .from("daily_lineups")
      .select("match_date, revision")
      .in(
        "match_date",
        lineups.map((lineup) => lineup.matchDate),
      );
    if (error) throw mapPostgrestError(error);
    const stored = (data ?? []) as Pick<DailyLineupRow, "match_date" | "revision">[];
    return selectNewerLineups(
      new Map(stored.map((row) => [row.match_date, Number(row.revision)])),
      lineups,
    );
  }

  private async planFundEntries(
    entries: SeedFundEntryRecord[],
  ): Promise<SeedFundEntryRecord[]> {
    if (entries.length === 0) return [];
    const { entries: stored = [] } = await this.getTeamFund({
      includeHistory: true,
    });
    return selectMissingFundEntries(stored, entries);
  }

  /**
   * Idempotently seeds mutable entities (roster + revision, historical daily
   * lineups, and optional append-only fund entries) for the one-time legacy
   * seed CLI and real-Supabase smoke checks. Data that changed since an earlier
   * seed is kept, see `seed-plan.ts`.
   */
  async seedMutableData(
    input: SeedMutableDataInput,
  ): Promise<SeedMutableDataResult> {
    let playersCount = 0;
    let accountsCount = 0;
    let unassignedCount = 0;
    let rosterRevision: number | null = null;
    let lineupsCount = 0;
    let fundEntriesCount = 0;

    // Plan every write first, so that a refused Team Fund leaves the database untouched.
    const storedRevision = input.roster ? await this.getRosterRevision() : null;
    const rosterSkipped =
      input.roster !== undefined &&
      isRosterSeeded(storedRevision ?? 0, input.roster.revision);
    const roster = rosterSkipped ? undefined : input.roster;
    const lineups = await this.planLineups(input.dailyLineups ?? []);
    const fundEntries = await this.planFundEntries(input.fundEntries ?? []);
    rosterRevision = storedRevision;

    if (roster) {
      const nowIso = new Date().toISOString();
      const playerRows = roster.members.map((member, index) => {
        const tag = (member.tag ?? "").trim().replace(/^#/, "").trim();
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

      if (playerRows.length > 0) {
        const { error: playersErr } = await this.client
          .from("players")
          .upsert(playerRows, { onConflict: "id" });
        if (playersErr) throw mapPostgrestError(playersErr);
        playersCount = playerRows.length;
      }

      const accountRows: PlayerAccountRow[] = [];
      const assignedKeys = new Set<string>();
      for (const member of roster.members) {
        member.accounts.forEach((rawAccount, position) => {
          const riotId = rawAccount.trim().normalize("NFC");
          const riotIdKey = normalizeKey(riotId);
          assignedKeys.add(riotIdKey);
          accountRows.push({
            player_id: member.id,
            riot_id: riotId,
            riot_id_key: riotIdKey,
            position,
          });
        });
      }

      // Clear existing accounts for seeded players and any conflicting riot_id_key rows
      const seededPlayerIds = roster.members.map((m) => m.id);
      if (seededPlayerIds.length > 0) {
        const { error: clearPlayerAccErr } = await this.client
          .from("player_accounts")
          .delete()
          .in("player_id", seededPlayerIds);
        if (clearPlayerAccErr) throw mapPostgrestError(clearPlayerAccErr);
      }

      for (const key of assignedKeys) {
        const { error: clearKeyErr } = await this.client
          .from("player_accounts")
          .delete()
          .eq("riot_id_key", key);
        if (clearKeyErr) throw mapPostgrestError(clearKeyErr);

        const { error: clearUnassignedErr } = await this.client
          .from("unassigned_accounts")
          .delete()
          .eq("riot_id_key", key);
        if (clearUnassignedErr) throw mapPostgrestError(clearUnassignedErr);
      }

      if (accountRows.length > 0) {
        const { error: insertAccErr } = await this.client
          .from("player_accounts")
          .insert(accountRows);
        if (insertAccErr) throw mapPostgrestError(insertAccErr);
        accountsCount = accountRows.length;
      }

      const unassignedRows = roster.unassigned
        .map((rawAccount) => {
          const riotId = rawAccount.trim().normalize("NFC");
          return {
            riot_id_key: normalizeKey(riotId),
            riot_id: riotId,
          };
        })
        .filter((row) => !assignedKeys.has(row.riot_id_key));

      if (unassignedRows.length > 0) {
        const { error: unassignedErr } = await this.client
          .from("unassigned_accounts")
          .upsert(unassignedRows, { onConflict: "riot_id_key" });
        if (unassignedErr) throw mapPostgrestError(unassignedErr);
        unassignedCount = unassignedRows.length;
      }

      const targetRev = Math.max(storedRevision ?? 0, roster.revision);
      const { error: metaUpsertErr } = await this.client
        .from("roster_meta")
        .upsert(
          { id: 1, revision: targetRev, updated_at: nowIso },
          { onConflict: "id" },
        );
      if (metaUpsertErr) throw mapPostgrestError(metaUpsertErr);
      rosterRevision = targetRev;
    }

    if (lineups.length > 0) {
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
      const { error: lineupErr } = await this.client
        .from("daily_lineups")
        .upsert(rows, { onConflict: "match_date" });
      if (lineupErr) throw mapPostgrestError(lineupErr);
      lineupsCount = rows.length;
    }

    if (fundEntries.length > 0) {
      const ordered = [...fundEntries].sort(
        (a, b) => a.revision - b.revision,
      );
      const rows = ordered.map((entry) => ({
        revision: entry.revision,
        kind: entry.kind,
        amount: entry.amount,
        delta: entry.delta,
        balance_after: entry.balanceAfter,
        reason: entry.reason,
        created_at: entry.createdAt,
      }));
      const { error: fundErr } = await this.client
        .from("fund_entries")
        .insert(rows);
      if (fundErr) throw mapPostgrestError(fundErr);
      fundEntriesCount = rows.length;
    }

    return {
      playersCount,
      accountsCount,
      unassignedCount,
      rosterRevision,
      rosterSkipped,
      lineupsCount,
      fundEntriesCount,
    };
  }
}
