import type {
  SeedDailyLineupRecord,
  SeedFundEntryRecord,
  SeedMutableDataResult,
} from "@/lib/adapters/supabase-mappers";
import type { SeedableStore } from "@/lib/adapters/supabase-store";
import type { Roster, SessionReview } from "@/lib/domain/types";

export interface PrepareSeedBundleOptions {
  cwd?: string;
  playersPath?: string;
  lineupPath?: string;
  reviewsPath?: string;
  legacyHistoryPath?: string;
  ledgerPath?: string;
  fundPath?: string;
  lineupsPath?: string;
  /** Seeds from the repository only, not from `site-bxh-lol/.local`. */
  skipLocalFiles?: boolean;
}

export interface SkippedLineup {
  date: string;
  reason: string;
}

export interface SkippedReview {
  date: string;
  reason: string;
}

export interface PreparedSeedBundle {
  roster: Roster;
  dailyLineups: SeedDailyLineupRecord[];
  sessionReviews: SessionReview[];
  fundEntries: SeedFundEntryRecord[];
  sources: {
    playersPath: string;
    lineupPath: string | null;
    reviewsPath: string;
    legacyHistoryPath: string;
    ledgerPath: string;
    fundPath: string | null;
    lineupsPath: string | null;
  };
  optionalSkipped: {
    fund: boolean;
    lineups: boolean;
  };
  /** `lineups.json` entries that could not be resolved and are not seeded. */
  skippedLineups: SkippedLineup[];
  /** Legacy Session Reviews of Sessions whose ledger was corrected since; not seeded. */
  skippedReviews: SkippedReview[];
}

export interface RunSeedOptions extends PrepareSeedBundleOptions {
  store?: SeedableStore;
  dryRun?: boolean;
}

export interface SeedRunSummary {
  dryRun: boolean;
  mutableResult: SeedMutableDataResult;
  reviewsCount: number;
  /** Dates that already had a Session Review, which the seed left as it was. */
  keptReviewDates: string[];
  bundle: PreparedSeedBundle;
}
