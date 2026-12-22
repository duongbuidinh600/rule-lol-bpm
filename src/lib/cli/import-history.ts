import { readFile } from "node:fs/promises";
import path from "node:path";
import { sourceFingerprint } from "@/lib/domain/analysis";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import type { Match, Member, Roster } from "@/lib/domain/types";
import { normalizeKey } from "@/lib/domain/validators";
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

interface ActiveRosterIndex {
  byId: Map<string, Member>;
  byAccountKey: Map<string, Member>;
  bySourceNameKey: Map<string, Member>;
  byNameKey: Map<string, Member>;
}

function buildActiveRosterIndex(roster?: Roster | null): ActiveRosterIndex {
  const byId = new Map<string, Member>();
  const byAccountKey = new Map<string, Member>();
  const bySourceNameKey = new Map<string, Member>();
  const byNameKey = new Map<string, Member>();

  for (const member of roster?.members ?? []) {
    if (member.archived) continue;
    byId.set(member.id, member);
    for (const acc of member.accounts) {
      const k = normalizeKey(acc);
      if (k && !byAccountKey.has(k)) byAccountKey.set(k, member);
    }
    const sourceKey = normalizeKey(member.sourceName);
    if (sourceKey && !bySourceNameKey.has(sourceKey)) {
      bySourceNameKey.set(sourceKey, member);
    }
    const nameKey = normalizeKey(member.name);
    if (nameKey && !byNameKey.has(nameKey)) {
      byNameKey.set(nameKey, member);
    }
  }

  return { byId, byAccountKey, bySourceNameKey, byNameKey };
}

function lookupCanonicalPlayerId(
  participantRef: string,
  displayName: string,
  index: ActiveRosterIndex,
): string | null {
  const direct = index.byId.get(participantRef);
  if (direct) return direct.id;

  const refKey = normalizeKey(participantRef);
  const nameKey = normalizeKey(displayName);

  const byAccount =
    index.byAccountKey.get(refKey) ?? index.byAccountKey.get(nameKey);
  if (byAccount) return byAccount.id;

  const bySource =
    index.bySourceNameKey.get(refKey) ?? index.bySourceNameKey.get(nameKey);
  if (bySource) return bySource.id;

  const byName = index.byNameKey.get(refKey) ?? index.byNameKey.get(nameKey);
  if (byName) return byName.id;

  return null;
}

/**
 * Resolves a Markdown participant_ref / display_name pair to an active Member's
 * canonical `players.id`, returning null if no active Member matches.
 * Never mutates `participant_ref` or `display_name`.
 */
export function resolveCanonicalPlayerId(
  participantRef: string,
  displayName: string,
  roster?: Roster | null,
): string | null {
  if (!roster) return null;
  const index = buildActiveRosterIndex(roster);
  return lookupCanonicalPlayerId(participantRef, displayName, index);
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
  const index = buildActiveRosterIndex(roster);

  const matches: Match[] = parsedMatches.map((match, idx) => {
    const seq = match.seq ?? idx + 1;
    const players = match.players.map((player) => {
      const playerId = roster
        ? lookupCanonicalPlayerId(player.id, player.name, index)
        : null;
      return {
        ...player,
        playerId,
      };
    });
    const standings = match.standings.map((standing) => {
      const playerId = roster
        ? lookupCanonicalPlayerId(standing.id, standing.name, index)
        : null;
      return {
        ...standing,
        playerId,
      };
    });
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
