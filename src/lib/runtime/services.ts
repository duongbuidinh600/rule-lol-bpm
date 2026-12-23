import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { MemoryStore } from "@/lib/adapters/memory/store";
import { StubAdminAuth } from "@/lib/adapters/memory/stub-admin-auth";
import { SupabaseAdminAuth } from "@/lib/adapters/supabase/admin-auth";
import {
  createSupabaseServiceClient,
  SupabaseStore,
} from "@/lib/adapters/supabase/store";
import type { AdminAuth } from "@/lib/ports/admin-auth";
import type { Store } from "@/lib/ports/store";

let storeOverride: Store | null = null;
let adminAuthOverride: AdminAuth | null = null;
let defaultStore: Store | null = null;
let defaultStoreEnvKey: string | null = null;
let defaultAdminAuth: AdminAuth | null = null;
let defaultAdminAuthEnvKey: string | null = null;

/**
 * Without settings the app uses in-memory services, so that tests, `next dev` and the CI
 * build work. A running production site must not: Admin writes would vanish and the
 * health check would stay green.
 */
function refuseFallbackInProduction(settings: Record<string, string>): void {
  const missing = Object.keys(settings).filter((name) => !settings[name]);
  if (
    missing.length === 0 ||
    process.env.NODE_ENV !== "production" ||
    process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD
  ) {
    return;
  }
  const message = `Missing Supabase settings: ${missing.join(", ")}`;
  console.error(message);
  throw new Error(message);
}

/**
 * Resolves the active Store implementation.
 * Uses SupabaseStore whenever NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
 * are set. When unset it falls back to MemoryStore, or throws on a production site.
 */
export function getStore(): Store {
  if (storeOverride) return storeOverride;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  refuseFallbackInProduction({
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
  });
  const envKey =
    supabaseUrl && serviceRoleKey ? `${supabaseUrl}\0${serviceRoleKey}` : "";

  if (!defaultStore || defaultStoreEnvKey !== envKey) {
    defaultStore =
      supabaseUrl && serviceRoleKey
        ? new SupabaseStore(
            createSupabaseServiceClient(supabaseUrl, serviceRoleKey),
          )
        : new MemoryStore();
    defaultStoreEnvKey = envKey;
  }
  return defaultStore;
}

/**
 * Resolves the active AdminAuth implementation.
 * Uses SupabaseAdminAuth when NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
 * are configured. Otherwise it falls back to StubAdminAuth, or throws on a production site.
 */
export function getAdminAuth(): AdminAuth {
  if (adminAuthOverride) return adminAuthOverride;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  refuseFallbackInProduction({
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
  });
  // A server secret, which every instance of the site has.
  const sessionSecret = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const envKey = `${url}|${anonKey}|${sessionSecret}`;

  if (!defaultAdminAuth || defaultAdminAuthEnvKey !== envKey) {
    defaultAdminAuth =
      url && anonKey
        ? new SupabaseAdminAuth({ url, anonKey, sessionSecret })
        : new StubAdminAuth();
    defaultAdminAuthEnvKey = envKey;
  }
  return defaultAdminAuth;
}

export function setStoreOverride(store: Store | null): void {
  storeOverride = store;
}

export function setAdminAuthOverride(auth: AdminAuth | null): void {
  adminAuthOverride = auth;
}

export function resetServiceOverrides(): void {
  storeOverride = null;
  adminAuthOverride = null;
}
