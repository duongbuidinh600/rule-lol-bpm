import { readFile } from "node:fs/promises";
import path from "node:path";
import type { SeedDailyLineupRecord } from "@/lib/adapters/supabase-mappers";
import type { Match, Roster, SessionReview } from "@/lib/domain/types";
import { prepareHistoryImport } from "../import-history";
import { prepareSeedBundle } from "../seed";

/** What `npm run seed` and `npm run import-history` write from this repository alone. */
export interface ExpectedState {
  roster: Roster;
  lineups: SeedDailyLineupRecord[];
  reviews: SessionReview[];
  matches: Match[];
  ledgerPath: string;
}

export async function loadExpectedState(cwd: string): Promise<ExpectedState> {
  const bundle = await prepareSeedBundle({ cwd, skipLocalFiles: true });
  const ledgerPath = bundle.sources.ledgerPath;
  const markdown = await readFile(path.resolve(ledgerPath), "utf8");
  return {
    roster: bundle.roster,
    lineups: bundle.dailyLineups,
    reviews: bundle.sessionReviews,
    matches: prepareHistoryImport(markdown, bundle.roster).matches,
    ledgerPath,
  };
}
