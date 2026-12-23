import { readFileSync } from "node:fs";
import path from "node:path";
import { parseLedgerMarkdown } from "@/lib/domain/ledger";
import type { ReplayParticipant } from "@/lib/domain/replay";
import type { Match } from "@/lib/domain/types";

export interface ReplayFixture {
  gameVersion: string;
  gameLength: number;
  participants: ReplayParticipant[];
}

const read = (name: string) =>
  readFileSync(path.resolve(process.cwd(), "tests/fixtures", name), "utf8");

/** End-of-game statistics of the real replays from 15/12 to 22/12/2026, by Match ID. */
export const replays = (): Record<string, ReplayFixture> =>
  JSON.parse(read("replay-stats.json"));

export const LEDGER_BEFORE = () => read("ledger-2026-12-17.md");

/** The ledger as a person scored and wrote it, with the Session of 22/12/2026. */
export const recordedMatches = (): Match[] =>
  parseLedgerMarkdown(read("ledger-2026-12-22.md")).matches;

export const matchesBefore = (): Match[] => parseLedgerMarkdown(LEDGER_BEFORE()).matches;
