-- 0002_history_and_reviews.sql
-- Finalized Match history, per-player Match records, Session Leaderboard snapshots,
-- and authored Session Reviews with strict Row Level Security (default-deny for anon/authenticated).

-- ============================================================================
-- 1. History & Reviews Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.matches (
  id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL UNIQUE CHECK (seq >= 1),
  match_date DATE NOT NULL,
  result TEXT NOT NULL DEFAULT '',
  winner TEXT CHECK (winner IS NULL OR winner IN ('blue', 'red')),
  duration_sec INTEGER CHECK (duration_sec IS NULL OR duration_sec >= 0),
  game_version TEXT NOT NULL DEFAULT '',
  scoring_rule TEXT NOT NULL DEFAULT '',
  session_standings BOOLEAN NOT NULL DEFAULT false,
  kills_blue INTEGER CHECK (kills_blue IS NULL OR kills_blue >= 0),
  kills_red INTEGER CHECK (kills_red IS NULL OR kills_red >= 0),
  mvp_ref TEXT,
  ace_ref TEXT,
  bans JSONB,
  objectives JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS matches_match_date_seq_idx
  ON public.matches (match_date, seq);

CREATE TABLE IF NOT EXISTS public.match_players (
  match_id TEXT NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  slot_order SMALLINT NOT NULL CHECK (slot_order >= 0),
  participant_ref TEXT NOT NULL,
  player_id TEXT REFERENCES public.players(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  team TEXT CHECK (team IS NULL OR team IN ('blue', 'red')),
  role TEXT NOT NULL DEFAULT '',
  champion TEXT NOT NULL DEFAULT '',
  portrait TEXT,
  kills INTEGER,
  deaths INTEGER,
  assists INTEGER,
  opponent_name TEXT,
  grade TEXT NOT NULL DEFAULT '',
  matchup DOUBLE PRECISION,
  delta DOUBLE PRECISION,
  score_parts JSONB,
  stats JSONB,
  utility JSONB,
  loadout JSONB,
  PRIMARY KEY (match_id, slot_order)
);

CREATE INDEX IF NOT EXISTS match_players_player_id_idx
  ON public.match_players (player_id)
  WHERE player_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS match_players_participant_ref_idx
  ON public.match_players (participant_ref);

CREATE TABLE IF NOT EXISTS public.session_standings (
  match_id TEXT NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  -- Ledger row order, which also decides the order of tied ranks.
  position SMALLINT NOT NULL CHECK (position >= 0),
  rank INTEGER NOT NULL CHECK (rank >= 1),
  participant_ref TEXT NOT NULL,
  player_id TEXT REFERENCES public.players(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  rank_before INTEGER,
  initial_score DOUBLE PRECISION,
  score_before DOUBLE PRECISION,
  score DOUBLE PRECISION NOT NULL,
  games INTEGER,
  pending BOOLEAN NOT NULL DEFAULT false,
  rank_delta INTEGER,
  form TEXT[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (match_id, participant_ref)
);

CREATE UNIQUE INDEX IF NOT EXISTS session_standings_match_position_idx
  ON public.session_standings (match_id, position);

CREATE TABLE IF NOT EXISTS public.session_reviews (
  session_date DATE PRIMARY KEY,
  basis TEXT,
  overview JSONB,
  item_source JSONB,
  reviewed_matches JSONB NOT NULL DEFAULT '{}'::jsonb,
  players JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. Strict Row Level Security (zero anon/authenticated policies)
-- ============================================================================

ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_standings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_reviews ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. Table Privileges (service_role only)
-- ============================================================================

-- New Supabase projects do not give service_role access to new public tables, and
-- bypassing RLS does not replace a missing grant. The REVOKE is for projects that still
-- grant everything by default: there anon also holds TRUNCATE, which RLS does not cover.
REVOKE ALL ON TABLE
  public.matches,
  public.match_players,
  public.session_standings,
  public.session_reviews
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.matches,
  public.match_players,
  public.session_standings,
  public.session_reviews
TO service_role;
