-- Rehearsals v4, slice A: journeys (a hand-written list of rehearsals planned against one date).
--
-- A journey step is an ordinary rehearsal with a label. The learner's instance is two small tables; the template (the
-- step list and wording) lives in code, so this file never holds a step's text.
--
--   journeys           one row per journey a learner started. One ACTIVE journey per learner across courses (partial
--                      unique index; the loser of a double start gets 23505). anchor_date NULL = "not sure yet".
--   journey_free_used  the "first step free, ever" marker. No foreign key to journeys or rehearsals, so deleting a
--                      journey never gives the free step back. Separate from rehearsal_free_used.
--   rehearsals         gains journey_id / journey_step (both null or both set) and at most one ACTIVE row per step.
--
-- Cap: journey rows sit OUTSIDE the cap of 3. create_rehearsal keeps its 9-argument signature; its count gains
-- `AND r.journey_id IS NULL`, nothing else changes. start_journey_step takes the SAME per-learner advisory lock key and
-- never checks the cap, but allows only one journey rehearsal with fewer than three stages done at a time, so journey
-- rows cannot pile up (a journey has at most 8 steps).
--
-- Closing: a journey row with fewer than three (non-hard-mode) stages done is never closed by time. Once its three
-- stages are done it falls under the ordinary 7-day (dated) / 30-day (undated) rules. A stage count survives a close
-- because it is read from rehearsal_runs, which a close does not remove.
--
-- Depends on 20261129110000 (close_rehearsal, move_rehearsal, tutor_memory), 20261130100000 (close_stale_rehearsals),
-- 20261202100000 (rehearsal_runs.hard_mode) and 20261204100000 (create_rehearsal with _max_active). It must sort after
-- all of them and after 20261204120000 (newest at the time of writing).
--
-- Every function is service-role only (the server checks the switch, Pro and the template first).
--
-- Rollback: DROP FUNCTION public.delete_journey(uuid, uuid), public.end_journey(uuid, uuid),
--             public.skip_journey_step(uuid, uuid, text, boolean), public.set_journey_date(uuid, uuid, date, jsonb),
--             public.start_journey_step(uuid, uuid, text, text, text, date, text, jsonb, boolean),
--             public.create_journey(uuid, text, text, date);
--           re-run create_rehearsal from 20261204100000 and close_stale_rehearsals from 20261130100000;
--           ALTER TABLE public.rehearsals DROP COLUMN journey_step, DROP COLUMN journey_id;
--           DROP TABLE public.journey_free_used; DROP TABLE public.journeys;

-- ---- journeys ----
CREATE TABLE public.journeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Checked in code against the registry; the shape only here, so adding a journey needs no migration.
  template_id text NOT NULL CONSTRAINT journeys_template_id_ok CHECK (template_id ~ '^[a-z][a-z0-9-]{1,39}$'),
  course text NOT NULL CHECK (course IN ('en', 'fr', 'es')),
  anchor_date date,
  skipped_steps text[] NOT NULL DEFAULT '{}' CONSTRAINT journeys_skipped_steps_ok CHECK (cardinality(skipped_steps) <= 8),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
-- One active journey per learner, across courses. A unique index is right here (the limit is exactly one).
CREATE UNIQUE INDEX journeys_one_active_idx ON public.journeys (user_id) WHERE status = 'active';
ALTER TABLE public.journeys ENABLE ROW LEVEL SECURITY;
CREATE POLICY journeys_select_own ON public.journeys
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
REVOKE ALL ON public.journeys FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.journeys TO authenticated;
GRANT ALL ON public.journeys TO service_role;

