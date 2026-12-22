#!/usr/bin/env tsx
import { loadLocalEnv } from "@/lib/cli/env";
import { runSmokeCheck } from "@/lib/cli/smoke/run";
import { createSupabaseSmokeProject } from "@/lib/cli/smoke/supabase-project";

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}. Put it in .env.local.`);
  return value;
}

async function main(): Promise<void> {
  await loadLocalEnv();
  const project = createSupabaseSmokeProject({
    url: requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    serviceRoleKey: requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  });
  const passed = await runSmokeCheck(project, {
    report: (line) => console.log(line),
  });
  console.log(passed ? "[smoke] All checks passed." : "[smoke] Failed, see above.");
  process.exit(passed ? 0 : 1);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[smoke] Failed: ${message}`);
  process.exit(1);
});
