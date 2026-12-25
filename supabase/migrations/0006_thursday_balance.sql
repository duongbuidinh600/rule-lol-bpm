-- A score split has no preset. Keep existing slots and manual lineups intact.
BEGIN;
ALTER TABLE public.daily_lineups ADD COLUMN balance JSONB;
ALTER TABLE public.daily_lineups ADD CONSTRAINT daily_lineups_balance_check CHECK (
  balance IS NULL OR (
    mode = 'custom' AND EXTRACT(ISODOW FROM match_date) = 4 AND
    jsonb_typeof(balance->'players') = 'array' AND
    jsonb_array_length(balance->'players') = 10
  )
);

-- Reuse the existing revision lock and active Member checks. A failed snapshot
-- rolls back the whole confirmation, including its revision.
CREATE FUNCTION public.confirm_score_split(
  p_match_date DATE, p_expected_revision INTEGER,
  p_blue_member_ids TEXT[], p_red_member_ids TEXT[],
  p_balance JSONB, p_admin_user_id UUID
)
RETURNS SETOF public.daily_lineups
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_balance IS NULL OR NOT (p_balance ? 'players') THEN
    RAISE EXCEPTION 'VALIDATION: Thiếu bảng điểm chia đội.' USING DETAIL = 'VALIDATION';
  END IF;
  PERFORM * FROM public.upsert_daily_lineup(
    p_match_date, p_expected_revision, p_blue_member_ids, p_red_member_ids,
    'custom', NULL, p_admin_user_id
  );
  RETURN QUERY UPDATE public.daily_lineups SET balance = p_balance
    WHERE match_date = p_match_date RETURNING *;
END;
$$;
REVOKE ALL ON FUNCTION public.confirm_score_split(DATE, INTEGER, TEXT[], TEXT[], JSONB, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_score_split(DATE, INTEGER, TEXT[], TEXT[], JSONB, UUID)
  TO service_role;
COMMIT;
