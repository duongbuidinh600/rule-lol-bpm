import { MemoryStore } from "@/lib/adapters/memory-store";
import { StubAdminAuth } from "@/lib/adapters/stub-admin-auth";
import { SupabaseAdminAuth } from "@/lib/adapters/supabase-admin-auth";
import type { AdminAuth } from "@/lib/ports/admin-auth";
import type { Store } from "@/lib/ports/store";

let storeOverride: Store | null = null;
let adminAuthOverride: AdminAuth | null = null;
let defaultStore: Store | null = null;
let defaultAdminAuth: AdminAuth | null = null;
let defaultAdminAuthEnvKey: string | null = null;

/**
 * Resolves the active Store implementation.
 * Ticket 02 wires SupabaseStore here when Supabase environment variables are present.
 */
export function getStore(): Store {
  if (storeOverride) return storeOverride;
  if (!defaultStore) {
    defaultStore = new MemoryStore();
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
