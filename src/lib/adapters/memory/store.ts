import { todayInVietnam } from "@/lib/domain/time";
import type {
  DailyLineup,
  FundEntry,
  LineupMode,
  Match,
  Member,
  MatchPlayer,
  Roster,
  SessionReview,
  TeamFundState,
} from "@/lib/domain/types";
import {
  normalizeKey,
  validateDailyLineupInput,
  validateFundEntryInput,
  validateMemberEditInput,
} from "@/lib/domain/validators";
import { StoreConflictError, StoreValidationError } from "@/lib/ports/errors";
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
import {
  assertOpenSession,
  assertSessionMatch,
  assertUniqueMatches,
  selectRemovedMatchIds,
} from "../history-plan";
import {
  isRosterSeeded,
  selectMissingFundEntries,
  selectNewerLineups,
} from "../seed-plan";
import type {
  SeedMutableDataInput,
  SeedMutableDataResult,
  SeedDailyLineupRecord,
  SeedFundEntryRecord,
} from "@/lib/ports/seed";
import type { SeedableStore } from "@/lib/ports/seed";

interface StoredLineup {
  balance?: DailyLineup["balance"];
  date: string;
  blueMemberIds: string[];
  redMemberIds: string[];
  mode: LineupMode;
  blueSlots: number[] | null;
  revision: number;
  updatedAt: string;
  updatedBy?: string | null;
}

export interface MemoryStoreOptions {
  roster?: Roster;
  lineups?: Record<string, DailyLineup>;
  fund?: TeamFundState;
  matches?: Match[];
  reviews?: Record<string, SessionReview>;
  healthy?: boolean;
  now?: () => Date;
}

function withoutDetail(player: MatchPlayer): MatchPlayer {
  const { stats, loadout, utility, scoreParts, ...rest } = player;
  return rest;
}

export class MemoryStore implements SeedableStore {
  private roster: Roster;
  private lineups: Map<string, StoredLineup>;
  private fundEntries: FundEntry[];
  private matches: Match[];
  private historyWrites = 0;
  private ledgerEntries = new Map<string, string>();
  private reviews: Map<string, SessionReview>;
  private healthy: boolean;
  private now: () => Date;

  constructor(options: MemoryStoreOptions = {}) {
    this.roster = options.roster
      ? structuredClone(options.roster)
      : { revision: 0, members: [], unassigned: [] };
    this.lineups = initialLineups(options.lineups);
    this.fundEntries = initialFundEntries(options.fund);
    this.matches = options.matches
      ? structuredClone(options.matches).map((match, idx) => ({
          ...match,
          seq: match.seq ?? idx + 1,
        }))
      : [];
    this.reviews = new Map();
    if (options.reviews) {
      for (const [date, review] of Object.entries(options.reviews)) {
        this.reviews.set(date, structuredClone(review));
      }
    }
    this.healthy = options.healthy ?? true;
    this.now = options.now ?? (() => new Date());
  }

  setHealthy(healthy: boolean): void {
    this.healthy = healthy;
  }

  async getRoster(): Promise<Roster> {
    return structuredClone(this.roster);
  }

  async updateMemberProfile(
    input: UpdateMemberProfileInput,
    _adminUserId: string,
  ): Promise<Roster> {
    const validated = validateMemberEditInput(input, this.roster);
    if (!validated.ok) {
      if (validated.kind === "conflict") {
        throw new StoreConflictError(validated.error, {
          roster: structuredClone(this.roster),
          revision: this.roster.revision,
        });
      }
      throw new StoreValidationError(validated.error);
    }

    const { id, tag, accounts, hasEstimatedRank, estimatedRank } =
      validated.data;
    const member = this.roster.members.find((m) => m.id === id)!;
    const nextKeys = new Set(accounts.map(normalizeKey));
    const unassigned = unassignedAfterEdit(
      this.roster.unassigned,
      member.accounts,
      nextKeys,
    );

    const edited: Member = { ...member, tag, accounts };
    if (hasEstimatedRank) {
      if (estimatedRank === null) delete edited.estimatedRank;
      else edited.estimatedRank = estimatedRank;
    }
    this.roster = {
      ...this.roster,
      revision: this.roster.revision + 1,
      unassigned,
      members: this.roster.members.map((other) => {
        if (other.id === id) return edited;
        // An archived Member gives up a Riot ID that now belongs to an active one.
        if (!other.archived) return other;
        return {
          ...other,
          accounts: other.accounts.filter(
            (acc) => !nextKeys.has(normalizeKey(acc)),
          ),
        };
      }),
    };
    return structuredClone(this.roster);
  }

