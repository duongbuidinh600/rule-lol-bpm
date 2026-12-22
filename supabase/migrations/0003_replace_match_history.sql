-- 0003_replace_match_history.sql
-- The Markdown ledger is the full Match history. This RPC makes the stored Matches equal
-- to it in one transaction: any failure leaves the previous history as it was.

CREATE OR REPLACE FUNCTION public.replace_match_history(
  p_matches JSONB,
  p_players JSONB,
  p_standings JSONB,
  p_allow_removal BOOLEAN DEFAULT false
)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_removed TEXT[];
BEGIN
  -- Two imports must not interleave. Readers are not blocked.
  PERFORM pg_advisory_xact_lock(hashtextextended('public.matches', 0));

  SELECT COALESCE(array_agg(m.id ORDER BY m.seq), '{}')
    INTO v_removed
  FROM public.matches m
  WHERE NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_matches) AS next_match
    WHERE next_match ->> 'id' = m.id
  );

  IF cardinality(v_removed) > 0 AND NOT COALESCE(p_allow_removal, false) THEN
    RAISE EXCEPTION 'VALIDATION: Import would remove % stored Match(es): %. Nothing was changed. If the ledger is right, run the import again with --allow-removal.',
      cardinality(v_removed), array_to_string(v_removed, ', ')
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  -- Rewriting every row lets Match IDs and ledger positions change freely. Player and
  -- standing rows go with their Match (ON DELETE CASCADE). Supabase's API roles refuse a
  -- DELETE without WHERE, also inside a function.
  DELETE FROM public.matches WHERE id IS NOT NULL;

  INSERT INTO public.matches (
    id, seq, match_date, result, winner, duration_sec, game_version, scoring_rule,
    session_standings, kills_blue, kills_red, mvp_ref, ace_ref, bans, objectives
  )
  SELECT
    id, seq, match_date, result, winner, duration_sec, game_version, scoring_rule,
    session_standings, kills_blue, kills_red, mvp_ref, ace_ref, bans, objectives
  FROM jsonb_populate_recordset(NULL::public.matches, p_matches);

  INSERT INTO public.match_players
  SELECT * FROM jsonb_populate_recordset(NULL::public.match_players, p_players);

  INSERT INTO public.session_standings
  SELECT * FROM jsonb_populate_recordset(NULL::public.session_standings, p_standings);

  RETURN v_removed;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_match_history(JSONB, JSONB, JSONB, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_match_history(JSONB, JSONB, JSONB, BOOLEAN) TO service_role;
