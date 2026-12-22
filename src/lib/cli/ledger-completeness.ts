import type { Match } from "@/lib/domain/types";

const PLAYERS_PER_MATCH = 10;

/*
 * The import replaces the stored history, so a half-written Match must not pass. A
 * ledger cut off inside a table still parses, with rows missing.
 */

/**
 * Checks that every Match lists both full teams, and that every closing Leaderboard
 * keeps everyone from the previous one and adds everyone who played that Session.
 */
export function assertCompleteLedger(matches: Match[]): void {
  let previousLeaderboard: string[] = [];
  let sessionDate = "";
  const sessionPlayers = new Set<string>();

  for (const match of matches) {
    if (match.players.length !== PLAYERS_PER_MATCH) {
      throw new Error(
        `${match.id} lists ${match.players.length} of ${PLAYERS_PER_MATCH} players. Is the ledger cut off?`,
      );
    }
    if (match.date !== sessionDate) {
      sessionDate = match.date;
      sessionPlayers.clear();
    }
    for (const player of match.players) sessionPlayers.add(player.id);
    if (!match.sessionStandings) continue;

    const listed = new Set(match.standings.map((standing) => standing.id));
    const missing = [
      ...new Set([...previousLeaderboard, ...sessionPlayers]),
    ].filter((id) => !listed.has(id));
    if (missing.length > 0) {
      throw new Error(
        `${match.id}: the closing Leaderboard is missing ${missing.join(", ")}. Is the ledger cut off?`,
      );
    }
    previousLeaderboard = [...listed];
  }
}
