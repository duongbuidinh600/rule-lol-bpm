import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import type {
  SeedDailyLineupRecord,
  SeedFundEntryRecord,
  SeedMutableDataResult,
} from "@/lib/adapters/supabase-mappers";
import type { SeedableStore } from "@/lib/adapters/supabase-store";
import { sourceFingerprint } from "@/lib/domain/analysis";
import { findActiveMember } from "@/lib/domain/member-identity";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import { isValidBlueSlotPreset, LEGACY_BLUE_SLOTS } from "@/lib/domain/team-split";
import { isValidIsoDate } from "@/lib/domain/time";
import type {
  FundEntryKind,
  LineupMode,
  Match,
  Member,
  Roster,
  SessionReview,
} from "@/lib/domain/types";
import { derivePatch, getItemDataUrl } from "@/lib/riot-assets";
import { resolveInputPath } from "./env";

const DDRAGON_ITEM_URL_REGEX =
  /^https:\/\/ddragon\.leagueoflegends\.com\/cdn\/\d+\.\d+\.\d+\/img\/item\/.+\.png$/;

interface LegacyPublishedLineupFile {
  date: string;
  lineup: LegacyLineupPayload;
}

interface LegacyLineupPayload {
  blue?: string[];
  red?: string[];
  memberIds?: string[];
  mode?: LineupMode;
  blueSlots?: number[] | null;
  revision?: number;
  updatedAt?: string;
}

interface LegacyFundEntryPayload {
  revision?: number;
  kind?: FundEntryKind;
  amount?: number;
  delta?: number | null;
  balance?: number;
  reason?: string;
  updatedAt?: string;
}

interface LegacyFundFile {
  balance?: number | null;
  revision?: number;
  updatedAt?: string | null;
  entries?: LegacyFundEntryPayload[];
}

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

/** The ledger no longer holds the Matches that the legacy review was written for. */
class LedgerCorrectedError extends Error {}

function nonSrcFingerprintPayload(game: Match): string {
  return JSON.stringify([
    game.id,
    game.date,
    game.version,
    game.winner ?? null,
    game.duration ?? null,
    game.kills?.blue ?? null,
    game.kills?.red ?? null,
    game.scoringRule,
    (game.players ?? [])
      .map((p) => [
        p.id,
        p.name,
        p.team ?? null,
        p.role,
        p.champion,
        p.kills ?? null,
        p.deaths ?? null,
        p.assists ?? null,
        p.opponent ?? null,
        p.grade,
        p.delta ?? null,
        p.stats?.gold ?? null,
        p.stats?.cs ?? null,
        p.stats?.damage ?? null,
        p.stats?.vision ?? null,
        p.loadout?.items?.map((item) => item.name) ?? null,
        p.loadout?.roleItem ? p.loadout.roleItem.name : null,
      ])
      .sort((a, b) =>
        String(a[0]) < String(b[0])
          ? -1
          : String(a[0]) > String(b[0])
            ? 1
            : 0,
      ),
  ]);
}

function hasAnyBuildReview(review: SessionReview): boolean {
  for (const playerReview of Object.values(review.players ?? {})) {
    for (const matchReview of Object.values(playerReview.matches ?? {})) {
      if (matchReview.build) return true;
    }
  }
  return false;
}

/**
 * Strategy A Re-attestation for legacy Session Reviews:
 * 1. Verifies each legacy Match's sourceFingerprint matches the legacy review hash.
 * 2. Verifies every non-`src` field of the parsed Markdown Match equals the legacy Match.
 * 3. Verifies every parsed loadout item/roleItem URL points to Riot Data Dragon CDN.
 * 4. Computes and stores the all-CDN sourceFingerprint in `reviewedMatches` and
 *    populates missing `itemSource` on sessions containing build reviews (e.g. 2026-12-15).
 */
