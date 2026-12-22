"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";

/**
 * Opens the Session named in `?date=`, as old chat links ask for. The query is read in the
 * browser because reading it on the server would turn off the page cache.
 */
export function OpenSessionFromQuery() {
  const date = useSearchParams()?.get("date") ?? null;

  React.useEffect(() => {
    const sessions = [...document.querySelectorAll<HTMLDetailsElement>("details[data-session]")];
    const wanted = sessions.find((session) => session.dataset.session === date);
    if (!wanted) return;
    for (const session of sessions) session.open = session === wanted;
    wanted.scrollIntoView({ block: "start" });
  }, [date]);

  return null;
}
