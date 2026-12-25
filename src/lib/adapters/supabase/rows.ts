import type {
  BalanceSnapshot,
  ItemSource,
  MatchBans,
  MatchObjectives,
  MatchPlayerLoadout,
  MatchPlayerStats,
  MatchPlayerUtility,
  MatchScoreParts,
  SessionPlayerReview,
} from "@/lib/domain/types";

/* The rows of the tables in `supabase/migrations/`, as the Data API returns them. */

export interface RosterMetaRow {
  id: number;
  revision: number;
  updated_at?: string;
}

export interface PlayerRow {
  id: string;
  name: string;
  source_name: string;
  tag: string;
  tag_key: string | null;
  roles: string[] | null;
  estimated_rank: number | string | null;
  archived: boolean;
  sort_order: number;
  updated_at?: string;
  updated_by?: string | null;
}

export interface PlayerAccountRow {
  player_id: string;
  riot_id: string;
  riot_id_key: string;
  position: number;
}

export interface UnassignedAccountRow {
  riot_id_key: string;
  riot_id: string;
  created_at?: string;
}

export interface DailyLineupRow {
  balance?: BalanceSnapshot | null;
  match_date: string;
  blue_member_ids: string[];
  red_member_ids: string[];
  mode: string;
  blue_slots: number[] | null;
  revision: number;
  updated_at: string;
  updated_by?: string | null;
}

export interface FundEntryRow {
  id: number | string;
  revision: number;
  kind: string;
  amount: number | string;
  delta: number | string;
  balance_after: number | string;
  reason: string;
  created_at: string;
  created_by?: string | null;
}

export interface MatchRow {
  id: string;
  seq: number;
  match_date: string;
  result: string;
  winner: string | null;
  duration_sec: number | null;
  game_version: string;
  scoring_rule: string;
  session_standings: boolean;
  kills_blue: number | null;
  kills_red: number | null;
  mvp_ref: string | null;
  ace_ref: string | null;
  bans: MatchBans | null;
  objectives: MatchObjectives | null;
  created_at?: string;
  updated_at?: string;
}

export interface MatchPlayerRow {
  match_id: string;
  slot_order: number;
  participant_ref: string;
  player_id: string | null;
  display_name: string;
  team: string | null;
  role: string;
  champion: string;
  portrait: string | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  opponent_name: string | null;
  grade: string;
  matchup: number | null;
  delta: number | null;
  score_parts: MatchScoreParts | null;
  stats: MatchPlayerStats | null;
  utility: MatchPlayerUtility | null;
  loadout: MatchPlayerLoadout | null;
}

export interface SessionStandingRow {
  match_id: string;
  position: number;
  rank: number;
  participant_ref: string;
  player_id: string | null;
  display_name: string;
  rank_before: number | null;
  initial_score: number | null;
  score_before: number | null;
  score: number;
  games: number | null;
  pending: boolean;
  rank_delta: number | null;
  form: string[] | null;
}

export interface SessionReviewRow {
  session_date: string;
  basis: string | null;
  overview: string[] | null;
  item_source: ItemSource | null;
  reviewed_matches: Record<string, string> | null;
  players: Record<string, SessionPlayerReview> | null;
  updated_at?: string;
}
