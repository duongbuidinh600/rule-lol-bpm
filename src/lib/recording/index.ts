/*
 * Recording Matches without the Markdown ledger at hand (ADR 0004). Recording and
 * closing need the code of a preview, which stands for exactly what was shown and the
 * history it was worked out from. If either changed in between, nothing is written.
 */
import { createHash } from "node:crypto";
import { RecordingRefusal } from "@/lib/domain/scoring/refusal";
import { todayInVietnam } from "@/lib/domain/time";
import type { Store } from "@/lib/ports/store";
import { type InitialScore, prepareClosing, type PreparedClosing } from "./prepare-closing";
import {
  type History,
  type MatchInput,
  openSessionMatches,
  prepareMatch,
  type PreparedMatch,
} from "./prepare-match";

export interface Preview<T> {
  previewCode: string;
  prepared: T;
}

interface LoadedHistory extends History {
  version: string;
}

export async function loadHistory(store: Store): Promise<LoadedHistory> {
  // Read first: a write that lands during the other reads then makes the save fail.
  const version = await store.getHistoryVersion();
  const [matches, roster, entries] = await Promise.all([
    store.listMatches({ playerDetail: false }),
    store.getRoster(),
    store.listLedgerEntries(),
  ]);
  return {
    version,
    matches,
    roster,
    entries: new Map(entries.map(({ matchId, entry }) => [matchId, entry])),
    today: todayInVietnam(),
  };
}

const codeOf = (history: LoadedHistory, entry: string) =>
  createHash("sha256")
    .update(JSON.stringify([history.version, entry]))
    .digest("hex")
    .slice(0, 16);

function assertPreviewed(expected: string, given: string): void {
  if (expected === given) return;
  throw new RecordingRefusal(
    "previewCode does not belong to this input and the current history. Nothing was written. Preview again, show the user the new result, and use its previewCode.",
  );
}

export async function previewMatch(
  store: Store,
  input: MatchInput,
): Promise<Preview<PreparedMatch>> {
  const history = await loadHistory(store);
  const prepared = prepareMatch(input, history);
  return { previewCode: codeOf(history, prepared.entry), prepared };
}

export async function recordMatch(
  store: Store,
  input: MatchInput,
  previewCode: string,
): Promise<PreparedMatch> {
  const history = await loadHistory(store);
  const prepared = prepareMatch(input, history);
  assertPreviewed(codeOf(history, prepared.entry), previewCode);
  await store.saveSessionMatch(prepared.match, {
    ledgerEntry: prepared.entry,
    expectedVersion: history.version,
  });
  return prepared;
}

export async function removeMatch(store: Store, matchId: string): Promise<void> {
  const { matches, entries, version } = await loadHistory(store);
  const isOpen = openSessionMatches(matches).some((match) => match.id === matchId);
  if (!isOpen || !entries.has(matchId)) {
    throw new RecordingRefusal(
      `${matchId} is not a Match of the open Session that was recorded here. Nothing was removed. Other Matches change through the Markdown ledger.`,
    );
  }
  await store.removeSessionMatch(matchId, version);
}

export async function previewClosing(
  store: Store,
  initialScores?: InitialScore[],
): Promise<Preview<PreparedClosing>> {
  const history = await loadHistory(store);
  const prepared = prepareClosing(history, initialScores);
  return { previewCode: codeOf(history, prepared.entry), prepared };
}

export async function closeSession(
  store: Store,
  previewCode: string,
  initialScores?: InitialScore[],
): Promise<PreparedClosing> {
  const history = await loadHistory(store);
  const prepared = prepareClosing(history, initialScores);
  assertPreviewed(codeOf(history, prepared.entry), previewCode);
  const last = await store.getMatchById(prepared.matchId);
  if (!last) throw new Error(`${prepared.matchId} disappeared while its Session was closed`);
  await store.saveSessionMatch(
    { ...last, sessionStandings: true, standings: prepared.standings },
    { ledgerEntry: prepared.entry, expectedVersion: history.version },
  );
  return prepared;
}
