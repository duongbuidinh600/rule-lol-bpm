import type {
  FundEntryKind,
  LineupMode,
  Roster,
} from "@/lib/domain/types";
import type { Store } from "./store";

export interface SeedDailyLineupRecord {
  matchDate: string;
  blueMemberIds: string[];
  redMemberIds: string[];
  mode: LineupMode;
  blueSlots: number[] | null;
  revision: number;
  updatedAt?: string;
}

export interface SeedFundEntryRecord {
  revision: number;
  kind: FundEntryKind;
  amount: number;
  delta: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}

export interface SeedMutableDataInput {
  roster?: Roster;
  dailyLineups?: SeedDailyLineupRecord[];
  fundEntries?: SeedFundEntryRecord[];
}

export interface SeedMutableDataResult {
  playersCount: number;
  accountsCount: number;
  unassignedCount: number;
  rosterRevision: number | null;
  /** True when the stored roster was already seeded and was left unchanged. */
  rosterSkipped: boolean;
  lineupsCount: number;
  fundEntriesCount: number;
}

/** A Store that can also take the data of the old website. */
export interface SeedableStore extends Store {
  seedMutableData(input: SeedMutableDataInput): Promise<SeedMutableDataResult>;
}
