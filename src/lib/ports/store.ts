import type {
  DailyLineup,
  FundEntryKind,
  LineupMode,
  Match,
  Roster,
  SessionReview,
  SessionStanding,
  TeamFundState,
} from "@/lib/domain/types";

export interface UpdateMemberProfileInput {
  id: string;
  revision: number;
  tag: string;
  accounts: string[];
  estimatedRank?: number | null;
}

export interface UpsertDailyLineupInput {
  balance?: DailyLineup["balance"];
  date: string;
  revision: number;
  blue: string[];
  red: string[];
  mode?: LineupMode;
  blueSlots?: number[] | null;
}

export interface AppendFundEntryInput {
  kind: FundEntryKind;
  amount: number;
  reason: string;
  revision: number;
}

export interface LatestStandingsSnapshot {
  date: string;
  matchId: string;
  standings: SessionStanding[];
}

export interface ListMatchesOptions {
  /** Defaults to true. */
  playerDetail?: boolean;
}

export interface ReplaceMatchesOptions {
  /** Lets the import drop stored Matches that are no longer in the ledger. */
  allowRemoval?: boolean;
}

export interface ReplaceMatchesResult {
  importedCount: number;
  removedIds: string[];
}

export interface StoredLedgerEntry {
  matchId: string;
  /** The `###` block of the Match, as the Markdown ledger will have it. */
  entry: string;
}

export interface SaveSessionMatchOptions {
  ledgerEntry: string;
  /** From `getHistoryVersion`, read before the history that the Match was scored with. */
  expectedVersion: string;
}

export interface HealthCheckResult {
  ok: boolean;
  latencyMs?: number;
}

/**
 * Storage seam isolating Next.js server components, Route Handlers, and MCP
 * tools from Supabase Postgres (implemented by SupabaseStore in production and
 * MemoryStore in tests).
 */
export interface Store {
  getRoster(): Promise<Roster>;
  updateMemberProfile(
    input: UpdateMemberProfileInput,
    adminUserId: string,
  ): Promise<Roster>;

  getDailyLineup(date: string): Promise<DailyLineup | null>;
  upsertDailyLineup(
    input: UpsertDailyLineupInput,
    adminUserId: string,
    todayDate?: string,
  ): Promise<DailyLineup>;

  getTeamFund(options?: { includeHistory?: boolean }): Promise<TeamFundState>;
  appendFundEntry(
    input: AppendFundEntryInput,
    adminUserId: string,
  ): Promise<TeamFundState>;

  /**
   * The full history in the order it was played. Without `playerDetail`, players carry
   * no `stats`, `loadout`, `utility`, or `scoreParts`, which are most of the bytes.
   */
  listMatches(options?: ListMatchesOptions): Promise<Match[]>;
  /** The Match played last, without player detail, or null before the first one. */
  getLastMatch(): Promise<Match | null>;
  getMatchById(id: string): Promise<Match | null>;
  listMatchesByDate(date: string): Promise<Match[]>;
  /** Last finalized Leaderboard, optionally strictly before a Vietnam date. */
  getLatestStandings(beforeDate?: string): Promise<LatestStandingsSnapshot | null>;

  listSessionReviews(): Promise<Record<string, SessionReview>>;
  getSessionReview(date: string): Promise<SessionReview | null>;

  /**
   * Makes the stored Matches equal to `matches`, which is the full history, all or
   * nothing. Dropping a stored Match needs `allowRemoval`.
   */
  replaceMatches(
    matches: Match[],
    options?: ReplaceMatchesOptions,
  ): Promise<ReplaceMatchesResult>;
  /** Changes with every write to the Match history. Empty while there is none. */
  getHistoryVersion(): Promise<string>;
  /** Entries of the Matches that are not in the Markdown ledger yet, in order played. */
  listLedgerEntries(): Promise<StoredLedgerEntry[]>;
  /**
   * Adds a Match to the open Session, or replaces the one with its ID. A Match with
   * standings closes the Session. Throws `StoreConflictError` if the history is no longer
   * at `expectedVersion`.
   */
  saveSessionMatch(match: Match, options: SaveSessionMatchOptions): Promise<void>;
  /** Removes a Match from the open Session, under the same conditions. */
  removeSessionMatch(id: string, expectedVersion: string): Promise<void>;
  upsertSessionReviews(
    reviews: SessionReview[],
  ): Promise<{ importedCount: number }>;

  checkHealth(): Promise<HealthCheckResult>;
}
