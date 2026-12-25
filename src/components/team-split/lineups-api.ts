import { OFFLINE_MESSAGE } from "@/lib/client-messages";
import type { DailyLineup } from "@/lib/domain/types";

const ENDPOINT = "/api/team-lineups";

/** Today's Daily Lineup as the server reports it, never taken from a cache. */
export interface TodayLineup {
  tuesdayIds?: string[];
  today: string;
  lineup: DailyLineup | null;
}

export type ConfirmResult =
  | { ok: true; snapshot: TodayLineup }
  | {
      ok: false;
      status: number;
      error: string;
      /** Sent with a 409: the lineup confirmed in the meantime. */
      snapshot: TodayLineup | null;
    };

interface LineupResponse extends Partial<TodayLineup> {
  error?: string;
}

export async function fetchTodayLineup(): Promise<TodayLineup> {
  const response = await fetch(ENDPOINT, { cache: "no-store" });
  const data = (await response.json()) as LineupResponse;
  if (!response.ok || !data.today) {
    throw new Error(data.error || OFFLINE_MESSAGE);
  }
  return {
    today: data.today,
    lineup: data.lineup ?? null,
    tuesdayIds: data.tuesdayIds,
  };
}

export async function confirmLineup(body: unknown): Promise<ConfirmResult> {
  try {
    const response = await fetch(ENDPOINT, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as LineupResponse;
    const snapshot = data.today
      ? {
          today: data.today,
          lineup: data.lineup ?? null,
          tuesdayIds: data.tuesdayIds,
        }
      : null;
    if (response.ok && snapshot) return { ok: true, snapshot };
    return {
      ok: false,
      status: response.status,
      error: data.error || "Chưa chốt được đội hình. Hãy thử lại.",
      snapshot,
    };
  } catch {
    return { ok: false, status: 0, error: OFFLINE_MESSAGE, snapshot: null };
  }
}
