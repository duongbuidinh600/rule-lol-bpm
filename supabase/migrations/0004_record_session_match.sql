-- 0004_record_session_match.sql
-- Lets the Admin MCP server add a Match to the open Session, correct or remove it,
-- and close the Session (ADR 0004), without rewriting the history the way replace_match_history does.

-- The Markdown entry of a Match that is not in the ledger file yet. The history import
-- writes NULL: what it imports is in the ledger.
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS ledger_entry TEXT;

CREATE OR REPLACE FUNCTION public.save_session_match(
  p_match JSONB,
  p_players JSONB,
  p_standings JSONB,
  p_ledger_entry TEXT,
  p_expected_version TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id TEXT := p_match ->> 'id';
  v_seq INTEGER := (p_match ->> 'seq')::INTEGER;
BEGIN
  -- The same lock as replace_match_history.
  PERFORM pg_advisory_xact_lock(hashtextextended('public.matches', 0));

  -- An empty version stands for an empty history.
  IF (SELECT max(updated_at) FROM public.matches)
     IS DISTINCT FROM NULLIF(p_expected_version, '')::TIMESTAMPTZ THEN
    RAISE EXCEPTION 'CONFLICT: The Match history changed in the meantime.'
      USING ERRCODE = 'P0001', DETAIL = 'CONFLICT';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.matches WHERE session_standings AND seq >= v_seq
  ) THEN
    RAISE EXCEPTION 'VALIDATION: The Session of % is closed.', v_id
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  IF jsonb_array_length(p_players) <> 10 OR COALESCE(p_ledger_entry, '') = '' THEN
    RAISE EXCEPTION 'VALIDATION: % is incomplete.', v_id
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  -- Player and standing rows go with their Match (ON DELETE CASCADE).
  DELETE FROM public.matches WHERE id = v_id AND seq = v_seq;

  INSERT INTO public.matches (
    id, seq, match_date, result, winner, duration_sec, game_version, scoring_rule,
    session_standings, kills_blue, kills_red, mvp_ref, ace_ref, bans, objectives,
    ledger_entry, updated_at
  )
  SELECT
    id, seq, match_date, result, winner, duration_sec, game_version, scoring_rule,
    session_standings, kills_blue, kills_red, mvp_ref, ace_ref, bans, objectives,
    p_ledger_entry, clock_timestamp()
  FROM jsonb_populate_record(NULL::public.matches, p_match);

  INSERT INTO public.match_players
  SELECT * FROM jsonb_populate_recordset(NULL::public.match_players, p_players);

  INSERT INTO public.session_standings
  SELECT * FROM jsonb_populate_recordset(NULL::public.session_standings, p_standings);
END;
$$;

REVOKE ALL ON FUNCTION public.save_session_match(JSONB, JSONB, JSONB, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_session_match(JSONB, JSONB, JSONB, TEXT, TEXT) TO service_role;

-- Takes a Match recorded by mistake out of the open Session.
CREATE OR REPLACE FUNCTION public.remove_session_match(
  p_id TEXT,
  p_expected_version TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq INTEGER;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('public.matches', 0));

  IF (SELECT max(updated_at) FROM public.matches)
     IS DISTINCT FROM NULLIF(p_expected_version, '')::TIMESTAMPTZ THEN
    RAISE EXCEPTION 'CONFLICT: The Match history changed in the meantime.'
      USING ERRCODE = 'P0001', DETAIL = 'CONFLICT';
  END IF;

  SELECT seq INTO v_seq FROM public.matches WHERE id = p_id;
  IF v_seq IS NULL THEN
    RAISE EXCEPTION 'VALIDATION: % is not stored.', p_id
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.matches WHERE session_standings AND seq >= v_seq
  ) THEN
    RAISE EXCEPTION 'VALIDATION: The Session of % is closed.', p_id
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  DELETE FROM public.matches WHERE id = p_id;
  -- The version is the newest change, and must not go back to an earlier one.
  UPDATE public.matches SET updated_at = clock_timestamp()
  WHERE seq = (SELECT max(seq) FROM public.matches);
END;
$$;

REVOKE ALL ON FUNCTION public.remove_session_match(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remove_session_match(TEXT, TEXT) TO service_role;