export function reAttestSessionReviews(
  legacyReviews: Record<string, SessionReview>,
  legacyHistory: Match[],
  parsedLedgerMatches: Match[],
): SessionReview[] {
  const legacyById = new Map(legacyHistory.map((m) => [m.id, m]));
  const parsedById = new Map(parsedLedgerMatches.map((m) => [m.id, m]));

  const sortedDates = Object.keys(legacyReviews).sort();
  const reAttested: SessionReview[] = [];

  for (const date of sortedDates) {
    const review = legacyReviews[date];
    const nextReviewedMatches: Record<string, string> = {};
    let sessionGameVersion = "";

    for (const [matchId, expectedLegacyHash] of Object.entries(
      review.reviewedMatches ?? {},
    )) {
      const legacyMatch = legacyById.get(matchId);
      if (!legacyMatch) {
        throw new Error(
          `Strategy A failed: legacy history missing match ${matchId} referenced by review ${date}.`,
        );
      }

      const actualLegacyHash = sourceFingerprint(legacyMatch);
      if (actualLegacyHash !== expectedLegacyHash) {
        throw new Error(
          `Strategy A failed: legacy fingerprint mismatch for ${matchId} (expected ${expectedLegacyHash}, got ${actualLegacyHash}).`,
        );
      }

      const parsedMatch = parsedById.get(matchId);
      if (!parsedMatch) {
        throw new LedgerCorrectedError(
          `Strategy A failed: parsed Markdown ledger missing match ${matchId}.`,
        );
      }

      if (
        nonSrcFingerprintPayload(legacyMatch) !==
        nonSrcFingerprintPayload(parsedMatch)
      ) {
        throw new LedgerCorrectedError(
          `Strategy A failed: non-src fields diverged between legacy history and parsed Markdown for ${matchId}.`,
        );
      }

      for (const player of parsedMatch.players) {
        for (const item of player.loadout?.items ?? []) {
          if (!item.src || !DDRAGON_ITEM_URL_REGEX.test(item.src)) {
            throw new Error(
              `Strategy A failed: non-CDN item URL "${item.src ?? ""}" in ${matchId}.`,
            );
          }
        }
        if (
          player.loadout?.roleItem &&
          (!player.loadout.roleItem.src ||
            !DDRAGON_ITEM_URL_REGEX.test(player.loadout.roleItem.src))
        ) {
          throw new Error(
            `Strategy A failed: non-CDN roleItem URL "${player.loadout.roleItem.src ?? ""}" in ${matchId}.`,
          );
        }
      }

      nextReviewedMatches[matchId] = sourceFingerprint(parsedMatch);
      if (!sessionGameVersion && parsedMatch.version) {
        sessionGameVersion = parsedMatch.version;
      }
    }

    const nextReview: SessionReview = {
      ...structuredClone(review),
      date: review.date || date,
      reviewedMatches: nextReviewedMatches,
    };

    if (!nextReview.itemSource && hasAnyBuildReview(nextReview)) {
      nextReview.itemSource = getItemDataUrl(derivePatch(sessionGameVersion));
    }

    reAttested.push(nextReview);
  }

  return reAttested;
}

/**
 * Re-attests date by date: a corrected ledger leaves out the review it no longer
 * matches, instead of stopping the seed of everything else.
 */
function reAttestWhatStillFits(
  legacyReviews: Record<string, SessionReview>,
  legacyHistory: Match[],
  parsedLedgerMatches: Match[],
): { sessionReviews: SessionReview[]; skippedReviews: SkippedReview[] } {
  const results = Object.keys(legacyReviews)
    .sort()
    .map((date) => {
      try {
        const [review] = reAttestSessionReviews(
          { [date]: legacyReviews[date] },
          legacyHistory,
          parsedLedgerMatches,
        );
        return { review };
      } catch (error) {
        if (!(error instanceof LedgerCorrectedError)) throw error;
        return { skipped: { date, reason: error.message } };
      }
    });
  return {
    sessionReviews: results.flatMap((result) => result.review ?? []),
    skippedReviews: results.flatMap((result) => result.skipped ?? []),
  };
}

async function loadLegacyReviewsFile(
  filePath: string,
): Promise<Record<string, SessionReview>> {
  const raw = await readFile(filePath, "utf8");
  if (filePath.endsWith(".json")) {
    return JSON.parse(raw) as Record<string, SessionReview>;
  }
  const sandbox: Record<string, unknown> = {};
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(raw, sandbox, { filename: filePath });
  const reviewsByDate = sandbox.BPMReviews as
    | Record<string, SessionReview>
    | undefined;
  if (reviewsByDate && typeof reviewsByDate === "object") {
    return reviewsByDate;
  }
  const single = sandbox.BPMCommentary as SessionReview | undefined;
  if (single?.date) {
    return { [single.date]: single };
  }
  throw new Error(`Unable to extract Session Reviews from ${filePath}.`);
}

