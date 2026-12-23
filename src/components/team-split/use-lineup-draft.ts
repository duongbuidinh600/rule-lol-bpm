"use client";

import * as React from "react";
import {
  keepActiveMembers,
  restoreDraft,
  serializeDraft,
  type LineupDraft,
} from "./lineup-draft";

const STORAGE_KEY = "bpm-lineup-draft";

// Storage can be blocked. The draft then lasts only as long as the page.
function readStorage(): string | null {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStorage(draft: LineupDraft | null): void {
  try {
    if (draft) {
      window.sessionStorage.setItem(STORAGE_KEY, serializeDraft(draft));
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    return;
  }
}

/** The Admin's draft, kept in `sessionStorage` across reloads. */
export function useLineupDraft(activeIds: ReadonlySet<string>) {
  const [draft, setDraft] = React.useState<LineupDraft | null>(null);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    // No Members means the roster failed to load. Restoring against it would
    // erase the saved selection.
    if (activeIds.size === 0) return;
    setDraft((current) =>
      current
        ? keepActiveMembers(current, activeIds)
        : restoreDraft(readStorage(), activeIds),
    );
    setLoaded(true);
  }, [activeIds]);

  React.useEffect(() => {
    if (loaded) writeStorage(draft);
  }, [draft, loaded]);

  return [draft, setDraft] as const;
}
