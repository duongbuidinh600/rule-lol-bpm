import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  DailyLineup,
  Match,
  Roster,
  SessionReview,
  TeamFundState,
} from "@/lib/domain/types";
import type {
  AppendFundEntryInput,
  HealthCheckResult,
  LatestStandingsSnapshot,
  ListMatchesOptions,
  ReplaceMatchesOptions,
  ReplaceMatchesResult,
  SaveSessionMatchOptions,
  StoredLedgerEntry,
  UpdateMemberProfileInput,
  UpsertDailyLineupInput,
} from "@/lib/ports/store";
import type {
  SeedableStore,
  SeedMutableDataInput,
  SeedMutableDataResult,
} from "@/lib/ports/seed";
import { appendFundEntry, getTeamFund } from "./fund";
import { checkHealth } from "./health";
import { getDailyLineup, upsertDailyLineup } from "./lineups";
import {
  getLastMatch,
  getLatestStandings,
  getMatchById,
  listMatches,
  listMatchesByDate,
  replaceMatches,
} from "./matches";
import {
  getHistoryVersion,
  listLedgerEntries,
  removeSessionMatch,
  saveSessionMatch,
} from "./recording";
import {
  getSessionReview,
  listSessionReviews,
  upsertSessionReviews,
} from "./reviews";
import { getRoster, updateMemberProfile } from "./roster";
import { seedMutableData } from "./seed";

export { createSupabaseServiceClient } from "./query";

/**
 * Production Store adapter backed by Supabase Postgres over HTTPS via
 * `@supabase/supabase-js` and atomic Postgres RPCs (ADR 0003).
 */
export class SupabaseStore implements SeedableStore {
  constructor(private readonly client: SupabaseClient) {}

  getRoster(): Promise<Roster> {
    return getRoster(this.client);
  }

  updateMemberProfile(
    input: UpdateMemberProfileInput,
    adminUserId: string,
  ): Promise<Roster> {
    return updateMemberProfile(this.client, input, adminUserId);
  }

  getDailyLineup(date: string): Promise<DailyLineup | null> {
    return getDailyLineup(this.client, date);
  }

  upsertDailyLineup(
    input: UpsertDailyLineupInput,
    adminUserId: string,
    todayDate?: string,
  ): Promise<DailyLineup> {
    return upsertDailyLineup(this.client, input, adminUserId, todayDate);
  }

  getTeamFund(
    options: { includeHistory?: boolean } = {},
  ): Promise<TeamFundState> {
    return getTeamFund(this.client, options);
  }

  appendFundEntry(
    input: AppendFundEntryInput,
    adminUserId: string,
  ): Promise<TeamFundState> {
    return appendFundEntry(this.client, input, adminUserId);
  }

  listMatches(options: ListMatchesOptions = {}): Promise<Match[]> {
    return listMatches(this.client, options);
  }

  getLastMatch(): Promise<Match | null> {
    return getLastMatch(this.client);
  }

  getMatchById(id: string): Promise<Match | null> {
    return getMatchById(this.client, id);
  }

  listMatchesByDate(date: string): Promise<Match[]> {
    return listMatchesByDate(this.client, date);
  }

  getLatestStandings(beforeDate?: string): Promise<LatestStandingsSnapshot | null> {
    return getLatestStandings(this.client, beforeDate);
  }

  listSessionReviews(): Promise<Record<string, SessionReview>> {
    return listSessionReviews(this.client);
  }

  getSessionReview(date: string): Promise<SessionReview | null> {
    return getSessionReview(this.client, date);
  }

  replaceMatches(
    matches: Match[],
    options: ReplaceMatchesOptions = {},
  ): Promise<ReplaceMatchesResult> {
    return replaceMatches(this.client, matches, options);
  }

  getHistoryVersion(): Promise<string> {
    return getHistoryVersion(this.client);
  }

  listLedgerEntries(): Promise<StoredLedgerEntry[]> {
    return listLedgerEntries(this.client);
  }

  saveSessionMatch(match: Match, options: SaveSessionMatchOptions): Promise<void> {
    return saveSessionMatch(this.client, match, options);
  }

  removeSessionMatch(id: string, expectedVersion: string): Promise<void> {
    return removeSessionMatch(this.client, id, expectedVersion);
  }

  upsertSessionReviews(
    reviews: SessionReview[],
  ): Promise<{ importedCount: number }> {
    return upsertSessionReviews(this.client, reviews);
  }

  checkHealth(): Promise<HealthCheckResult> {
    return checkHealth(this.client);
  }

  seedMutableData(input: SeedMutableDataInput): Promise<SeedMutableDataResult> {
    return seedMutableData(this.client, input);
  }
}