  private resolveLineup(stored: StoredLineup): DailyLineup {
    const namesById = new Map(this.roster.members.map((m) => [m.id, m.name]));
    return {
      ...(stored.balance && { balance: structuredClone(stored.balance) }),
      date: stored.date,
      blue: stored.blueMemberIds.map((id) => namesById.get(id) ?? id),
      red: stored.redMemberIds.map((id) => namesById.get(id) ?? id),
      memberIds: [...stored.blueMemberIds, ...stored.redMemberIds],
      mode: stored.mode,
      blueSlots: stored.blueSlots ? [...stored.blueSlots] : null,
      revision: stored.revision,
      updatedAt: stored.updatedAt,
    };
  }

  async getDailyLineup(date: string): Promise<DailyLineup | null> {
    const stored = this.lineups.get(date);
    return stored ? this.resolveLineup(stored) : null;
  }

  async upsertDailyLineup(
    input: UpsertDailyLineupInput,
    adminUserId: string,
    todayDate?: string,
  ): Promise<DailyLineup> {
    const today = todayDate ?? todayInVietnam(this.now());
    const validated = validateDailyLineupInput(input, this.roster, today);
    if (!validated.ok) {
      throw new StoreValidationError(validated.error);
    }

    const current = this.lineups.get(today);
    const currentRevision = current?.revision ?? 0;
    if (validated.data.revision !== currentRevision) {
      throw new StoreConflictError(
        "Đội hình đã thay đổi. Hãy xem bản đã chốt trước khi cập nhật.",
        { revision: currentRevision },
      );
    }

    const next: StoredLineup = {
      balance: structuredClone(input.balance),
      date: today,
      blueMemberIds: [...validated.data.blue],
      redMemberIds: [...validated.data.red],
      mode: validated.data.mode,
      blueSlots: validated.data.blueSlots
        ? [...validated.data.blueSlots]
        : null,
      revision: currentRevision + 1,
      updatedAt: this.now().toISOString(),
      updatedBy: adminUserId,
    };
    this.lineups.set(today, next);
    return this.resolveLineup(next);
  }

  /*
   * Writes read the current state through synchronous helpers. An await between the read,
   * the revision check, and the write would let two calls pass the same check.
   */
  private currentFund(): TeamFundState {
    const latest = this.fundEntries[0];
    return latest
      ? {
          balance: latest.balance,
          revision: latest.revision,
          updatedAt: latest.updatedAt,
        }
      : { balance: null, revision: 0, updatedAt: null };
  }

  private orderedMatches(): Match[] {
    return [...this.matches].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  }

  async getTeamFund(
    options: { includeHistory?: boolean } = {},
  ): Promise<TeamFundState> {
    const base = this.currentFund();

    if (options.includeHistory) {
      return {
        ...base,
        entries: structuredClone(this.fundEntries),
      };
    }
    return base;
  }

  async appendFundEntry(
    input: AppendFundEntryInput,
    adminUserId: string,
  ): Promise<TeamFundState> {
    const current = this.currentFund();
    const validated = validateFundEntryInput(input, current);
    if (!validated.ok) {
      if (validated.kind === "conflict") {
        throw new StoreConflictError(validated.error, {
          revision: current.revision,
        });
      }
      throw new StoreValidationError(validated.error);
    }

    const updatedAt = this.now().toISOString();
    const nextRevision = current.revision + 1;
    const entry: FundEntry = {
      id: `fund-${nextRevision}`,
      revision: nextRevision,
      kind: validated.data.kind,
      amount: validated.data.amount,
      delta: validated.data.delta,
      balance: validated.data.balance,
      reason: validated.data.reason,
      updatedAt,
      createdBy: adminUserId,
    };
    this.fundEntries.unshift(entry);
    return {
      balance: entry.balance,
      revision: entry.revision,
      updatedAt: entry.updatedAt,
    };
  }

