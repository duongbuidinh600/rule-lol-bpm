import { participants } from "./analysis";
import { toCents } from "./points";
import type { Match, Roster } from "./types";

export interface Session {
  date: string;
  /** In the order they were played. */
  matches: Match[];
  /** True once the closing standings are recorded. */
  finalized: boolean;
}

export interface SessionResult {
  matchId: string;
  grade: string;
  delta: number | null;
}

export interface SessionScore {
  /** Canonical Member ID, or the ledger reference when no Member matches. */
  id: string;
  name: string;
  tag: string;
  /** One entry per Match of the Session; null when the participant sat out. */
  results: Array<SessionResult | null>;
  total: number | null;
}

/** Sessions newest first. Matches must arrive in the order they were played. */
export function groupSessions(matches: Match[]): Session[] {
  const dates = [...new Set(matches.map((match) => match.date))];
  return dates
    .sort((a, b) => b.localeCompare(a))
    .map((date) => {
      const played = matches.filter((match) => match.date === date);
      return {
        date,
        matches: played,
        finalized: played.some((match) => match.standings.length > 0),
      };
    });
}

/** Grade and score of every participant in a Session, best total first. */
export function sessionScores(session: Session, roster: Roster): SessionScore[] {
  return participants(session.matches, roster).map(({ id, name, tag, entries, total }) => ({
    id,
    name,
    tag,
    results: session.matches.map((match) => {
      const entry = entries.find((entry) => entry.match.id === match.id);
      if (!entry) return null;
      const { grade, delta } = entry.person;
      return { matchId: match.id, grade, delta };
    }),
    total: total === null ? null : toCents(total) / 100,
  }));
}
