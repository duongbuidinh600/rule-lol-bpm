import { readFile } from "node:fs/promises";
import path from "node:path";
import type { SeedDailyLineupRecord } from "@/lib/ports/seed";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import type { Match, Roster, SessionReview } from "@/lib/domain/types";
import { resolveInputPath } from "../env";
import { type LegacyFundFile, parseLegacyFundEntries } from "./fund";
import { loadLocalLineups, loadPublishedLineup } from "./lineups";
import { reAttestWhatStillFits } from "./re-attestation";
import type { PreparedSeedBundle, PrepareSeedBundleOptions } from "./types";

async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

/** The first of the given file or the default ones that exists. */
function locate(
  cwd: string,
  given: string | undefined,
  defaults: string[],
): Promise<string | null> {
  return resolveInputPath(
    given === undefined ? undefined : path.resolve(cwd, given),
    defaults.map((file) => path.resolve(cwd, file)),
  );
}

async function loadRoster(
  cwd: string,
  options: PrepareSeedBundleOptions,
): Promise<{ playersPath: string; roster: Roster }> {
  const playersPath = await locate(cwd, options.playersPath, [
    "tests/fixtures/legacy-players.json",
  ]);
  if (!playersPath) {
    throw new Error(
      "Could not locate legacy players.json (checked --players and tests/fixtures/legacy-players.json).",
    );
  }
  const roster = await readJson<Roster>(playersPath);
  return { playersPath, roster };
}

/** The published lineup and the local ones; a local one wins for its date. */
async function loadLineups(
  cwd: string,
  options: PrepareSeedBundleOptions,
  localDefaults: string[],
  roster: Roster,
) {
  const lineupPath = await locate(cwd, options.lineupPath, [
    "tests/fixtures/legacy-lineup.json",
  ]);
  const published = await loadPublishedLineup(lineupPath, roster);
  const lineupsPath = await locate(cwd, options.lineupsPath, localDefaults);
  const local = await loadLocalLineups(lineupsPath, roster);
  const byDate = new Map<string, SeedDailyLineupRecord>(
    [...published, ...local.lineups].map((lineup) => [
      lineup.matchDate,
      lineup,
    ]),
  );
  return {
    lineupPath,
    lineupsPath,
    skippedLineups: local.skippedLineups,
    dailyLineups: [...byDate.values()].sort((a, b) =>
      a.matchDate.localeCompare(b.matchDate),
    ),
  };
}

/** The optional `.local/team-fund.json`. */
async function loadFund(
  cwd: string,
  options: PrepareSeedBundleOptions,
  localDefaults: string[],
) {
  const fundPath = await locate(cwd, options.fundPath, localDefaults);
  if (!fundPath) return { fundPath, fundEntries: [] };
  const raw = await readJson<LegacyFundFile>(fundPath);
  return { fundPath, fundEntries: parseLegacyFundEntries(raw) };
}

async function loadSessionReviews(
  cwd: string,
  options: PrepareSeedBundleOptions,
) {
  const reviewsPath = await locate(cwd, options.reviewsPath, [
    "tests/fixtures/legacy-reviews.json",
  ]);
  if (!reviewsPath) {
    throw new Error(
      "Could not locate legacy Session Reviews (checked --reviews and tests/fixtures/legacy-reviews.json).",
    );
  }
  const legacyHistoryPath = await locate(cwd, options.legacyHistoryPath, [
    "tests/fixtures/legacy-history.json",
  ]);
  if (!legacyHistoryPath) {
    throw new Error(
      "Could not locate legacy Match history for re-attestation.",
    );
  }
  const ledgerPath = path.resolve(
    cwd,
    options.ledgerPath ?? "lich-su-bang-xep-hang-lol.md",
  );

  const [legacyReviews, legacyHistory, ledgerMarkdown] = await Promise.all([
    readJson<Record<string, SessionReview>>(reviewsPath),
    readJson<Match[]>(legacyHistoryPath),
    readFile(ledgerPath, "utf8"),
  ]);
  return {
    reviewsPath,
    legacyHistoryPath,
    ledgerPath,
    ...reAttestWhatStillFits(
      legacyReviews,
      legacyHistory,
      parseLedgerMarkdown(ledgerMarkdown).matches,
    ),
  };
}

/**
 * Loads and validates all seed sources (legacy roster, legacy Daily Lineup,
 * re-attested Session Reviews, and optional local fund/lineups files)
 * without touching the database.
 */
export async function prepareSeedBundle(
  options: PrepareSeedBundleOptions = {},
): Promise<PreparedSeedBundle> {
  const cwd = options.cwd ?? process.cwd();
  const localDefault = (name: string): string[] =>
    options.skipLocalFiles ? [] : [`site-bxh-lol/.local/${name}`];

  const { playersPath, roster } = await loadRoster(cwd, options);
  const lineups = await loadLineups(
    cwd,
    options,
    localDefault("lineups.json"),
    roster,
  );
  const fund = await loadFund(cwd, options, localDefault("team-fund.json"));
  const reviews = await loadSessionReviews(cwd, options);

  return {
    roster,
    dailyLineups: lineups.dailyLineups,
    sessionReviews: reviews.sessionReviews,
    fundEntries: fund.fundEntries,
    sources: {
      playersPath,
      lineupPath: lineups.lineupPath,
      reviewsPath: reviews.reviewsPath,
      legacyHistoryPath: reviews.legacyHistoryPath,
      ledgerPath: reviews.ledgerPath,
      fundPath: fund.fundPath,
      lineupsPath: lineups.lineupsPath,
    },
    optionalSkipped: {
      fund: fund.fundPath === null,
      lineups: lineups.lineupsPath === null,
    },
    skippedLineups: lineups.skippedLineups,
    skippedReviews: reviews.skippedReviews,
  };
}
