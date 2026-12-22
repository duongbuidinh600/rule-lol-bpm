import { readFileSync } from "node:fs";
import path from "node:path";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import type { Match, Roster } from "@/lib/domain/types";

const read = (relative: string) =>
  readFileSync(path.resolve(process.cwd(), relative), "utf8");

/** The committed Match ledger: 6 Matches across the Sessions of 10/12, 15/12, and 17/12. */
export const ledgerMatches = (): Match[] =>
  parseLedgerMarkdown(read("lich-su-bang-xep-hang-lol.md")).matches;

export const ledgerRoster = (): Roster =>
  JSON.parse(read("tests/fixtures/legacy-players.json")) as Roster;
