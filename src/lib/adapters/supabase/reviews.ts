import type { SupabaseClient } from "@supabase/supabase-js";
import type { SessionReview } from "@/lib/domain/types";
import { mapPostgrestError } from "./errors";
import { hydrateSessionReview, serializeSessionReviewForDb } from "./mappers";
import type { SessionReviewRow } from "./rows";

const REVIEW_COLUMNS =
  "session_date, basis, overview, item_source, reviewed_matches, players, updated_at";

export async function listSessionReviews(
  client: SupabaseClient,
): Promise<Record<string, SessionReview>> {
  const { data, error } = await client
    .from("session_reviews")
    .select(REVIEW_COLUMNS)
    .order("session_date", { ascending: true });

  if (error) throw mapPostgrestError(error);
  const result: Record<string, SessionReview> = {};
  for (const row of (data as SessionReviewRow[]) ?? []) {
    result[row.session_date] = hydrateSessionReview(row);
  }
  return result;
}

export async function getSessionReview(
  client: SupabaseClient,
  date: string,
): Promise<SessionReview | null> {
  const { data, error } = await client
    .from("session_reviews")
    .select(REVIEW_COLUMNS)
    .eq("session_date", date)
    .maybeSingle();

  if (error) throw mapPostgrestError(error);
  if (!data) return null;
  return hydrateSessionReview(data as SessionReviewRow);
}

export async function upsertSessionReviews(
  client: SupabaseClient,
  reviews: SessionReview[],
): Promise<{ importedCount: number }> {
  if (reviews.length === 0) {
    return { importedCount: 0 };
  }

  const nowIso = new Date().toISOString();
  const rows = reviews.map((review) => ({
    ...serializeSessionReviewForDb(review),
    updated_at: nowIso,
  }));

  const { error } = await client
    .from("session_reviews")
    .upsert(rows, { onConflict: "session_date" });

  if (error) throw mapPostgrestError(error);
  return { importedCount: reviews.length };
}
