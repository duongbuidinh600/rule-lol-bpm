import { MemoryStore, type MemoryStoreOptions } from "@/lib/adapters/memory-store";
import type {
  FunctionName,
  SmokeProject,
  TableAction,
  TableName,
} from "@/lib/cli/smoke/project";
import type { PostgrestLikeError } from "@/lib/adapters/supabase-mappers";

/** MemoryStore that remembers which dates have a Daily Lineup. */
export class FakeStore extends MemoryStore {
  readonly lineupDates: Set<string>;

  constructor(options: MemoryStoreOptions = {}) {
    super(options);
    this.lineupDates = new Set(Object.keys(options.lineups ?? {}));
  }

  override async upsertDailyLineup(
    ...args: Parameters<MemoryStore["upsertDailyLineup"]>
  ) {
    const lineup = await super.upsertDailyLineup(...args);
    this.lineupDates.add(args[0].date);
    return lineup;
  }

  override async seedMutableData(
    ...args: Parameters<MemoryStore["seedMutableData"]>
  ) {
    const result = await super.seedMutableData(...args);
    for (const lineup of args[0].dailyLineups ?? []) {
      this.lineupDates.add(lineup.matchDate);
    }
    return result;
  }
}

const denied = (object: string): PostgrestLikeError => ({
  code: "42501",
  message: `permission denied for ${object}`,
});

/** A correctly set up project, in memory. Tests break the part they are about. */
export class FakeProject implements SmokeProject {
  store = new FakeStore();
  signUpDisabled = true;
  /** What the public key gets back; a missing entry means "refused". */
  anonAnswers = new Map<string, PostgrestLikeError | null>();
  tableErrors = new Map<TableName, PostgrestLikeError>();

  async tableError(table: TableName) {
    return this.tableErrors.get(table) ?? null;
  }

  async anonAccess(table: TableName, action: TableAction) {
    const answer = this.anonAnswers.get(`${table} ${action}`);
    return answer === undefined ? denied(`table ${table}`) : answer;
  }

  async anonCall(fn: FunctionName) {
    const answer = this.anonAnswers.get(fn);
    return answer === undefined ? denied(`function ${fn}`) : answer;
  }

  async listLineupDates() {
    return [...this.store.lineupDates].sort();
  }

  async authSettings() {
    return { disable_signup: this.signUpDisabled };
  }

  async deleteFundEntries(reason: string) {
    const { entries = [], ...fund } = await this.store.getTeamFund({
      includeHistory: true,
    });
    const kept = entries.filter((entry) => entry.reason !== reason);
    await this.rebuild({ fund: { ...fund, entries: kept } });
  }

  async deleteDailyLineup(date: string) {
    this.store.lineupDates.delete(date);
    await this.rebuild({});
  }

  async reopenRosterSeed() {
    const roster = await this.store.getRoster();
    await this.rebuild({ roster: { ...roster, revision: 0 } });
  }

  /** MemoryStore cannot delete or lower a revision, so this copies it with the change. */
  private async rebuild(changes: MemoryStoreOptions) {
    const lineups = await Promise.all(
      [...this.store.lineupDates].map((date) => this.store.getDailyLineup(date)),
    );
    const Store = this.store.constructor as typeof FakeStore;
    this.store = new Store({
      roster: await this.store.getRoster(),
      fund: await this.store.getTeamFund({ includeHistory: true }),
      lineups: Object.fromEntries(lineups.map((lineup) => [lineup!.date!, lineup!])),
      matches: await this.store.listMatches(),
      reviews: await this.store.listSessionReviews(),
      ...changes,
    });
  }
}