async function loadLegacyHistoryFile(filePath: string): Promise<Match[]> {
  const raw = await readFile(filePath, "utf8");
  if (filePath.endsWith(".json")) {
    return JSON.parse(raw) as Match[];
  }
  const sandbox: Record<string, unknown> = {};
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(raw, sandbox, { filename: filePath });
  const games = (sandbox.BPM_HISTORY ?? sandbox.BPMHistory) as
    | Match[]
    | undefined;
  if (Array.isArray(games)) {
    return games;
  }
  throw new Error(`Unable to extract legacy Match history from ${filePath}.`);
}

function resolveMemberIdByIdentifier(identifier: string, members: Member[]): string {
  const value = identifier.trim();
  const found = findActiveMember({ id: value, name: value }, members);
  if (found) return found.id;
  throw new Error(
    `Unable to resolve active Member identifier "${identifier}" in lineup seed.`,
  );
}

export function parseLegacyLineupRecord(
  matchDate: string,
  payload: LegacyLineupPayload,
  roster: Roster,
): SeedDailyLineupRecord {
  if (!isValidIsoDate(matchDate)) {
    throw new Error(`Invalid lineup date "${matchDate}".`);
  }
  const activeMembers = roster.members.filter((m) => !m.archived);
  const activeIds = new Set(activeMembers.map((m) => m.id));

  let blueMemberIds: string[];
  let redMemberIds: string[];

  if (Array.isArray(payload.memberIds) && payload.memberIds.length === 10) {
    blueMemberIds = payload.memberIds.slice(0, 5);
    redMemberIds = payload.memberIds.slice(5, 10);
    for (const id of [...blueMemberIds, ...redMemberIds]) {
      if (!activeIds.has(id)) {
        throw new Error(
          `Lineup ${matchDate} references inactive or unknown Member ID "${id}".`,
        );
      }
    }
  } else if (
    Array.isArray(payload.blue) &&
    Array.isArray(payload.red) &&
    payload.blue.length === 5 &&
    payload.red.length === 5
  ) {
    blueMemberIds = payload.blue.map((name) =>
      resolveMemberIdByIdentifier(name, activeMembers),
    );
    redMemberIds = payload.red.map((name) =>
      resolveMemberIdByIdentifier(name, activeMembers),
    );
  } else {
    throw new Error(
      `Lineup ${matchDate} must contain 5 blue and 5 red members or 10 memberIds.`,
    );
  }

  if (new Set([...blueMemberIds, ...redMemberIds]).size !== 10) {
    throw new Error(
      `Lineup ${matchDate} must contain 10 distinct active Members.`,
    );
  }

  const mode: LineupMode = payload.mode === "custom" ? "custom" : "slots";
  let blueSlots: number[] | null = null;
  if (mode === "slots") {
    if (
      Array.isArray(payload.blueSlots) &&
      isValidBlueSlotPreset(payload.blueSlots)
    ) {
      blueSlots = [...payload.blueSlots];
    } else {
      blueSlots = [...LEGACY_BLUE_SLOTS];
    }
  }

  const revision =
    typeof payload.revision === "number" &&
    Number.isSafeInteger(payload.revision) &&
    payload.revision >= 1
      ? payload.revision
      : 1;

  return {
    matchDate,
    blueMemberIds,
    redMemberIds,
    mode,
    blueSlots,
    revision,
    ...(payload.updatedAt ? { updatedAt: payload.updatedAt } : {}),
  };
}

