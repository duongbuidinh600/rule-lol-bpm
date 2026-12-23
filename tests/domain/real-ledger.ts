import { readFileSync } from "node:fs";
import path from "node:path";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import type { Match, Roster } from "@/lib/domain/types";

const read = (relative: string) =>
  readFileSync(path.resolve(process.cwd(), relative), "utf8");

/** The Match ledger as it stood after 17/12: 6 Matches of three Sessions. Fixed, so new Sessions do not change the tests. */
export const ledgerMatches = (): Match[] =>
  parseLedgerMarkdown(read("tests/fixtures/ledger-2026-12-17.md")).matches;

export const ledgerRoster = (): Roster =>
  JSON.parse(read("tests/fixtures/legacy-players.json")) as Roster;
