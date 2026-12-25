import { toCents } from "@/lib/domain/points";
import type { Match, SessionStanding } from "@/lib/domain/types";

/** What a user needs to check a scored Match. */
export function matchView(match: Match) {
  return {
    matchId: match.id,
    date: match.date,
    result: match.result,
    mvp: match.mvp,
    ace: match.ace,
    players: match.players.map((p) => ({
      name: p.name,
      ...(p.id === p.name ? {} : { leaderboardName: p.id }),
      team: p.team,
      role: p.role,
      champion: p.champion,
      kda: `${p.kills}/${p.deaths}/${p.assists}`,
      performance: p.scoreParts?.performance,
      grade: p.grade,
      base: p.scoreParts?.base,
      result: p.scoreParts?.result,
      matchup: p.scoreParts?.matchup,
      multiplier: p.scoreParts?.multiplier,
      topFourMatchup: p.scoreParts?.topFourMatchup,
      responsibilityMultiplier: p.scoreParts?.responsibilityMultiplier,
      topThreeMultiplier: p.scoreParts?.topThreeMultiplier,
      rankGap: p.scoreParts?.rankGap,
      priority: p.scoreParts?.priority ?? 0,
      delta: p.delta,
    })),
  };
}

export const leaderboardView = (standings: SessionStanding[]) =>
  standings.map((s) => ({
    rank: s.rank,
    rankBefore: s.rankBefore,
    name: s.name,
    games: s.games,
    scoreBefore: s.scoreBefore,
    sessionDelta: (toCents(s.score!) - toCents(s.scoreBefore ?? 0)) / 100,
    ...(s.attendance && {
      rawScore: s.score, referenceGames: s.attendance.reference, penalty: s.attendance.penalty,
    }),
    score: s.attendance?.finalScore ?? s.score,
  }));
