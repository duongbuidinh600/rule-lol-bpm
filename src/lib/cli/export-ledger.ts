import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import { field, isoDate } from "@/lib/domain/ledger/markdown";
import { FINAL_STANDINGS } from "@/lib/domain/ledger/match-block";
import { formatVietnamDate } from "@/lib/domain/time";
import type { Match } from "@/lib/domain/types";
import type { Store, StoredLedgerEntry } from "@/lib/ports/store";
import { assertCompleteLedger } from "./ledger-completeness";

const TEMPLATE_HEADING = "### Mẫu bản ghi sau một trận";
/** The first sentence of «Bảng hiện hành», up to the end of its line. */
const CURRENT_TABLE = /^\[Bảng cuối buổi [^\r\n]*/m;

export const entryDate = (block: string) =>
  isoDate(field(block, "Thời điểm thi đấu theo giờ Việt Nam"));

export const isClosingEntry = (block: string) =>
  field(block, "Chốt BXH") === FINAL_STANDINGS;

export interface LedgerExport {
  addedIds: string[];
  /** Matches left out because their Session is still open. */
  openIds: string[];
}

export interface RunLedgerExportOptions {
  store: Pick<Store, "listLedgerEntries">;
  ledgerPath?: string;
  dryRun?: boolean;
  /** Also exports an open Session, which then has to be closed in the ledger. */
  includeOpen?: boolean;
}

function currentTableLine({ id, date, standings }: Match): string {
  const anchor = `#trận-${id.toLowerCase()}`;
  return `[Bảng cuối buổi ${formatVietnamDate(date)}](${anchor}) gồm ${standings.length} người chơi đã có điểm.`;
}

/** Adds an entry after the Matches of its day and before later ones, or the template. */
function insertEntry(blocks: string[], entry: string): string[] {
  const date = entryDate(entry);
  const next = blocks.findIndex(
    (block) =>
      block.startsWith(TEMPLATE_HEADING) ||
      (/^\d{4}-/.test(entryDate(block)) && entryDate(block) > date),
  );
  if (next === -1) {
    throw new Error(`The ledger has no «${TEMPLATE_HEADING}» heading to add Matches before.`);
  }
  return [...blocks.slice(0, next), `${entry.trimEnd()}\n\n`, ...blocks.slice(next)];
}

function withCurrentTable(markdown: string, matches: Match[], addedIds: string[]): string {
  const closing = matches.findLast((match) => match.sessionStandings);
  if (!closing || !addedIds.includes(closing.id)) return markdown;
  return markdown.replace(CURRENT_TABLE, () => currentTableLine(closing));
}

/**
 * Adds the Matches recorded over MCP to the Markdown ledger, if it stays valid. A Match
 * that is there already is left alone: a person may have corrected it since.
 */
export async function runLedgerExport({
  store,
  ledgerPath = path.join(process.cwd(), "lich-su-bang-xep-hang-lol.md"),
  dryRun = false,
  includeOpen = false,
}: RunLedgerExportOptions): Promise<LedgerExport> {
  const [source, entries] = await Promise.all([
    readFile(ledgerPath, "utf8"),
    store.listLedgerEntries(),
  ]);
  const lineBreak = source.includes("\r\n") ? "\r\n" : "\n";
  const ledger = source.replace(/\r\n/g, "\n");
  const blocks = ledger.split(/(?=^### )/m);
  const present = new Set(blocks.map((block) => field(block, "Mã trận")));
  const closedDates = new Set(
    entries.filter(({ entry }) => isClosingEntry(entry)).map(({ entry }) => entryDate(entry)),
  );
  const isReady = ({ entry }: StoredLedgerEntry) =>
    includeOpen || closedDates.has(entryDate(entry));

  const missing = entries.filter(({ matchId }) => !present.has(matchId));
  const added = missing.filter(isReady);
  const addedIds = added.map(({ matchId }) => matchId);
  const openIds = missing.filter((entry) => !isReady(entry)).map(({ matchId }) => matchId);
  if (added.length === 0) return { addedIds, openIds };

  const merged = added.reduce((all, { entry }) => insertEntry(all, entry), blocks).join("");
  const { matches } = parseLedgerMarkdown(merged);
  assertCompleteLedger(matches);
  const markdown = withCurrentTable(merged, matches, addedIds);
  if (!dryRun) await writeFile(ledgerPath, markdown.replace(/\n/g, lineBreak), "utf8");
  return { addedIds, openIds };
}
