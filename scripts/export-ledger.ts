#!/usr/bin/env tsx
import {
  createCliSupabaseStore,
  getCliFlagValue,
  hasCliFlag,
  loadLocalEnv,
} from "@/lib/cli/env";
import { runLedgerExport } from "@/lib/cli/export-ledger";

async function main(): Promise<void> {
  await loadLocalEnv();
  const argv = process.argv.slice(2);
  const dryRun = hasCliFlag(argv, "--dry-run");
  const { addedIds, openIds } = await runLedgerExport({
    store: createCliSupabaseStore(),
    ledgerPath: getCliFlagValue(argv, "--ledger"),
    dryRun,
    includeOpen: hasCliFlag(argv, "--include-open"),
  });
  const label = dryRun ? "DRY RUN" : "EXPORTED";
  console.log(`[export-ledger] ${label} added: ${addedIds.join(", ") || "none"}`);
  if (openIds.length > 0) {
    console.warn(
      `[export-ledger] Left out, because their Session is still open: ${openIds.join(", ")}`,
    );
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[export-ledger] Failed: ${message}`);
  process.exit(1);
});
