import { identifyParticipant, type MemberIdentity } from "./member-identity";
import { toCents } from "./points";
import type { Match, Member, Roster, SessionStanding } from "./types";

export interface LeaderboardRow extends MemberIdentity {
  /** Participant reference from the Match ledger. */
  id: string;
  rank: number;
  /** Positions gained since the Session opened; null when new to the Leaderboard. */
  rankMovement: number | null;
  games: number;
  openingScore: number;
  sessionDelta: number;
  score: number;
  attendance?: { rawScore: number; reference: number; penalty: number };
  pending: boolean;
}

export interface UnrankedMember {
  memberId: string;
  name: string;
  tag: string;
}

export interface Leaderboard {
  /** Date of the latest finalized Session, or null before the first one. */
  date: string | null;
  rows: LeaderboardRow[];
  /** Active Members without an Official Rank. */
  unranked: UnrankedMember[];
}

function toRow(standing: SessionStanding, members: Member[]): LeaderboardRow {
  const rank = standing.rank!;
  const openingScore = standing.scoreBefore ?? 0;
  const score = standing.score!;
  return {
    id: standing.id,
    ...identifyParticipant(standing, members),
    rank,
    rankMovement: standing.rankBefore == null ? null : standing.rankBefore - rank,
    games: standing.games ?? 0,
    openingScore,
    sessionDelta: (toCents(score) - toCents(openingScore)) / 100,
    ...(standing.attendance && {
      attendance: {
        rawScore: score, reference: standing.attendance.reference, penalty: standing.attendance.penalty,
      },
    }),
    score: standing.attendance?.finalScore ?? score,
    pending: standing.pending,
  };
}

/** The current Leaderboard. A Session counts once its closing standings are recorded. */
export function buildLeaderboard(matches: Match[], roster: Roster): Leaderboard {
  const closing = matches.findLast((match) => match.standings.length > 0);
  const rows = (closing?.standings ?? [])
    .filter((standing) => standing.rank != null && standing.score != null)
    .map((standing) => toRow(standing, roster.members))
    .sort((a, b) => a.rank - b.rank);

  const ranked = new Set(rows.map((row) => row.memberId));
  const unranked = roster.members
    .filter((member) => !member.archived && !ranked.has(member.id))
    .map((member) => ({
      memberId: member.id,
      name: member.accounts[0] ?? member.name,
      tag: member.tag,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));

  return { date: closing?.date ?? null, rows, unranked };
}
