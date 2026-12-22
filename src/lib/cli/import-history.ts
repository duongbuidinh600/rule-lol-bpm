import { readFile } from "node:fs/promises";
import path from "node:path";
import { sourceFingerprint } from "@/lib/domain/analysis";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import { findActiveMember, type ParticipantRef } from "@/lib/domain/member-identity";
import type { Match, Roster } from "@/lib/domain/types";
import type { Store } from "@/lib/ports/store";
import { assertCompleteLedger } from "./ledger-completeness";

export interface MatchImportFingerprint {
  id: string;
  date: string;
  seq: number;
  fingerprint: string;
  resolvedPlayers: number;
  totalPlayers: number;
  standingsCount: number;
}

export interface PreparedHistoryImport {
  matches: Match[];
  warnings: string[];
  fingerprints: MatchImportFingerprint[];
}

export interface RunHistoryImportOptions {
  ledgerPath?: string;
  dryRun?: boolean;
  /** Lets the import drop stored Matches that are no longer in the ledger. */
  allowRemoval?: boolean;
  store?: Store;
  roster?: Roster | null;
}

export interface HistoryImportSummary {
  dryRun: boolean;
  ledgerPath: string;
  importedCount: number;
  /** Stored Matches the import dropped. */
  removedIds: string[];
  matchCount: number;
  warnings: string[];
  fingerprints: MatchImportFingerprint[];
}

/**
 * Parses and validates the Markdown ledger, attaches canonical `playerId`
 * references when an active roster is provided, and computes Data Dragon CDN
 * Source Fingerprints for every Match.
 */
export function prepareHistoryImport(
  markdown: string,
  roster?: Roster | null,
): PreparedHistoryImport {
  const { matches: parsedMatches, warnings } = parseLedgerMarkdown(markdown);
  assertCompleteLedger(parsedMatches);
  const members = roster?.members ?? [];
  const idOf = (ref: ParticipantRef) => findActiveMember(ref, members)?.id ?? null;

  const matches: Match[] = parsedMatches.map((match, idx) => {
    const seq = match.seq ?? idx + 1;
    // A ledger names no stored Member ID, so `playerId` is what this import finds.
    const players = match.players.map((player) => ({ ...player, playerId: idOf(player) }));
    const standings = match.standings.map((standing) => ({
      ...standing,
      playerId: idOf(standing),
    }));
    return {
      ...match,
      seq,
      players,
      standings,
    };
  });

  const fingerprints: MatchImportFingerprint[] = matches.map((match) => ({
    id: match.id,
    date: match.date,
    seq: match.seq ?? 0,
    fingerprint: sourceFingerprint(match),
    resolvedPlayers: match.players.filter((p) => Boolean(p.playerId)).length,
    totalPlayers: match.players.length,
    standingsCount: match.standings.length,
  }));

  return { matches, warnings, fingerprints };
}

/**
 * Reads the root Markdown ledger, validates all BPM LoL scoring rules, and
 * either reports a dry-run summary or makes the stored Matches equal to the ledger.
 */
export async function runHistoryImport(
  options: RunHistoryImportOptions = {},
): Promise<HistoryImportSummary> {
  const ledgerPath = path.resolve(
    options.ledgerPath ?? path.join(process.cwd(), "lich-su-bang-xep-hang-lol.md"),
  );
  const dryRun = Boolean(options.dryRun);
  const markdown = await readFile(ledgerPath, "utf8");

  let roster: Roster | null = options.roster ?? null;
  if (!roster && options.store && !dryRun) {
    roster = await options.store.getRoster();
  }

  const prepared = prepareHistoryImport(markdown, roster);

  if (dryRun) {
    return {
      dryRun: true,
      ledgerPath,
      importedCount: 0,
      removedIds: [],
      matchCount: prepared.matches.length,
      warnings: prepared.warnings,
      fingerprints: prepared.fingerprints,
    };
  }

  if (!options.store) {
    throw new Error("A Store instance is required when running without --dry-run.");
  }

  const { importedCount, removedIds } = await options.store.replaceMatches(
    prepared.matches,
    { allowRemoval: options.allowRemoval },
  );
  return {
    dryRun: false,
    ledgerPath,
    importedCount,
    removedIds,
    matchCount: prepared.matches.length,
    warnings: prepared.warnings,
    fingerprints: prepared.fingerprints,
  };
}
