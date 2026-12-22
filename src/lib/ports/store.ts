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

export interface ReplaceMatchesOptions {
  /** Lets the import drop stored Matches that are no longer in the ledger. */
  allowRemoval?: boolean;
}

export interface ReplaceMatchesResult {
  importedCount: number;
  removedIds: string[];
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

  listMatches(): Promise<Match[]>;
  getMatchById(id: string): Promise<Match | null>;
  listMatchesByDate(date: string): Promise<Match[]>;
  getLatestStandings(): Promise<LatestStandingsSnapshot | null>;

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
  upsertSessionReviews(
    reviews: SessionReview[],
  ): Promise<{ importedCount: number }>;

  checkHealth(): Promise<HealthCheckResult>;
}
