import { readFile } from "node:fs/promises";
import path from "node:path";
import { sourceFingerprint } from "@/lib/domain/analysis";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import type { Match, SessionReview } from "@/lib/domain/types";
import type { Store } from "@/lib/ports/store";
import { derivePatch, getItemDataUrl } from "@/lib/riot-assets";
import {
  assertFitsSession,
  parseReviewFile,
  participantMatches,
  type ReviewFile,
} from "./review-file";

export interface ReviewImportArgs {
  filePath: string;
  dryRun: boolean;
}

export interface RunReviewImportOptions {
  filePath: string;
  ledgerPath?: string;
  dryRun?: boolean;
  store?: Store;
}

export interface ReviewImportSummary {
  dryRun: boolean;
  review: SessionReview;
  /** Participants of the Session that the file says nothing about. */
  unreviewed: string[];
}

/**
 * Exactly one file per run: running the command says "I have read this review against
 * the current statistics", which nobody can say about all reviews at once.
 */
export function parseReviewImportArgs(argv: string[]): ReviewImportArgs {
  const unknown = argv.filter((arg) => arg.startsWith("--") && arg !== "--dry-run");
  if (unknown.length) throw new Error(`Unknown option: ${unknown.join(", ")}`);
  const files = argv.filter((arg) => !arg.startsWith("--"));
  if (files.length !== 1) {
    throw new Error(
      "Give exactly one file: npm run import-review -- session-reviews/<date>.json [--dry-run]",
    );
  }
  return { filePath: files[0], dryRun: argv.includes("--dry-run") };
}

function withAttestation(file: ReviewFile, matches: Match[]): SessionReview {
  const reviewedMatches = Object.fromEntries(
    matches.map((match) => [match.id, sourceFingerprint(match)]),
  );
  const hasBuildReview = Object.values(file.players).some((player) =>
    Object.values(player.matches).some((match) => match.build),
  );
  const version = matches.find((match) => match.version)?.version ?? "";
  return {
    ...file,
    reviewedMatches,
    ...(hasBuildReview ? { itemSource: getItemDataUrl(derivePatch(version)) } : {}),
  };
}

const fingerprints = (matches: Match[]): string =>
  JSON.stringify(matches.map((m) => [m.id, sourceFingerprint(m)]).sort());

async function assertStoredMatchesAreCurrent(
  store: Store,
  date: string,
  ledgerMatches: Match[],
): Promise<void> {
  const stored = await store.listMatchesByDate(date);
  if (fingerprints(stored) !== fingerprints(ledgerMatches)) {
    throw new Error(
      `The stored Matches of ${date} differ from the ledger. Run "npm run import-history" first. Nothing was changed.`,
    );
  }
}

/** Checks one authored Session Review against the ledger and stores it. */
export async function runReviewImport(
  options: RunReviewImportOptions,
): Promise<ReviewImportSummary> {
  const file = parseReviewFile(await readFile(options.filePath, "utf8"));
  if (path.basename(options.filePath) !== `${file.date}.json`) {
    throw new Error(`The review of ${file.date} belongs in ${file.date}.json.`);
  }
  const ledger = await readFile(
    path.resolve(options.ledgerPath ?? "lich-su-bang-xep-hang-lol.md"),
    "utf8",
  );
  const matches = parseLedgerMarkdown(ledger).matches.filter(
    (match) => match.date === file.date,
  );
  assertFitsSession(file, matches);

  const dryRun = Boolean(options.dryRun);
  const review = withAttestation(file, matches);
  if (!dryRun) {
    if (!options.store) throw new Error("A Store is required without --dry-run.");
    await assertStoredMatchesAreCurrent(options.store, file.date, matches);
    await options.store.upsertSessionReviews([review]);
  }
  const unreviewed = [...participantMatches(matches).keys()].filter(
    (ref) => !file.players[ref],
  );
  return { dryRun, review, unreviewed };
}
