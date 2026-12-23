import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ValidationResult } from "@/lib/domain/validators";
import { StoreValidationError } from "@/lib/ports/errors";
import {
  mapPostgrestError,
  type PostgrestLikeError,
} from "../supabase-mappers";

/** Supabase cuts every response at 1000 rows by default, without an error. */
const PAGE_SIZE = 1000;

/** Reads every page of a list query, which must have a unique sort order. */
export async function fetchAllRows<T>(
  fetchPage: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown; error: PostgrestLikeError | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await fetchPage(
      rows.length,
      rows.length + PAGE_SIZE - 1,
    );
    if (error) throw mapPostgrestError(error);
    const page = (data as T[] | null) ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

/** The value of a passed format check, or the refusal that the check words. */
export function checked<T>(result: ValidationResult<T>): T {
  if (!result.ok) throw new StoreValidationError(result.error);
  return result.data;
}

/**
 * Creates a server-only Supabase service-role client over HTTPS with no browser
 * session persistence or background refresh timers.
 */
export function createSupabaseServiceClient(
  url: string,
  serviceRoleKey: string,
): SupabaseClient {
  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
