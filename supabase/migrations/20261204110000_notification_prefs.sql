-- Notification foundation, server half (slice N1): what each learner wants to be notified about, what the server
-- already sent today, and what the phone says it has planned today. Nothing reads these tables yet (the apps and the
-- send-push gate arrive in later slices), so this migration changes no behaviour.
--
--   notification_prefs        one row per learner who ever changed a setting: one switch per kind plus the time of
--                             the single shared "time to study" reminder. NO row = the defaults below; a new learner
--                             needs no write. Read with get_my_notification_prefs(), written with
--                             set_my_notification_prefs(_patch) (known keys only, validated, last write wins).
--   notification_log          one row per learner per server push that was actually sent (no text, no title, no
--                             names): the server's half of the "at most 2 a day" count. Server-only.
--   notification_local_plan   how many local notifications the learner's phone last said it has planned for a local
--                             day: the phone's half of the same count. Written only by report_local_plan().
--
-- Quiet hours (21:30-08:00 local) and the daily cap (2) are policy constants in the planner and the gate, NOT columns.
-- The study-time default is 18:00 (1080): the owner's confirmation of 2026-11-28 ("default 6 pm") replaces the
-- design's 20:00; the picker allows 08:00..21:00 in 15 minute steps so a study reminder can never land in quiet hours.
--
-- `rehearsal` and `hearts` default to OFF: a new kind never silently opts an existing learner in.
-- A switch on does not override the operating system: no OS permission, no notification, whatever these say.
--
-- Rollback (nothing depends on it yet):
--   SELECT cron.unschedule('notification-log-prune');
--   DROP FUNCTION public.prune_notification_log(), public.report_local_plan(jsonb),
--     public.set_my_notification_prefs(jsonb), public.get_my_notification_prefs();
--   DROP TABLE public.notification_local_plan, public.notification_log, public.notification_prefs;