  async listMatches(options: ListMatchesOptions = {}): Promise<Match[]> {
    const matches = structuredClone(this.orderedMatches());
    if (options.playerDetail ?? true) return matches;
    return matches.map((match) => ({
      ...match,
      players: match.players.map(withoutDetail),
    }));
  }

  async getLastMatch(): Promise<Match | null> {
    const last = this.orderedMatches().at(-1);
    return last
      ? structuredClone({ ...last, players: last.players.map(withoutDetail) })
      : null;
  }

  async getMatchById(id: string): Promise<Match | null> {
    const found = this.matches.find((m) => m.id === id);
    return found ? structuredClone(found) : null;
  }

  async listMatchesByDate(date: string): Promise<Match[]> {
    return structuredClone(
      this.matches
        .filter((m) => m.date === date)
        .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)),
    );
  }

  async getLatestStandings(beforeDate?: string): Promise<LatestStandingsSnapshot | null> {
    const latest = this.orderedMatches()
      .reverse()
      .find((m) => m.standings.length > 0 && (!beforeDate || m.date < beforeDate));
    if (!latest) return null;
    return {
      date: latest.date,
      matchId: latest.id,
      standings: structuredClone(latest.standings),
    };
  }

  async listSessionReviews(): Promise<Record<string, SessionReview>> {
    const result: Record<string, SessionReview> = {};
    for (const [date, review] of this.reviews.entries()) {
      result[date] = structuredClone(review);
    }
    return result;
  }

  async getSessionReview(date: string): Promise<SessionReview | null> {
    const found = this.reviews.get(date);
    return found ? structuredClone(found) : null;
  }

  async replaceMatches(
    matches: Match[],
    options: ReplaceMatchesOptions = {},
  ): Promise<ReplaceMatchesResult> {
    assertUniqueMatches(matches);
    const removedIds = selectRemovedMatchIds(
      this.orderedMatches().map((match) => match.id),
      matches,
      Boolean(options.allowRemoval),
    );
    this.matches = structuredClone(matches).map((match, idx) => ({
      ...match,
      seq: match.seq ?? idx + 1,
    }));
    this.historyWrites += 1;
    this.ledgerEntries = new Map();
    return { importedCount: matches.length, removedIds };
  }

  async getHistoryVersion(): Promise<string> {
    return this.matches.length === 0 ? "" : String(this.historyWrites);
  }

  async listLedgerEntries(): Promise<StoredLedgerEntry[]> {
    return this.orderedMatches().flatMap(({ id }) => {
      const entry = this.ledgerEntries.get(id);
      return entry === undefined ? [] : [{ matchId: id, entry }];
    });
  }

  private async assertHistoryVersion(expected: string): Promise<void> {
    if (expected !== (await this.getHistoryVersion())) {
      throw new StoreConflictError("The Match history changed in the meantime.");
    }
  }

  async removeSessionMatch(id: string, expectedVersion: string): Promise<void> {
    await this.assertHistoryVersion(expectedVersion);
    const removed = this.matches.find((match) => match.id === id);
    if (!removed) throw new StoreValidationError(`${id} is not stored.`);
    assertOpenSession(this.matches, removed);
    this.matches = this.matches.filter((match) => match !== removed);
    this.ledgerEntries = new Map([...this.ledgerEntries].filter(([key]) => key !== id));
    this.historyWrites += 1;
  }

  async saveSessionMatch(
    match: Match,
    { ledgerEntry, expectedVersion }: SaveSessionMatchOptions,
  ): Promise<void> {
    await this.assertHistoryVersion(expectedVersion);
    assertSessionMatch(this.matches, match, ledgerEntry);
    this.matches = [
      ...this.matches.filter((stored) => stored.id !== match.id),
      structuredClone(match),
    ];
    this.ledgerEntries = new Map(this.ledgerEntries).set(match.id, ledgerEntry);
    this.historyWrites += 1;
  }

  async upsertSessionReviews(
    reviews: SessionReview[],
  ): Promise<{ importedCount: number }> {
    for (const review of reviews) {
      this.reviews.set(review.date, structuredClone(review));
    }
    return { importedCount: reviews.length };
  }

  async checkHealth(): Promise<HealthCheckResult> {
    return { ok: this.healthy, latencyMs: 1 };
  }

  async seedMutableData(
    input: SeedMutableDataInput,
  ): Promise<SeedMutableDataResult> {
    const rosterSkipped =
      input.roster !== undefined &&
      isRosterSeeded(this.roster.revision, input.roster.revision);
    const roster = rosterSkipped ? undefined : input.roster;
    const lineups = selectNewerLineups(
      new Map([...this.lineups.values()].map((l) => [l.date, l.revision])),
      input.dailyLineups ?? [],
    );
    const fundEntries = selectMissingFundEntries(
      this.fundEntries,
      input.fundEntries ?? [],
    );
    const storedRevision = input.roster ? this.roster.revision : null;

    const seeded = roster
      ? this.seedRoster(roster)
      : {
          playersCount: 0,
          accountsCount: 0,
          unassignedCount: 0,
          rosterRevision: storedRevision,
        };
    this.seedLineups(lineups);
    this.seedFundEntries(fundEntries);

    return {
      ...seeded,
      rosterSkipped,
      lineupsCount: lineups.length,
      fundEntriesCount: fundEntries.length,
    };
  }

  private seedRoster(source: Roster) {
    const roster = {
      ...structuredClone(source),
      revision: Math.max(this.roster.revision, source.revision),
    };
    this.roster = roster;
    return {
      playersCount: roster.members.length,
      accountsCount: roster.members.reduce(
        (sum, m) => sum + m.accounts.length,
        0,
      ),
      unassignedCount: roster.unassigned.length,
      rosterRevision: roster.revision,
    };
  }

  private seedLineups(lineups: SeedDailyLineupRecord[]): void {
    for (const lineup of lineups) {
      const slots = lineup.mode === "custom" ? null : lineup.blueSlots;
      this.lineups.set(lineup.matchDate, {
        date: lineup.matchDate,
        blueMemberIds: [...lineup.blueMemberIds],
        redMemberIds: [...lineup.redMemberIds],
        mode: lineup.mode,
        blueSlots: slots ? [...slots] : null,
        revision: Math.max(1, lineup.revision),
        updatedAt: lineup.updatedAt ?? this.now().toISOString(),
      });
    }
  }

  private seedFundEntries(entries: SeedFundEntryRecord[]): void {
    if (entries.length === 0) return;
    const added = entries.map((entry): FundEntry => ({
      id: `fund-${entry.revision}`,
      revision: entry.revision,
      kind: entry.kind,
      amount: entry.amount,
      delta: entry.delta,
      balance: entry.balanceAfter,
      reason: entry.reason,
      updatedAt: entry.createdAt,
    }));
    this.fundEntries = [
      ...new Map(
        [...this.fundEntries, ...added].map((e) => [e.revision, e]),
      ).values(),
    ].sort((a, b) => b.revision - a.revision);
  }
}function initialLineups(
  lineups: MemoryStoreOptions["lineups"] = {},
): Map<string, StoredLineup> {
  return new Map(
    Object.entries(lineups).map(([date, lineup]) => [
      date,
      {
        date,
        balance: structuredClone(lineup.balance),
        blueMemberIds: lineup.memberIds.slice(0, 5),
        redMemberIds: lineup.memberIds.slice(5, 10),
        mode: lineup.mode,
        blueSlots: lineup.blueSlots ? [...lineup.blueSlots] : null,
        revision: lineup.revision,
        updatedAt: lineup.updatedAt ?? new Date().toISOString(),
      },
    ]),
  );
}

/** The stored entries, or one opening entry for a balance without history. */
function initialFundEntries(fund: MemoryStoreOptions["fund"]): FundEntry[] {
  if (fund?.entries) {
    return structuredClone(fund.entries).sort(
      (a, b) => b.revision - a.revision,
    );
  }
  if (!fund || fund.revision <= 0 || fund.balance === null) return [];
  return [
    {
      revision: fund.revision,
      delta: null,
      balance: fund.balance,
      reason: "Số dư đầu kỳ",
      updatedAt: fund.updatedAt ?? new Date().toISOString(),
    },
  ];
}

/** The unassigned Riot IDs after an edit, including those the Member gave up. */
function unassignedAfterEdit(
  unassigned: string[],
  previousAccounts: string[],
  nextKeys: ReadonlySet<string>,
): string[] {
  const pending = new Map(
    [...unassigned, ...previousAccounts]
      .map((account) => [normalizeKey(account), account] as const)
      .filter(([key]) => !nextKeys.has(key)),
  );
  return [...pending.values()];
}


