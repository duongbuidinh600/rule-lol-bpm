"use client";

import * as React from "react";
import type { TeamFundState } from "@/lib/domain/types";

const API = "/api/team-fund";

/**
 * The live Team Fund. It is read in the browser, because the pages around the
 * card are cached. Only the answer to the latest request is kept.
 */
export function useTeamFund() {
  const [fund, setFund] = React.useState<TeamFundState | null>(null);
  const [failed, setFailed] = React.useState(false);
  const latestRequest = React.useRef(0);

  /** Returns the fund it shows, or null when this request shows nothing. */
  const load = React.useCallback(async (history: boolean) => {
    const request = ++latestRequest.current;
    setFailed(false);
    try {
      const response = await fetch(history ? `${API}?history=1` : API, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as TeamFundState;
      if (request !== latestRequest.current) return null;
      setFund(data);
      return data;
    } catch {
      if (request === latestRequest.current) setFailed(true);
      return null;
    }
  }, []);

  /** Shows a saved balance at once. The history follows with the next load. */
  const showSaved = React.useCallback((saved: TeamFundState) => {
    latestRequest.current += 1;
    setFund((current) => ({ ...saved, entries: current?.entries }));
  }, []);

  return { fund, failed, load, showSaved };
}

export type TeamFundStore = ReturnType<typeof useTeamFund>;