-- ---- notification_prefs ----
CREATE TABLE public.notification_prefs (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  streak boolean NOT NULL DEFAULT true,
  practice boolean NOT NULL DEFAULT true,
  rehearsal boolean NOT NULL DEFAULT false,
  hearts boolean NOT NULL DEFAULT false,
  recap boolean NOT NULL DEFAULT true,
  friends boolean NOT NULL DEFAULT true,
  -- Minutes after local midnight: 08:00 to 21:00, a multiple of 15. Default 18:00.
  study_minute smallint NOT NULL DEFAULT 1080
    CONSTRAINT notification_prefs_study_minute_ok CHECK (study_minute BETWEEN 480 AND 1260 AND study_minute % 15 = 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notification_prefs ENABLE ROW LEVEL SECURITY;
-- Reads of the own row only. Writes are NOT backed by a policy on purpose: they go through set_my_notification_prefs.
CREATE POLICY notification_prefs_select_own ON public.notification_prefs
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
REVOKE ALL ON public.notification_prefs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.notification_prefs TO authenticated;
GRANT ALL ON public.notification_prefs TO service_role;

-- ---- notification_log (server only) ----
-- client-grants: none public.notification_log
CREATE TABLE public.notification_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- What kind of push (nudge, gift, duel, overtake, product, ...). A short lower-case word, never text.
  type text NOT NULL CONSTRAINT notification_log_type_ok CHECK (type ~ '^[a-z_]{1,32}$'),
  -- The learner's own calendar day at the time of the send (the gate counts per learner-local day).
  local_day date NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_log_user_day_idx ON public.notification_log (user_id, local_day);
CREATE INDEX notification_log_sent_at_idx ON public.notification_log (sent_at);
ALTER TABLE public.notification_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_log FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.notification_log TO service_role;

-- ---- notification_local_plan ----
CREATE TABLE public.notification_local_plan (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  local_day date NOT NULL,
  planned smallint NOT NULL CONSTRAINT notification_local_plan_planned_ok CHECK (planned BETWEEN 0 AND 2),
  reported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, local_day)
);
ALTER TABLE public.notification_local_plan ENABLE ROW LEVEL SECURITY;
CREATE POLICY notification_local_plan_select_own ON public.notification_local_plan
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
REVOKE ALL ON public.notification_local_plan FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.notification_local_plan TO authenticated;
GRANT ALL ON public.notification_local_plan TO service_role;

-- ---- get_my_notification_prefs ----
-- The caller's switches; the defaults (the same values as the column defaults, a test pins that) when there is no row.
CREATE FUNCTION public.get_my_notification_prefs()
RETURNS TABLE (
  streak boolean, practice boolean, rehearsal boolean, hearts boolean, recap boolean, friends boolean,
  study_minute integer, updated_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'get_my_notification_prefs: not signed in' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT p.streak, p.practice, p.rehearsal, p.hearts, p.recap, p.friends, p.study_minute::integer, p.updated_at
      FROM public.notification_prefs AS p WHERE p.user_id = me;
  IF NOT FOUND THEN
    RETURN QUERY SELECT true, true, false, false, true, true, 1080, NULL::timestamptz;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_notification_prefs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_notification_prefs() TO authenticated, service_role;

-- ---- set_my_notification_prefs ----
-- _patch is a JSON object of only the keys to change: streak, practice, rehearsal, hearts, recap, friends (true or
-- false, not a string) and study_minute (a whole number, 480..1260, a multiple of 15). Anything else, including an
-- unknown key, a null, a wrong type or an out-of-range time, is refused with 22023 and nothing is written. An empty
-- object changes nothing. Last write wins. Returns the full row after the write.
CREATE FUNCTION public.set_my_notification_prefs(_patch jsonb)
RETURNS TABLE (
  streak boolean, practice boolean, rehearsal boolean, hearts boolean, recap boolean, friends boolean,
  study_minute integer, updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  me uuid := auth.uid();
  k text;
  v jsonb;
  minute numeric;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'set_my_notification_prefs: not signed in' USING ERRCODE = '42501';
  END IF;
  IF _patch IS NULL OR jsonb_typeof(_patch) <> 'object' THEN
    RAISE EXCEPTION 'set_my_notification_prefs: the patch must be a JSON object' USING ERRCODE = '22023';
  END IF;

  FOR k IN SELECT jsonb_object_keys(_patch) LOOP
    v := _patch -> k;
    IF k IN ('streak', 'practice', 'rehearsal', 'hearts', 'recap', 'friends') THEN
      IF jsonb_typeof(v) <> 'boolean' THEN
        RAISE EXCEPTION 'set_my_notification_prefs: % must be true or false', k USING ERRCODE = '22023';
      END IF;
    ELSIF k = 'study_minute' THEN
      IF jsonb_typeof(v) <> 'number' THEN
        RAISE EXCEPTION 'set_my_notification_prefs: study_minute must be a number' USING ERRCODE = '22023';
      END IF;
      minute := (v #>> '{}')::numeric;
      IF minute <> trunc(minute) OR minute < 480 OR minute > 1260 OR minute % 15 <> 0 THEN
        RAISE EXCEPTION 'set_my_notification_prefs: study_minute must be 480..1260 in steps of 15'
          USING ERRCODE = '22023';
      END IF;
    ELSE
      RAISE EXCEPTION 'set_my_notification_prefs: unknown key %', k USING ERRCODE = '22023';
    END IF;
  END LOOP;

  IF _patch = '{}'::jsonb THEN
    RETURN QUERY SELECT * FROM public.get_my_notification_prefs();
    RETURN;
  END IF;

  INSERT INTO public.notification_prefs AS t (user_id, streak, practice, rehearsal, hearts, recap, friends, study_minute)
  VALUES (
    me,
    coalesce((_patch ->> 'streak')::boolean, true),
    coalesce((_patch ->> 'practice')::boolean, true),
    coalesce((_patch ->> 'rehearsal')::boolean, false),
    coalesce((_patch ->> 'hearts')::boolean, false),
    coalesce((_patch ->> 'recap')::boolean, true),
    coalesce((_patch ->> 'friends')::boolean, true),
    coalesce(((_patch ->> 'study_minute')::numeric)::smallint, 1080::smallint)
  )
  ON CONFLICT (user_id) DO UPDATE SET
    streak = CASE WHEN _patch ? 'streak' THEN excluded.streak ELSE t.streak END,
    practice = CASE WHEN _patch ? 'practice' THEN excluded.practice ELSE t.practice END,
    rehearsal = CASE WHEN _patch ? 'rehearsal' THEN excluded.rehearsal ELSE t.rehearsal END,
    hearts = CASE WHEN _patch ? 'hearts' THEN excluded.hearts ELSE t.hearts END,
    recap = CASE WHEN _patch ? 'recap' THEN excluded.recap ELSE t.recap END,
    friends = CASE WHEN _patch ? 'friends' THEN excluded.friends ELSE t.friends END,
    study_minute = CASE WHEN _patch ? 'study_minute' THEN excluded.study_minute ELSE t.study_minute END,
    updated_at = now();

  RETURN QUERY
    SELECT p.streak, p.practice, p.rehearsal, p.hearts, p.recap, p.friends, p.study_minute::integer, p.updated_at
      FROM public.notification_prefs AS p WHERE p.user_id = me;
END;
$$;
REVOKE ALL ON FUNCTION public.set_my_notification_prefs(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_notification_prefs(jsonb) TO authenticated, service_role;

-- ---- report_local_plan ----
-- The phone's report after every re-plan: [{"day":"2026-12-05","planned":2}, ...], at most 2 entries, each a
-- distinct date that is the caller's local today or tomorrow (by the stored learner time zone, UTC when none), planned
-- 0..2. Anything else is refused with 22023 and NOTHING is written (all entries are checked first). Only the caller's
-- own rows can be written (the user id is never an argument). Returns how many days were written. A phone that has not
-- been opened has not reported, so the server's count is a best-effort bound, not a guarantee.
CREATE FUNCTION public.report_local_plan(_days jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  zone text;
  today date;
  item jsonb;
  d date;
  amount numeric;
  seen date[] := ARRAY[]::date[];
  planned_for date[] := ARRAY[]::date[];
  amounts smallint[] := ARRAY[]::smallint[];
  i integer;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'report_local_plan: not signed in' USING ERRCODE = '42501';
  END IF;
  IF _days IS NULL OR jsonb_typeof(_days) <> 'array' OR jsonb_array_length(_days) > 2 THEN
    RAISE EXCEPTION 'report_local_plan: send at most two {day, planned} entries' USING ERRCODE = '22023';
  END IF;

  SELECT z.time_zone INTO zone FROM public.learner_time_zones AS z WHERE z.user_id = me;
  today := (now() AT TIME ZONE coalesce(zone, 'UTC'))::date;

  FOR item IN SELECT e FROM jsonb_array_elements(_days) AS e LOOP
    IF jsonb_typeof(item) <> 'object'
       OR (SELECT count(*) FROM jsonb_object_keys(item)) <> 2
       OR NOT (item ? 'day') OR NOT (item ? 'planned')
       OR jsonb_typeof(item -> 'day') <> 'string' OR jsonb_typeof(item -> 'planned') <> 'number'
       OR (item ->> 'day') !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION 'report_local_plan: each entry is {"day": "YYYY-MM-DD", "planned": 0..2}' USING ERRCODE = '22023';
    END IF;
    BEGIN
      d := (item ->> 'day')::date;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'report_local_plan: not a real date' USING ERRCODE = '22023';
    END;
    amount := (item #>> '{planned}')::numeric;
    IF amount <> trunc(amount) OR amount < 0 OR amount > 2 THEN
      RAISE EXCEPTION 'report_local_plan: planned must be 0, 1 or 2' USING ERRCODE = '22023';
    END IF;
    IF d NOT IN (today, today + 1) THEN
      RAISE EXCEPTION 'report_local_plan: only today and tomorrow can be reported' USING ERRCODE = '22023';
    END IF;
    IF d = ANY (seen) THEN
      RAISE EXCEPTION 'report_local_plan: a day appears twice' USING ERRCODE = '22023';
    END IF;
    seen := seen || d;
    planned_for := planned_for || d;
    amounts := amounts || amount::smallint;
  END LOOP;

  FOR i IN 1 .. coalesce(array_length(planned_for, 1), 0) LOOP
    INSERT INTO public.notification_local_plan AS t (user_id, local_day, planned)
    VALUES (me, planned_for[i], amounts[i])
    ON CONFLICT (user_id, local_day) DO UPDATE SET planned = excluded.planned, reported_at = now();
  END LOOP;
  RETURN coalesce(array_length(planned_for, 1), 0);
END;
$$;
REVOKE ALL ON FUNCTION public.report_local_plan(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_local_plan(jsonb) TO authenticated, service_role;

-- ---- retention ----
-- notification_log keeps 14 days (the gate only ever counts today and the last week); a phone's report is meaningless
-- after a few days, so notification_local_plan keeps 14 days too. Returns the number of rows removed.
-- A separate daily job rather than another block in run_maintenance_sweep: that function is shared by many migrations
-- and a test pins which migration last defines it, so a plain job keeps this slice from touching it. (cron is absent in
-- a plain Postgres, so a database without the extension skips the schedule.)
CREATE FUNCTION public.prune_notification_log() RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  removed integer := 0;
  n integer;
BEGIN
  DELETE FROM public.notification_log WHERE sent_at < now() - interval '14 days';
  GET DIAGNOSTICS n = ROW_COUNT;
  removed := removed + n;
  DELETE FROM public.notification_local_plan WHERE reported_at < now() - interval '14 days';
  GET DIAGNOSTICS n = ROW_COUNT;
  removed := removed + n;
  RETURN removed;
END;
$$;
REVOKE ALL ON FUNCTION public.prune_notification_log() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_notification_log() TO service_role;

DO $$
BEGIN
  IF to_regnamespace('cron') IS NOT NULL THEN
    PERFORM cron.schedule('notification-log-prune', '41 3 * * *', 'SELECT public.prune_notification_log()');
  END IF;
END
$$;
