-- 0001_mutable_entities_and_rpcs.sql
-- Mutable BPM LoL entities, strict Row Level Security (default-deny for anon/authenticated),
-- and three atomic Postgres RPCs enforcing revision-based optimistic locking.

-- ============================================================================
-- 1. Core Mutable Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.roster_meta (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.roster_meta (id, revision)
VALUES (1, 0)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) > 0),
  source_name TEXT NOT NULL CHECK (char_length(btrim(source_name)) > 0),
  tag TEXT NOT NULL DEFAULT '' CHECK (char_length(tag) <= 32),
  tag_key TEXT CHECK (tag_key IS NULL OR char_length(tag_key) > 0),
  roles TEXT[] NOT NULL DEFAULT '{}' CHECK (
    roles <@ ARRAY['TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT']::TEXT[]
  ),
  estimated_rank BIGINT CHECK (estimated_rank IS NULL OR estimated_rank >= 1),
  archived BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID
);

CREATE UNIQUE INDEX IF NOT EXISTS players_active_tag_key_idx
  ON public.players (tag_key)
  WHERE NOT archived AND tag_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.player_accounts (
  player_id TEXT NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  riot_id TEXT NOT NULL CHECK (char_length(riot_id) BETWEEN 3 AND 80),
  riot_id_key TEXT NOT NULL UNIQUE CHECK (char_length(riot_id_key) > 0),
  position INTEGER NOT NULL CHECK (position >= 0),
  PRIMARY KEY (player_id, position)
);

