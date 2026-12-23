import type { SupabaseClient } from "@supabase/supabase-js";
import type { HealthCheckResult } from "@/lib/ports/store";

export async function checkHealth(
  client: SupabaseClient,
): Promise<HealthCheckResult> {
  const startedAt = performance.now();
  try {
    const { error } = await client
      .from("roster_meta")
      .select("revision")
      .limit(1);
    const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
    return { ok: !error, latencyMs };
  } catch {
    const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
    return { ok: false, latencyMs };
  }
}