-- ---- journey_free_used ----
CREATE TABLE public.journey_free_used (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  used_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.journey_free_used ENABLE ROW LEVEL SECURITY;
CREATE POLICY journey_free_used_select_own ON public.journey_free_used
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
REVOKE ALL ON public.journey_free_used FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.journey_free_used TO authenticated;
GRANT ALL ON public.journey_free_used TO service_role;

-- ---- rehearsals: the label ----
-- Existing rows keep both columns null. RLS and grants on rehearsals are unchanged (own-row SELECT; writes by server).
ALTER TABLE public.rehearsals
  ADD COLUMN journey_id uuid REFERENCES public.journeys(id) ON DELETE CASCADE,
  ADD COLUMN journey_step text,
  ADD CONSTRAINT rehearsals_journey_label_ok CHECK ((journey_id IS NULL) = (journey_step IS NULL)),
  ADD CONSTRAINT rehearsals_journey_step_ok CHECK (journey_step IS NULL OR journey_step ~ '^[a-z][a-z0-9_]{0,23}$');
-- A step has at most one active rehearsal.
CREATE UNIQUE INDEX rehearsals_journey_step_active_idx ON public.rehearsals (journey_id, journey_step)
  WHERE status = 'active';
CREATE INDEX rehearsals_journey_idx ON public.rehearsals (journey_id) WHERE journey_id IS NOT NULL;

-- ---------------------------------------------------------------------------------------------------------------
-- create_rehearsal: 20261204100000's body with ONE change, the count ignores journey rows.
-- ---------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_rehearsal(
  _user_id uuid,
  _course text,
  _event_kind text,
  _event_date date,
  _counterpart text,
  _worries text,
  _brief jsonb,
  _free boolean,
  _max_active integer DEFAULT 1
)
RETURNS public.rehearsals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  made public.rehearsals;
  taken integer;
  active_now integer;
BEGIN
  IF _user_id IS NULL OR _free IS NULL OR _max_active IS NULL OR _max_active < 1 THEN
    RAISE EXCEPTION 'create_rehearsal: missing argument' USING ERRCODE = '22023';
  END IF;
  -- One lock per learner, held to the end of the transaction: the count below and the insert are one step.
  PERFORM pg_advisory_xact_lock(hashtextextended('rehearsals:' || _user_id::text, 0));
  SELECT count(*) INTO active_now FROM public.rehearsals AS r
    WHERE r.user_id = _user_id AND r.course = _course AND r.status = 'active' AND r.journey_id IS NULL;
  IF active_now >= _max_active THEN
    RAISE EXCEPTION 'rehearsal_active_limit' USING ERRCODE = '23505';
  END IF;
  IF _free THEN
    INSERT INTO public.rehearsal_free_used (user_id) VALUES (_user_id) ON CONFLICT (user_id) DO NOTHING;
    GET DIAGNOSTICS taken = ROW_COUNT;
    IF taken = 0 THEN
      RAISE EXCEPTION 'rehearsal_free_used' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  INSERT INTO public.rehearsals (user_id, course, event_kind, event_date, counterpart, worries, brief, free)
  VALUES (_user_id, _course, _event_kind, _event_date, _counterpart, _worries, _brief, _free)
  RETURNING * INTO made;
  RETURN made;
END;
$$;
-- Restated (CREATE OR REPLACE keeps them): who may call it is service_role only.
REVOKE ALL ON FUNCTION public.create_rehearsal(uuid, text, text, date, text, text, jsonb, boolean, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_rehearsal(uuid, text, text, date, text, text, jsonb, boolean, integer)
  TO service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- close_stale_rehearsals: 20261130100000's body, plus the journey exemption. A journey row closes only once its three
-- stages are done (hard-mode runs do not count as stages) AND the ordinary dated / undated rule says so.
-- ---------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.close_stale_rehearsals(_user_id uuid, _today date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  closed integer;
BEGIN
  IF _today IS NULL THEN
    RAISE EXCEPTION 'close_stale_rehearsals: a day is required' USING ERRCODE = '22023';
  END IF;
  UPDATE public.rehearsals AS r
    SET status = 'done', closed_at = now(), outcome = '{"choice":"none"}'::jsonb
    WHERE r.status = 'active'
      AND (_user_id IS NULL OR r.user_id = _user_id)
      AND (
        r.journey_id IS NULL
        OR (
          SELECT count(DISTINCT x.stage) FROM public.rehearsal_runs AS x
            WHERE x.rehearsal_id = r.id AND NOT x.hard_mode
        ) >= 3
      )
      AND (
        (r.event_date IS NOT NULL AND r.event_date + 7 <= _today)
        OR (
          r.event_date IS NULL
          AND greatest(
                r.created_at,
                coalesce((SELECT max(x.finished_at) FROM public.rehearsal_runs AS x WHERE x.rehearsal_id = r.id), r.created_at)
              ) <= now() - interval '30 days'
        )
      );
  GET DIAGNOSTICS closed = ROW_COUNT;
  RETURN closed;
END;
$$;
REVOKE ALL ON FUNCTION public.close_stale_rehearsals(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.close_stale_rehearsals(uuid, date) TO service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- The journey writes.
-- ---------------------------------------------------------------------------------------------------------------

-- Starts a journey. A second active journey for the learner violates journeys_one_active_idx (23505).
CREATE FUNCTION public.create_journey(_user_id uuid, _template_id text, _course text, _anchor date)
RETURNS public.journeys
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  made public.journeys;
BEGIN
  IF _user_id IS NULL OR _template_id IS NULL OR _course IS NULL THEN
    RAISE EXCEPTION 'create_journey: missing argument' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.journeys (user_id, template_id, course, anchor_date)
  VALUES (_user_id, _template_id, _course, _anchor)
  RETURNING * INTO made;
  RETURN made;
END;
$$;
REVOKE ALL ON FUNCTION public.create_journey(uuid, text, text, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_journey(uuid, text, text, date) TO service_role;

-- Opens ONE rehearsal for a journey step. Takes the same per-learner lock as create_rehearsal and does not look at the
-- cap. One journey rehearsal with fewer than three stages done at a time (read from rehearsal_runs, not trusted from the
-- caller); hard-mode runs are not stages. `_free` takes the journey_free_used marker in the same transaction, so a
-- failed insert gives it back.
CREATE FUNCTION public.start_journey_step(
  _user_id uuid,
  _journey_id uuid,
  _step_key text,
  _course text,
  _event_kind text,
  _event_date date,
  _counterpart text,
  _brief jsonb,
  _free boolean
)
RETURNS public.rehearsals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  made public.rehearsals;
  taken integer;
BEGIN
  IF _user_id IS NULL OR _journey_id IS NULL OR _step_key IS NULL OR _course IS NULL OR _free IS NULL THEN
    RAISE EXCEPTION 'start_journey_step: missing argument' USING ERRCODE = '22023';
  END IF;
  IF _step_key !~ '^[a-z][a-z0-9_]{0,23}$' THEN
    RAISE EXCEPTION 'start_journey_step: bad step key' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('rehearsals:' || _user_id::text, 0));
  PERFORM 1 FROM public.journeys AS j
    WHERE j.id = _journey_id AND j.user_id = _user_id AND j.status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'journey_not_found' USING ERRCODE = 'P0002';
  END IF;
  -- The same step twice is left to rehearsals_journey_step_active_idx (23505), so it is not "unfinished" here.
  PERFORM 1 FROM public.rehearsals AS r
    WHERE r.journey_id = _journey_id AND r.status = 'active' AND r.journey_step <> _step_key
      AND (
        SELECT count(DISTINCT x.stage) FROM public.rehearsal_runs AS x
          WHERE x.rehearsal_id = r.id AND NOT x.hard_mode
      ) < 3;
  IF FOUND THEN
    RAISE EXCEPTION 'unfinished_step' USING ERRCODE = 'P0001';
  END IF;
  IF _free THEN
    INSERT INTO public.journey_free_used (user_id) VALUES (_user_id) ON CONFLICT (user_id) DO NOTHING;
    GET DIAGNOSTICS taken = ROW_COUNT;
    IF taken = 0 THEN
      RAISE EXCEPTION 'journey_free_used' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  INSERT INTO public.rehearsals
    (user_id, course, event_kind, event_date, counterpart, worries, brief, free, journey_id, journey_step)
  VALUES
    (_user_id, _course, _event_kind, _event_date, _counterpart, NULL, _brief, _free, _journey_id, _step_key)
  RETURNING * INTO made;
  RETURN made;
END;
$$;
REVOKE ALL ON FUNCTION public.start_journey_step(uuid, uuid, text, text, text, date, text, jsonb, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_journey_step(uuid, uuid, text, text, text, date, text, jsonb, boolean)
  TO service_role;

-- Stores the journey's date and moves the dates of its ACTIVE rehearsals. `_event_dates` is the server-computed map
-- {stepKey: 'YYYY-MM-DD' | null}: a key present sets that row's date (null clears it), a key absent leaves the row
-- alone. Touches no other column.
CREATE FUNCTION public.set_journey_date(_user_id uuid, _journey_id uuid, _anchor date, _event_dates jsonb)
RETURNS public.journeys
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  changed public.journeys;
BEGIN
  IF _user_id IS NULL OR _journey_id IS NULL OR _event_dates IS NULL OR jsonb_typeof(_event_dates) <> 'object' THEN
    RAISE EXCEPTION 'set_journey_date: missing argument' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('rehearsals:' || _user_id::text, 0));
  UPDATE public.journeys AS j SET anchor_date = _anchor
    WHERE j.id = _journey_id AND j.user_id = _user_id AND j.status = 'active'
    RETURNING j.* INTO changed;
  IF changed.id IS NULL THEN
    RAISE EXCEPTION 'journey_not_found' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.rehearsals AS r SET event_date = (_event_dates ->> r.journey_step)::date
    WHERE r.journey_id = _journey_id AND r.user_id = _user_id AND r.status = 'active'
      AND jsonb_exists(_event_dates, r.journey_step);
  RETURN changed;
END;
$$;
REVOKE ALL ON FUNCTION public.set_journey_date(uuid, uuid, date, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_journey_date(uuid, uuid, date, jsonb) TO service_role;

-- "I don't need this" (_skip true) or its undo (false). Idempotent. At most 8 keys (the table's CHECK).
CREATE FUNCTION public.skip_journey_step(_user_id uuid, _journey_id uuid, _step_key text, _skip boolean)
RETURNS public.journeys
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  changed public.journeys;
BEGIN
  IF _user_id IS NULL OR _journey_id IS NULL OR _step_key IS NULL OR _skip IS NULL THEN
    RAISE EXCEPTION 'skip_journey_step: missing argument' USING ERRCODE = '22023';
  END IF;
  IF _step_key !~ '^[a-z][a-z0-9_]{0,23}$' THEN
    RAISE EXCEPTION 'skip_journey_step: bad step key' USING ERRCODE = '22023';
  END IF;
  UPDATE public.journeys AS j
    SET skipped_steps = CASE
      WHEN _skip AND NOT (_step_key = ANY (j.skipped_steps)) THEN array_append(j.skipped_steps, _step_key)
      WHEN NOT _skip THEN array_remove(j.skipped_steps, _step_key)
      ELSE j.skipped_steps
    END
    WHERE j.id = _journey_id AND j.user_id = _user_id AND j.status = 'active'
    RETURNING j.* INTO changed;
  IF changed.id IS NULL THEN
    RAISE EXCEPTION 'journey_not_found' USING ERRCODE = 'P0002';
  END IF;
  RETURN changed;
END;
$$;
REVOKE ALL ON FUNCTION public.skip_journey_step(uuid, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.skip_journey_step(uuid, uuid, text, boolean) TO service_role;

-- Ends a journey: status 'ended', its ACTIVE rehearsals cancelled (their plans and runs stay readable in Past).
-- Revoking the journey's share links is added by the shares migration.
CREATE FUNCTION public.end_journey(_user_id uuid, _journey_id uuid)
RETURNS public.journeys
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  changed public.journeys;
BEGIN
  IF _user_id IS NULL OR _journey_id IS NULL THEN
    RAISE EXCEPTION 'end_journey: missing argument' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('rehearsals:' || _user_id::text, 0));
  UPDATE public.journeys AS j SET status = 'ended', ended_at = now()
    WHERE j.id = _journey_id AND j.user_id = _user_id AND j.status = 'active'
    RETURNING j.* INTO changed;
  IF changed.id IS NULL THEN
    RAISE EXCEPTION 'journey_not_found' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.rehearsals AS r SET status = 'cancelled', closed_at = now()
    WHERE r.journey_id = _journey_id AND r.user_id = _user_id AND r.status = 'active';
  RETURN changed;
END;
$$;
REVOKE ALL ON FUNCTION public.end_journey(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.end_journey(uuid, uuid) TO service_role;

-- Deletes a journey's data in one transaction: the 'rehearsal:<id>' memory lines of its rehearsals, the rehearsals
-- (their runs cascade) and the journey. The free marker stays. Works on an ended journey too.
CREATE FUNCTION public.delete_journey(_user_id uuid, _journey_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF _user_id IS NULL OR _journey_id IS NULL THEN
    RAISE EXCEPTION 'delete_journey: missing argument' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('rehearsals:' || _user_id::text, 0));
  PERFORM 1 FROM public.journeys AS j WHERE j.id = _journey_id AND j.user_id = _user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'journey_not_found' USING ERRCODE = 'P0002';
  END IF;
  DELETE FROM public.tutor_memory AS m
    WHERE m.user_id = _user_id
      AND m.memory_key IN (
        SELECT 'rehearsal:' || r.id::text FROM public.rehearsals AS r
          WHERE r.journey_id = _journey_id AND r.user_id = _user_id
      );
  DELETE FROM public.rehearsals AS r WHERE r.journey_id = _journey_id AND r.user_id = _user_id;
  DELETE FROM public.journeys AS j WHERE j.id = _journey_id AND j.user_id = _user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.delete_journey(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_journey(uuid, uuid) TO service_role;