CREATE TABLE IF NOT EXISTS public.unassigned_accounts (
  riot_id_key TEXT PRIMARY KEY CHECK (char_length(riot_id_key) > 0),
  riot_id TEXT NOT NULL CHECK (char_length(riot_id) BETWEEN 3 AND 80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.daily_lineups (
  match_date DATE PRIMARY KEY,
  blue_member_ids TEXT[] NOT NULL CHECK (array_length(blue_member_ids, 1) = 5),
  red_member_ids TEXT[] NOT NULL CHECK (array_length(red_member_ids, 1) = 5),
  mode TEXT NOT NULL CHECK (mode IN ('slots', 'custom')),
  blue_slots SMALLINT[],
  revision INTEGER NOT NULL CHECK (revision >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID,
  CONSTRAINT daily_lineups_mode_blue_slots_check CHECK (
    (mode = 'custom' AND blue_slots IS NULL)
    OR (
      mode = 'slots'
      AND blue_slots IN (
        ARRAY[1, 3, 5, 8, 10]::SMALLINT[],
        ARRAY[1, 4, 6, 7, 10]::SMALLINT[]
      )
    )
  )
);

CREATE TABLE IF NOT EXISTS public.fund_entries (
  id BIGSERIAL PRIMARY KEY,
  revision INTEGER NOT NULL UNIQUE CHECK (revision >= 1),
  kind TEXT NOT NULL CHECK (kind IN ('income', 'expense', 'balance')),
  amount BIGINT NOT NULL CHECK (amount >= 0),
  delta BIGINT NOT NULL,
  balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
  reason TEXT NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

-- ============================================================================
-- 2. Strict Row Level Security (zero anon/authenticated policies)
-- ============================================================================

ALTER TABLE public.roster_meta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.unassigned_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_lineups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fund_entries ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. Table Privileges (service_role only)
-- ============================================================================

-- New Supabase projects do not give service_role access to new public tables, and
-- bypassing RLS does not replace a missing grant. The REVOKE is for projects that still
-- grant everything by default: there anon also holds TRUNCATE, which RLS does not cover.
REVOKE ALL ON TABLE
  public.roster_meta,
  public.players,
  public.player_accounts,
  public.unassigned_accounts,
  public.daily_lineups,
  public.fund_entries
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.roster_meta,
  public.players,
  public.player_accounts,
  public.unassigned_accounts,
  public.daily_lineups,
  public.fund_entries
TO service_role;

REVOKE ALL ON SEQUENCE public.fund_entries_id_seq FROM PUBLIC, anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.fund_entries_id_seq TO service_role;

-- ============================================================================
-- 4. Atomic Postgres RPCs (SECURITY DEFINER, service_role only)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_player_profile(
  p_player_id TEXT,
  p_expected_revision INTEGER,
  p_tag TEXT,
  p_accounts TEXT[],
  p_update_estimated_rank BOOLEAN DEFAULT false,
  p_estimated_rank BIGINT DEFAULT NULL,
  p_admin_user_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_current_revision INTEGER;
  v_next_revision INTEGER;
  v_archived BOOLEAN;
  v_tag TEXT;
  v_tag_key TEXT;
  v_accounts TEXT[] := ARRAY[]::TEXT[];
  v_account_keys TEXT[] := ARRAY[]::TEXT[];
  v_idx INTEGER;
  v_acc TEXT;
  v_acc_key TEXT;
  v_hash_pos INTEGER;
  v_conflict_name TEXT;
  v_conflict_account TEXT;
BEGIN
  -- Serialize all roster mutations through the singleton roster_meta row lock.
  SELECT rm.revision
    INTO v_current_revision
  FROM public.roster_meta rm
  WHERE rm.id = 1
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.roster_meta (id, revision)
    VALUES (1, 0)
    ON CONFLICT (id) DO NOTHING;

    SELECT rm.revision
      INTO v_current_revision
    FROM public.roster_meta rm
    WHERE rm.id = 1
    FOR UPDATE;
  END IF;

  IF p_expected_revision IS NULL OR v_current_revision <> p_expected_revision THEN
    RAISE EXCEPTION 'CONFLICT: Danh sách vừa thay đổi. Hãy mở lại hồ sơ trước khi lưu.'
      USING ERRCODE = 'P0001', DETAIL = 'CONFLICT';
  END IF;

  SELECT p.archived
    INTO v_archived
  FROM public.players p
  WHERE p.id = p_player_id
  FOR UPDATE;

  IF NOT FOUND OR v_archived THEN
    RAISE EXCEPTION 'VALIDATION: Hồ sơ này không thể chỉnh sửa.'
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  IF p_update_estimated_rank
     AND p_estimated_rank IS NOT NULL
     AND (p_estimated_rank < 1 OR p_estimated_rank > 9007199254740991)
  THEN
    RAISE EXCEPTION 'VALIDATION: Hạng dự kiến phải là số nguyên dương.'
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  v_tag := normalize(
    btrim(regexp_replace(btrim(COALESCE(p_tag, '')), '^[#[:space:]]+', '')),
    NFC
  );
  IF char_length(v_tag) > 32 OR v_tag ~ '[[:cntrl:]]' THEN
    RAISE EXCEPTION 'VALIDATION: Tag dùng tối đa 32 ký tự hiển thị.'
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;
  v_tag_key := CASE WHEN v_tag = '' THEN NULL ELSE lower(v_tag) END;

  IF p_accounts IS NOT NULL THEN
    IF COALESCE(array_length(p_accounts, 1), 0) > 30 THEN
      RAISE EXCEPTION 'VALIDATION: Mỗi hồ sơ dùng tối đa 30 Riot ID.'
        USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
    END IF;

    FOR v_idx IN 1..COALESCE(array_length(p_accounts, 1), 0) LOOP
      v_acc := normalize(btrim(COALESCE(p_accounts[v_idx], '')), NFC);
      v_hash_pos := strpos(v_acc, '#');
      IF v_hash_pos <= 1
         OR v_hash_pos = char_length(v_acc)
         OR btrim(left(v_acc, v_hash_pos - 1)) = ''
         OR btrim(substr(v_acc, v_hash_pos + 1)) = ''
         OR strpos(substr(v_acc, v_hash_pos + 1), '#') > 0
         OR char_length(v_acc) > 80
      THEN
        RAISE EXCEPTION 'VALIDATION: Nhập Riot ID theo dạng Tên#TAG.'
          USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
      END IF;

      IF v_acc ~ '[[:cntrl:]]' THEN
        RAISE EXCEPTION 'VALIDATION: Riot ID chứa ký tự không hợp lệ.'
          USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
      END IF;

      v_acc_key := lower(v_acc);
      IF v_acc_key = ANY(v_account_keys) THEN
        RAISE EXCEPTION 'VALIDATION: Danh sách đang có Riot ID bị lặp.'
          USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
      END IF;

      v_accounts := array_append(v_accounts, v_acc);
      v_account_keys := array_append(v_account_keys, v_acc_key);
    END LOOP;
  END IF;

  -- Enforce active NFC tag uniqueness naming the conflicting Member.
  IF v_tag_key IS NOT NULL THEN
    SELECT p.name
      INTO v_conflict_name
    FROM public.players p
    WHERE p.id <> p_player_id
      AND NOT p.archived
      AND p.tag_key = v_tag_key
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'VALIDATION: Tag này đã gắn với %.', v_conflict_name
        USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
    END IF;
  END IF;

  -- Enforce active Riot ID uniqueness naming the conflicting Member.
  IF COALESCE(array_length(v_account_keys, 1), 0) > 0 THEN
    SELECT pa.riot_id, p.name
      INTO v_conflict_account, v_conflict_name
    FROM public.player_accounts pa
    JOIN public.players p ON p.id = pa.player_id
    WHERE pa.player_id <> p_player_id
      AND NOT p.archived
      AND pa.riot_id_key = ANY(v_account_keys)
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'VALIDATION: % đang gắn với %.', v_conflict_account, v_conflict_name
        USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
    END IF;
  END IF;

  -- Move detached Riot IDs into unassigned_accounts.
  INSERT INTO public.unassigned_accounts (riot_id_key, riot_id)
  SELECT pa.riot_id_key, pa.riot_id
  FROM public.player_accounts pa
  WHERE pa.player_id = p_player_id
    AND NOT (pa.riot_id_key = ANY(v_account_keys))
  ON CONFLICT (riot_id_key) DO UPDATE
    SET riot_id = EXCLUDED.riot_id;

  -- A Riot ID that an archived Member holds moves over: riot_id_key is UNIQUE.
  DELETE FROM public.player_accounts pa
  USING public.players p
  WHERE p.id = pa.player_id
    AND p.archived
    AND pa.riot_id_key = ANY(v_account_keys);

  -- Remove newly assigned Riot IDs from unassigned_accounts.
  IF COALESCE(array_length(v_account_keys, 1), 0) > 0 THEN
    DELETE FROM public.unassigned_accounts ua
    WHERE ua.riot_id_key = ANY(v_account_keys);
  END IF;

  -- Replace player_accounts preserving display order (position = 0..N-1).
  DELETE FROM public.player_accounts pa
  WHERE pa.player_id = p_player_id;

  IF COALESCE(array_length(v_accounts, 1), 0) > 0 THEN
    FOR v_idx IN 1..array_length(v_accounts, 1) LOOP
      INSERT INTO public.player_accounts (player_id, riot_id, riot_id_key, position)
      VALUES (p_player_id, v_accounts[v_idx], v_account_keys[v_idx], v_idx - 1);
    END LOOP;
  END IF;

  -- Update player profile; preserve estimated_rank when p_update_estimated_rank is false.
  UPDATE public.players p
  SET
    tag = v_tag,
    tag_key = v_tag_key,
    estimated_rank = CASE
      WHEN p_update_estimated_rank THEN p_estimated_rank
      ELSE p.estimated_rank
    END,
    updated_at = now(),
    updated_by = p_admin_user_id
  WHERE p.id = p_player_id;

  v_next_revision := v_current_revision + 1;
  UPDATE public.roster_meta rm
  SET
    revision = v_next_revision,
    updated_at = now()
  WHERE rm.id = 1;

  RETURN v_next_revision;
END;
$$;

CREATE OR REPLACE FUNCTION public.upsert_daily_lineup(
  p_match_date DATE,
  p_expected_revision INTEGER,
  p_blue_member_ids TEXT[],
  p_red_member_ids TEXT[],
  p_mode TEXT,
  p_blue_slots SMALLINT[] DEFAULT NULL,
  p_admin_user_id UUID DEFAULT NULL
)
RETURNS TABLE (
  match_date DATE,
  blue_member_ids TEXT[],
  red_member_ids TEXT[],
  mode TEXT,
  blue_slots SMALLINT[],
  revision INTEGER,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_all_ids TEXT[];
  v_active_count INTEGER;
BEGIN
  IF p_match_date IS NULL OR p_expected_revision IS NULL OR p_expected_revision < 0 THEN
    RAISE EXCEPTION 'VALIDATION: Ngày thi đấu đã đổi. Hãy tải lại trang để chốt đội hình hôm nay.'
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  IF p_mode = 'custom' THEN
    IF p_blue_slots IS NOT NULL THEN
      RAISE EXCEPTION 'VALIDATION: Suất chia đội không hợp lệ.'
        USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
    END IF;
  ELSIF p_mode = 'slots' THEN
    IF p_blue_slots IS NULL OR NOT (
      p_blue_slots IN (
        ARRAY[1, 3, 5, 8, 10]::SMALLINT[],
        ARRAY[1, 4, 6, 7, 10]::SMALLINT[]
      )
    ) THEN
      RAISE EXCEPTION 'VALIDATION: Suất chia đội không hợp lệ.'
        USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
    END IF;
  ELSE
    RAISE EXCEPTION 'VALIDATION: Suất chia đội không hợp lệ.'
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  IF p_blue_member_ids IS NULL
     OR p_red_member_ids IS NULL
     OR array_length(p_blue_member_ids, 1) IS DISTINCT FROM 5
     OR array_length(p_red_member_ids, 1) IS DISTINCT FROM 5
  THEN
    RAISE EXCEPTION 'VALIDATION: Mỗi đội cần đúng 5 người.'
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  v_all_ids := p_blue_member_ids || p_red_member_ids;

  SELECT COUNT(DISTINCT p.id)
    INTO v_active_count
  FROM public.players p
  WHERE p.id = ANY(v_all_ids)
    AND NOT p.archived;

  IF v_active_count <> 10 THEN
    RAISE EXCEPTION 'VALIDATION: Cần 10 thành viên khác nhau trong danh sách hiện tại.'
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  IF p_expected_revision = 0 THEN
    RETURN QUERY
    INSERT INTO public.daily_lineups (
      match_date,
      blue_member_ids,
      red_member_ids,
      mode,
      blue_slots,
      revision,
      updated_at,
      updated_by
    )
    VALUES (
      p_match_date,
      p_blue_member_ids,
      p_red_member_ids,
      p_mode,
      p_blue_slots,
      1,
      now(),
      p_admin_user_id
    )
    ON CONFLICT (match_date) DO NOTHING
    RETURNING
      public.daily_lineups.match_date,
      public.daily_lineups.blue_member_ids,
      public.daily_lineups.red_member_ids,
      public.daily_lineups.mode,
      public.daily_lineups.blue_slots,
      public.daily_lineups.revision,
      public.daily_lineups.updated_at;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'CONFLICT: Đội hình đã thay đổi. Hãy xem bản đã chốt trước khi cập nhật.'
        USING ERRCODE = 'P0001', DETAIL = 'CONFLICT';
    END IF;
    RETURN;
  END IF;

  RETURN QUERY
  UPDATE public.daily_lineups dl
  SET
    blue_member_ids = p_blue_member_ids,
    red_member_ids = p_red_member_ids,
    mode = p_mode,
    blue_slots = p_blue_slots,
    revision = dl.revision + 1,
    updated_at = now(),
    updated_by = p_admin_user_id
  WHERE dl.match_date = p_match_date
    AND dl.revision = p_expected_revision
  RETURNING
    dl.match_date,
    dl.blue_member_ids,
    dl.red_member_ids,
    dl.mode,
    dl.blue_slots,
    dl.revision,
    dl.updated_at;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CONFLICT: Đội hình đã thay đổi. Hãy xem bản đã chốt trước khi cập nhật.'
      USING ERRCODE = 'P0001', DETAIL = 'CONFLICT';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.append_fund_entry(
  p_kind TEXT,
  p_amount BIGINT,
  p_reason TEXT,
  p_expected_revision INTEGER,
  p_admin_user_id UUID DEFAULT NULL
)
RETURNS TABLE (
  id BIGINT,
  revision INTEGER,
  kind TEXT,
  amount BIGINT,
  delta BIGINT,
  balance_after BIGINT,
  reason TEXT,
  created_at TIMESTAMPTZ,
  created_by UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_reason TEXT;
  v_min_amount BIGINT;
  v_current_revision INTEGER;
  v_current_balance BIGINT;
  v_before BIGINT;
  v_balance_after BIGINT;
  v_delta BIGINT;
BEGIN
  v_reason := btrim(COALESCE(p_reason, ''));
  IF char_length(v_reason) < 1 OR char_length(v_reason) > 200 THEN
    RAISE EXCEPTION 'VALIDATION: Nhập lý do từ 1 đến 200 ký tự.'
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  IF p_kind IS NULL OR p_kind NOT IN ('income', 'expense', 'balance') THEN
    RAISE EXCEPTION 'VALIDATION: Khoản thu chi không hợp lệ.'
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  v_min_amount := CASE WHEN p_kind = 'balance' THEN 0 ELSE 1 END;
  IF p_amount IS NULL
     OR p_amount < v_min_amount
     OR p_amount > 9007199254740991
     OR p_expected_revision IS NULL
     OR p_expected_revision < 0
  THEN
    RAISE EXCEPTION 'VALIDATION: Khoản thu chi không hợp lệ.'
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  -- Serialize all append-only Team Fund writes.
  PERFORM pg_advisory_xact_lock(hashtextextended('public.fund_entries', 0));

  SELECT fe.revision, fe.balance_after
    INTO v_current_revision, v_current_balance
  FROM public.fund_entries fe
  ORDER BY fe.revision DESC
  LIMIT 1;

  IF NOT FOUND THEN
    v_current_revision := 0;
    v_current_balance := NULL;
  END IF;

  IF p_expected_revision <> v_current_revision THEN
    RAISE EXCEPTION 'CONFLICT: Quỹ vừa thay đổi. Hãy kiểm tra số dư rồi nhập lại.'
      USING ERRCODE = 'P0001', DETAIL = 'CONFLICT';
  END IF;

  v_before := COALESCE(v_current_balance, 0);
  IF p_kind = 'balance' THEN
    v_balance_after := p_amount;
  ELSIF p_kind = 'income' THEN
    v_balance_after := v_before + p_amount;
  ELSE
    v_balance_after := v_before - p_amount;
  END IF;
  v_delta := v_balance_after - v_before;

  IF v_balance_after < 0
     OR v_balance_after > 9007199254740991
     OR (v_current_balance IS NOT NULL AND v_current_balance = v_balance_after)
  THEN
    RAISE EXCEPTION 'VALIDATION: Kiểm tra lại số tiền và số dư quỹ.'
      USING ERRCODE = 'P0001', DETAIL = 'VALIDATION';
  END IF;

  RETURN QUERY
  INSERT INTO public.fund_entries (
    revision,
    kind,
    amount,
    delta,
    balance_after,
    reason,
    created_by
  )
  VALUES (
    v_current_revision + 1,
    p_kind,
    p_amount,
    v_delta,
    v_balance_after,
    v_reason,
    p_admin_user_id
  )
  RETURNING
    public.fund_entries.id,
    public.fund_entries.revision,
    public.fund_entries.kind,
    public.fund_entries.amount,
    public.fund_entries.delta,
    public.fund_entries.balance_after,
    public.fund_entries.reason,
    public.fund_entries.created_at,
    public.fund_entries.created_by;
END;
$$;

REVOKE ALL ON FUNCTION public.update_player_profile(TEXT, INTEGER, TEXT, TEXT[], BOOLEAN, BIGINT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_player_profile(TEXT, INTEGER, TEXT, TEXT[], BOOLEAN, BIGINT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.upsert_daily_lineup(DATE, INTEGER, TEXT[], TEXT[], TEXT, SMALLINT[], UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_daily_lineup(DATE, INTEGER, TEXT[], TEXT[], TEXT, SMALLINT[], UUID) TO service_role;

REVOKE ALL ON FUNCTION public.append_fund_entry(TEXT, BIGINT, TEXT, INTEGER, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.append_fund_entry(TEXT, BIGINT, TEXT, INTEGER, UUID) TO service_role;
