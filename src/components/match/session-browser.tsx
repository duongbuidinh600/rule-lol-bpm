"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

export interface SessionPanel {
  date: string;
  /** Short date for the selector. */
  label: string;
  meta: string;
  content: React.ReactNode;
}

/**
 * One Session at a time, picked from a list of dates. `?date=` chooses it, as old chat
 * links ask for; it is read in the browser so the page stays cached.
 */
export function SessionBrowser({ sessions }: { sessions: SessionPanel[] }) {
  const requested = useSearchParams()?.get("date") ?? null;
  return <SessionTabs sessions={sessions} requested={requested} />;
}

/** Also the server's rendering, before the query is known. */
export function SessionTabs({
  sessions,
  requested = null,
}: {
  sessions: SessionPanel[];
  requested?: string | null;
}) {
  const selected = sessions.find((session) => session.date === requested) ?? sessions[0];

  const choose = (date: string) =>
    window.history.replaceState(null, "", `?date=${date}`);

  return (
    <div className="grid gap-4 lg:grid-cols-[9rem_minmax(0,1fr)]">
      <nav aria-label="Chọn buổi" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ul className="flex gap-2 lg:flex-col">
          {sessions.map((session) => (
            <li key={session.date} className="shrink-0">
              <button
                type="button"
                aria-current={session === selected ? "true" : undefined}
                onClick={() => choose(session.date)}
                className={cn(
                  "min-h-11 w-full cursor-pointer rounded-full px-4 text-left font-display text-lg font-bold tabular-nums lg:rounded-xl lg:py-1.5 lg:text-2xl",
                  session === selected
                    ? "bg-esports-accent text-esports-bg"
                    : "bg-esports-panel text-esports-muted hover:text-esports-text",
                )}
              >
                {session.label}
                <span className="hidden font-sans text-xs font-normal lg:block">{session.meta}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {sessions.map((session) => (
        <div key={session.date} id={`buoi-${session.date}`} hidden={session !== selected} className="min-w-0">
          {session.content}
        </div>
      ))}
    </div>
  );
}
