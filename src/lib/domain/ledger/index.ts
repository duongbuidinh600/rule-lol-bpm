/*
 * Pure Markdown ledger parser and scoring rule enforcer.
 * Ported from legacy sync-history.mjs, resolving Riot Data Dragon CDN URLs.
 */
import type { Match } from "../types";
import { field, invalid } from "./markdown";
import { parseMatchBlock } from "./match-block";
import { scoringContext } from "./rescore";
import { scorePlayer } from "./scoring";
import { addPoints, closeStandings, emptyTally, openSession, type Tally } from "./session";

export interface ParsedLedgerResult {
  matches: Match[];
  warnings: string[];
}

const EXAMPLE_HEADING =
  /^### .*\bpreview\b|^### (?:Mẫu|Bản tính thử|Bản xem trước)/i;

interface ParsedMatch {
  match: Match;
  warnings: string[];
  tally: Tally;
}

function parseMatch(
  block: string,
  id: string,
  earlier: Match[],
  previous: Tally,
  source: string,
): ParsedMatch {
  const match = parseMatchBlock(block, id, earlier.length + 1);
  const opened = openSession(previous, match, earlier.at(-1), field(block, "Chốt BXH"));
  const context = scoringContext(match, opened.opening, source);
  const scored = match.players.map((player) => scorePlayer(context, player));
  const played = { ...match, players: scored.map((entry) => entry.player) };
  const tally = addPoints(opened, played);
  return {
    match: { ...played, standings: closeStandings(tally, played) },
    warnings: scored.flatMap((entry) => entry.warning ?? []),
    tally,
  };
}

export function parseLedgerMarkdown(source: string): ParsedLedgerResult {
  const matches: Match[] = [];
  const warnings: string[] = [];
  let tally = emptyTally();

  for (const block of source.split(/(?=^### )/m).slice(1)) {
    if (EXAMPLE_HEADING.test(block)) continue;
    const id = field(block, "Mã trận");
    if (invalid(id)) continue;
    if (matches.some((match) => match.id === id)) {
      throw new Error(`Mã trận bị lặp trong sổ Markdown: ${id}`);
    }
    const parsed = parseMatch(block, id, matches, tally, source);
    matches.push(parsed.match);
    warnings.push(...parsed.warnings);
    tally = parsed.tally;
  }

  return { matches, warnings };
}
