#!/usr/bin/env tsx
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  createCliSupabaseStore,
  getCliFlagValue,
  hasCliFlag,
  loadLocalEnv,
  resolveInputPath,
} from "@/lib/cli/env";
import { runHistoryImport } from "@/lib/cli/import-history";
import { refreshSiteFromEnv } from "@/lib/cli/refresh-site";
import type { Roster } from "@/lib/domain/types";

async function main(): Promise<void> {
  await loadLocalEnv();
  const argv = process.argv.slice(2);
  const dryRun = hasCliFlag(argv, "--dry-run");
  const allowRemoval = hasCliFlag(argv, "--allow-removal");
  const ledgerPath = getCliFlagValue(argv, "--ledger");
  const playersFlagPath = getCliFlagValue(argv, "--players");

  let roster: Roster | null = null;
  if (dryRun) {
    const playersPath = await resolveInputPath(
      playersFlagPath === undefined ? undefined : path.resolve(playersFlagPath),
      [
        path.resolve(process.cwd(), "site-bxh-lol/dist/players.json"),
        path.resolve(process.cwd(), "tests/fixtures/legacy-players.json"),
      ],
    );
    if (playersPath) {
      roster = JSON.parse(await readFile(playersPath, "utf8")) as Roster;
    }
  }

  const store = dryRun ? undefined : createCliSupabaseStore();
  const summary = await runHistoryImport({
    ledgerPath,
    dryRun,
    allowRemoval,
    store,
    roster,
  });

  console.log(
    `[import-history] ${summary.dryRun ? "DRY RUN" : "IMPORTED"} ${summary.matchCount} matches from ${summary.ledgerPath}`,
  );
  for (const fp of summary.fingerprints) {
    console.log(
      `  #${fp.seq} ${fp.id} (${fp.date}) fingerprint=${fp.fingerprint} players=${fp.resolvedPlayers}/${fp.totalPlayers} standings=${fp.standingsCount}`,
    );
  }
  if (summary.removedIds.length > 0) {
    console.warn(
      `[import-history] Removed ${summary.removedIds.length} stored Match(es): ${summary.removedIds.join(", ")}`,
    );
  }
  if (summary.warnings.length > 0) {
    console.warn("[import-history] Warnings:");
    for (const warning of summary.warnings) {
      console.warn(`  - ${warning}`);
    }
  }
  if (!summary.dryRun) await refreshSiteFromEnv("[import-history]");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[import-history] Failed: ${message}`);
  process.exit(1);
});
