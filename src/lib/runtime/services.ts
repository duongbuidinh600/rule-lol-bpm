import { MemoryStore } from "@/lib/adapters/memory-store";
import { StubAdminAuth } from "@/lib/adapters/stub-admin-auth";
import { SupabaseAdminAuth } from "@/lib/adapters/supabase-admin-auth";
import {
  createSupabaseServiceClient,
  SupabaseStore,
} from "@/lib/adapters/supabase-store";
import type { AdminAuth } from "@/lib/ports/admin-auth";
import type { Store } from "@/lib/ports/store";

let storeOverride: Store | null = null;
let adminAuthOverride: AdminAuth | null = null;
let defaultStore: Store | null = null;
let defaultStoreEnvKey: string | null = null;
let defaultAdminAuth: AdminAuth | null = null;
let defaultAdminAuthEnvKey: string | null = null;

/**
 * Resolves the active Store implementation.
 * Uses SupabaseStore whenever NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
 * are set; falls back to MemoryStore when unset so local builds/tests never crash.
 */
export function getStore(): Store {
  if (storeOverride) return storeOverride;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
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
 * are configured, falling back to StubAdminAuth otherwise.
 */
export function getAdminAuth(): AdminAuth {
  if (adminAuthOverride) return adminAuthOverride;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  const envKey = `${url}|${anonKey}`;

  if (!defaultAdminAuth || defaultAdminAuthEnvKey !== envKey) {
    defaultAdminAuth =
      url && anonKey
        ? new SupabaseAdminAuth({ url, anonKey })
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
