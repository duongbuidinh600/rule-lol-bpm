import { runHistoryImport } from "../import-history";
import { runSeed } from "../seed";
import type { ExpectedState } from "./expected-state";
import type { SmokeProject } from "./project";

/** The production seed and import, run against the project under test. */
export function seedAndImport(
  project: SmokeProject,
  expected: ExpectedState,
  cwd: string,
) {
  return {
    seed: () =>
      runSeed({
        store: project.store,
        cwd,
        ledgerPath: expected.ledgerPath,
        skipLocalFiles: true,
      }),
    importHistory: () =>
      runHistoryImport({ store: project.store, ledgerPath: expected.ledgerPath }),
  };
}

/** Everything the project holds. */
export async function readProject(project: SmokeProject) {
  const [roster, fund, matches, reviews, dates] = await Promise.all([
    project.store.getRoster(),
    project.store.getTeamFund({ includeHistory: true }),
    project.store.listMatches(),
    project.store.listSessionReviews(),
    project.listLineupDates(),
  ]);
  const lineups = await Promise.all(
    dates.map((date) => project.store.getDailyLineup(date)),
  );
  return { roster, fund, matches, reviews, lineups };
}