export function parseLegacyFundEntries(
  raw: LegacyFundFile,
): SeedFundEntryRecord[] {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid legacy Team Fund JSON structure.");
  }

  const fallbackTimestamp = raw.updatedAt || new Date().toISOString();
  let sourceEntries: LegacyFundEntryPayload[];

  if (Array.isArray(raw.entries) && raw.entries.length > 0) {
    sourceEntries = raw.entries;
  } else if (
    typeof raw.balance === "number" &&
    Number.isSafeInteger(raw.balance) &&
    raw.balance >= 0
  ) {
    sourceEntries = [
      {
        revision:
          typeof raw.revision === "number" && raw.revision >= 1
            ? raw.revision
            : 1,
        kind: "balance",
        amount: raw.balance,
        delta: null,
        balance: raw.balance,
        reason: "Số dư đầu kỳ",
        updatedAt: fallbackTimestamp,
      },
    ];
  } else {
    return [];
  }

  const normalized = sourceEntries.map((entry, idx) => {
    const balanceAfter = entry.balance;
    if (
      typeof balanceAfter !== "number" ||
      !Number.isSafeInteger(balanceAfter) ||
      balanceAfter < 0
    ) {
      throw new Error(`Invalid fund balance at entry index ${idx}.`);
    }

    const revision =
      typeof entry.revision === "number" &&
      Number.isSafeInteger(entry.revision) &&
      entry.revision >= 1
        ? entry.revision
        : idx + 1;

    const reason = (entry.reason ?? "Số dư đầu kỳ").trim().slice(0, 200);
    if (!reason) {
      throw new Error(`Missing fund entry reason at revision ${revision}.`);
    }

    let kind: FundEntryKind;
    let amount: number;
    let delta: number;

    if (
      entry.kind &&
      (entry.kind === "income" ||
        entry.kind === "expense" ||
        entry.kind === "balance") &&
      typeof entry.amount === "number" &&
      Number.isSafeInteger(entry.amount) &&
      entry.amount >= 0
    ) {
      kind = entry.kind;
      amount = entry.amount;
      delta =
        typeof entry.delta === "number" && Number.isSafeInteger(entry.delta)
          ? entry.delta
          : 0;
    } else if (
      entry.delta === null ||
      entry.delta === undefined ||
      entry.delta === 0
    ) {
      kind = "balance";
      amount = balanceAfter;
      delta = 0;
    } else if (entry.delta > 0) {
      kind = "income";
      amount = entry.delta;
      delta = entry.delta;
    } else {
      kind = "expense";
      amount = Math.abs(entry.delta);
      delta = entry.delta;
    }

    return {
      revision,
      kind,
      amount,
      delta,
      balanceAfter,
      reason,
      createdAt: entry.updatedAt || fallbackTimestamp,
    };
  });

  return normalized.sort((a, b) => a.revision - b.revision);
}

/**
 * Loads and validates all seed sources (legacy roster, legacy Daily Lineup,
 * Strategy A re-attested Session Reviews, and optional local fund/lineups files)
 * without touching the database.
 */
