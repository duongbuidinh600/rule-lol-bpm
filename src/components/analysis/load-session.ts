import { isValidIsoDate } from "@/lib/domain/time";
import { getStore } from "@/lib/runtime/services";

/** The records behind one Session analysis, or null when no Match was played. */
export async function loadSession(date: string) {
  if (!isValidIsoDate(date)) return null;
  const store = getStore();
  const matches = await store.listMatchesByDate(date);
  if (!matches.length) return null;
  const [roster, review] = await Promise.all([
    store.getRoster(),
    store.getSessionReview(date),
  ]);
  return { matches, roster, review };
}
