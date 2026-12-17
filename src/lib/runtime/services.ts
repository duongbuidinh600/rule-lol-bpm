import { MemoryStore } from "@/lib/adapters/memory-store";
import { StubAdminAuth } from "@/lib/adapters/stub-admin-auth";
import type { AdminAuth } from "@/lib/ports/admin-auth";
import type { Store } from "@/lib/ports/store";

let storeOverride: Store | null = null;
let adminAuthOverride: AdminAuth | null = null;
let defaultStore: Store | null = null;
let defaultAdminAuth: AdminAuth | null = null;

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
 * Ticket 03 wires SupabaseAdminAuth here when Supabase environment variables are present.
 */
export function getAdminAuth(): AdminAuth {
  if (adminAuthOverride) return adminAuthOverride;
  if (!defaultAdminAuth) {
    defaultAdminAuth = new StubAdminAuth();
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