export async function prepareSeedBundle(
  options: PrepareSeedBundleOptions = {},
): Promise<PreparedSeedBundle> {
  const cwd = options.cwd ?? process.cwd();
  const typed = (file?: string): string | undefined =>
    file === undefined ? undefined : path.resolve(cwd, file);

  const playersPath = await resolveInputPath(typed(options.playersPath), [
    path.resolve(cwd, "site-bxh-lol/dist/players.json"),
    path.resolve(cwd, "tests/fixtures/legacy-players.json"),
  ]);
  if (!playersPath) {
    throw new Error(
      "Could not locate legacy players.json (checked --players, site-bxh-lol/dist/players.json, and tests/fixtures/legacy-players.json).",
    );
  }
  const roster = JSON.parse(await readFile(playersPath, "utf8")) as Roster;
  const localDefault = (name: string): string[] =>
    options.skipLocalFiles ? [] : [path.resolve(cwd, "site-bxh-lol/.local", name)];

  const lineupPath = await resolveInputPath(typed(options.lineupPath), [
    path.resolve(cwd, "site-bxh-lol/dist/team-lineup.json"),
    path.resolve(cwd, "tests/fixtures/legacy-lineup.json"),
  ]);

  const lineupsByDate = new Map<string, SeedDailyLineupRecord>();
  if (lineupPath) {
    const published = JSON.parse(
      await readFile(lineupPath, "utf8"),
    ) as LegacyPublishedLineupFile;
    if (published?.date && published?.lineup) {
      lineupsByDate.set(
        published.date,
        parseLegacyLineupRecord(published.date, published.lineup, roster),
      );
    }
  }

  // Optional .local/lineups.json. It is a live local file, so an old entry may name a
  // Member who has since been archived or renamed. That must not block the rest.
  const skippedLineups: SkippedLineup[] = [];
  const lineupsPath = await resolveInputPath(
    typed(options.lineupsPath),
    localDefault("lineups.json"),
  );
  if (lineupsPath) {
    const localLineups = JSON.parse(
      await readFile(lineupsPath, "utf8"),
    ) as Record<string, LegacyLineupPayload>;
    for (const [date, payload] of Object.entries(localLineups)) {
      try {
        lineupsByDate.set(
          date,
          parseLegacyLineupRecord(date, payload, roster),
        );
      } catch (error) {
        skippedLineups.push({
          date,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  // Optional .local/team-fund.json
  const fundPath = await resolveInputPath(
    typed(options.fundPath),
    localDefault("team-fund.json"),
  );
  let fundEntries: SeedFundEntryRecord[] = [];
  if (fundPath) {
    const rawFund = JSON.parse(
      await readFile(fundPath, "utf8"),
    ) as LegacyFundFile;
    fundEntries = parseLegacyFundEntries(rawFund);
  }

  const reviewsPath = await resolveInputPath(typed(options.reviewsPath), [
    path.resolve(cwd, "site-bxh-lol/dist/analysis-commentary.js"),
    path.resolve(cwd, "tests/fixtures/legacy-reviews.json"),
  ]);
  if (!reviewsPath) {
    throw new Error(
      "Could not locate legacy Session Reviews (checked --reviews, site-bxh-lol/dist/analysis-commentary.js, and tests/fixtures/legacy-reviews.json).",
    );
  }

  const legacyHistoryPath = await resolveInputPath(typed(options.legacyHistoryPath), [
    path.resolve(cwd, "tests/fixtures/legacy-history.json"),
    path.resolve(cwd, "site-bxh-lol/dist/history-data.js"),
  ]);
  if (!legacyHistoryPath) {
    throw new Error(
      "Could not locate legacy Match history for Strategy A re-attestation.",
    );
  }

  const ledgerPath = path.resolve(
    cwd,
    options.ledgerPath ?? "lich-su-bang-xep-hang-lol.md",
  );

  const [legacyReviews, legacyHistory, ledgerMarkdown] = await Promise.all([
    loadLegacyReviewsFile(reviewsPath),
    loadLegacyHistoryFile(legacyHistoryPath),
    readFile(ledgerPath, "utf8"),
  ]);
  const { matches: parsedLedgerMatches } = parseLedgerMarkdown(ledgerMarkdown);

  const { sessionReviews, skippedReviews } = reAttestWhatStillFits(
    legacyReviews,
    legacyHistory,
    parsedLedgerMatches,
  );

  const dailyLineups = [...lineupsByDate.values()].sort((a, b) =>
    a.matchDate.localeCompare(b.matchDate),
  );

  return {
    roster,
    dailyLineups,
    sessionReviews,
    fundEntries,
    sources: {
      playersPath,
      lineupPath,
      reviewsPath,
      legacyHistoryPath,
      ledgerPath,
      fundPath,
      lineupsPath,
    },
    optionalSkipped: {
      fund: fundPath === null,
      lineups: lineupsPath === null,
    },
    skippedLineups,
    skippedReviews,
  };
}

/**
 * Convenience helper for seeding mutable data and Session Reviews into any
 * SeedableStore (`SupabaseStore` in production/smoke checks, `MemoryStore` in tests).
 */
export async function seedRosterAndMutableData(
  store: SeedableStore,
  bundle: PreparedSeedBundle,
): Promise<
  Pick<SeedRunSummary, "mutableResult" | "reviewsCount" | "keptReviewDates">
> {
  const mutableResult = await store.seedMutableData({
    roster: bundle.roster,
    dailyLineups: bundle.dailyLineups,
    fundEntries: bundle.fundEntries,
  });
  // A stored review may be newer than the legacy one (`import-review`), so it stays.
  const stored = await store.listSessionReviews();
  const { importedCount: reviewsCount } = await store.upsertSessionReviews(
    bundle.sessionReviews.filter((review) => !stored[review.date]),
  );
  const keptReviewDates = bundle.sessionReviews
    .map((review) => review.date)
    .filter((date) => stored[date]);
  return { mutableResult, reviewsCount, keptReviewDates };
}

/**
 * Executes the idempotent one-time legacy seed pipeline (or `--dry-run`).
 */
export async function runSeed(
  options: RunSeedOptions = {},
): Promise<SeedRunSummary> {
  const dryRun = Boolean(options.dryRun);
  const bundle = await prepareSeedBundle(options);

  if (dryRun) {
    return {
      dryRun: true,
      mutableResult: {
        playersCount: bundle.roster.members.length,
        accountsCount: bundle.roster.members.reduce(
          (sum, m) => sum + m.accounts.length,
          0,
        ),
        unassignedCount: bundle.roster.unassigned.length,
        rosterRevision: bundle.roster.revision,
        rosterSkipped: false,
        lineupsCount: bundle.dailyLineups.length,
        fundEntriesCount: bundle.fundEntries.length,
      },
      reviewsCount: bundle.sessionReviews.length,
      keptReviewDates: [],
      bundle,
    };
  }

  if (!options.store) {
    throw new Error("A SeedableStore instance is required when running without --dry-run.");
  }

  const result = await seedRosterAndMutableData(options.store, bundle);
  return { dryRun: false, ...result, bundle };
}
