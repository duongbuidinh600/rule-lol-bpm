"use client";

import * as React from "react";
import { todayInVietnam } from "@/lib/domain/time";
import { fetchTodayLineup, type TodayLineup } from "./lineups-api";

const DAY_CHECK_MS = 10_000;

/**
 * Loads today's lineup in the browser, so a cached page never stands in for it,
 * and loads it again when the page returns to view or the Vietnam date changes.
 */
export function useTodayLineup() {
  const [snapshot, setSnapshot] = React.useState<TodayLineup | null>(null);
  const [failed, setFailed] = React.useState(false);
  /** The date this page showed before midnight passed. */
  const [endedDate, setEndedDate] = React.useState<string | null>(null);
  const shownDate = React.useRef<string | null>(null);
  const latestRequest = React.useRef(0);

  const accept = React.useCallback((next: TodayLineup) => {
    // A confirm sent before midnight can answer after the next day has loaded.
    if (shownDate.current && next.today < shownDate.current) return;
    // A newer answer outdates any read still on its way.
    latestRequest.current += 1;
    if (shownDate.current && shownDate.current !== next.today) {
      setEndedDate(shownDate.current);
    }
    shownDate.current = next.today;
    setSnapshot(next);
    setFailed(false);
  }, []);

  const reload = React.useCallback(async () => {
    const request = ++latestRequest.current;
    try {
      const next = await fetchTodayLineup();
      if (request === latestRequest.current) accept(next);
    } catch {
      if (request === latestRequest.current) setFailed(true);
    }
  }, [accept]);

  React.useEffect(() => {
    void reload();
    let clientDate = todayInVietnam();
    const checkDay = () => {
      const now = todayInVietnam();
      if (now === clientDate) {
        // This device's clock runs ahead: ask until the server's day turns too.
        if (shownDate.current && shownDate.current < now) void reload();
        return false;
      }
      clientDate = now;
      // Yesterday's lineup must not pass for today's while the new one loads.
      setSnapshot(null);
      void reload();
      return true;
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && !checkDay()) void reload();
    };
    const timer = window.setInterval(checkDay, DAY_CHECK_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reload]);

  return { snapshot, failed, endedDate, reload, accept };
}
