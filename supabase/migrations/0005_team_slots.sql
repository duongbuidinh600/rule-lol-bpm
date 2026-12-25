-- Accept the Dec 25 split and both historical presets. Preserve confirmed sides.
BEGIN;
ALTER TABLE public.daily_lineups DROP CONSTRAINT daily_lineups_mode_blue_slots_check;

-- During a rolling upgrade the old schema stores the new preset implicitly.
UPDATE public.daily_lineups
SET blue_slots = ARRAY[1,3,6,8,10]::smallint[]
WHERE mode = 'slots' AND blue_slots IS NULL AND match_date >= DATE '2026-12-25';

ALTER TABLE public.daily_lineups ADD CONSTRAINT daily_lineups_mode_blue_slots_check CHECK (
  (mode = 'custom' AND blue_slots IS NULL) OR
  (mode = 'slots' AND (
    (blue_slots IS NULL AND match_date < DATE '2026-12-25') OR
    (blue_slots IS NOT NULL AND blue_slots IN (
      ARRAY[1,3,6,8,10]::smallint[],
      ARRAY[1,3,5,8,10]::smallint[],
      ARRAY[1,4,6,7,10]::smallint[]
    ))
  ))
);
COMMIT;
