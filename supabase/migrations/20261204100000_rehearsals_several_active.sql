-- Rehearsals v3, slice A: a learner may hold several ACTIVE rehearsals in one course (Pro: up to 3).
--
-- Until now one active rehearsal per learner and course was enforced by a UNIQUE index (rehearsals_one_active_idx). A
-- unique index cannot say "at most 3", so the rule moves into create_rehearsal, which takes a per-learner advisory
-- lock and counts the learner's active rows in that course before inserting. The count limit is an argument
-- (`_max_active`, DEFAULT 1): the server decides it (Pro 3, everyone else 1), the database is the authority that
-- enforces it.
--
--   1. DROP INDEX rehearsals_one_active_idx, and add a plain lookup index (user_id, course, event_date) WHERE active:
--      it serves the cap count and the sorted list.
--   2. create_rehearsal gets `_max_active integer DEFAULT 1`. The 8-argument function is dropped first, so a call can
--      never resolve to two functions. A caller that sends 8 arguments (the route that is running while this deploys,
--      or an older deploy) therefore gets cap 1: exactly the behaviour it had under the unique index.
--   3. The first statement of the function is pg_advisory_xact_lock(hashtextextended('rehearsals:' || user, 0)): two
--      simultaneous creates for one learner (a double tap, or phone plus web) run one after the other, so both cannot
--      pass the count. The lock is released at commit. ('rehearsals:' is used by no other migration.)
--   4. Over the cap: RAISE 'rehearsal_active_limit' with ERRCODE 23505 (unique_violation). The same code the unique
--      index raised, so route code that has not been updated still maps it to 409 active_exists.
--   5. The free rule is unchanged: _free takes the rehearsal_free_used marker in the same transaction, and a failed
--      insert (including the cap) rolls it back, so a refused create never uses the one free rehearsal up.
--
-- adjust_rehearsal, cancel_rehearsal, move_rehearsal, close_rehearsal, close_stale_rehearsals and finish_rehearsal_recap
-- all address rows by id and learner (checked: none relied on "the" active row or on the unique index), so none changes.
-- No data migration: the cap only loosens, so every existing row stays valid.
--
-- Deploy order: this migration first. The running route sends 8 arguments (cap 1) and maps 23505 to 409, so it behaves
-- as before until the new route (which sends _max_active) is live.
--
-- Rollback: close all but one active rehearsal per (user_id, course) first, then
--   DROP INDEX public.rehearsals_active_idx;
--   CREATE UNIQUE INDEX rehearsals_one_active_idx ON public.rehearsals (user_id, course) WHERE status = 'active';
--   DROP FUNCTION public.create_rehearsal(uuid, text, text, date, text, text, jsonb, boolean, integer);
--   and re-run create_rehearsal from 20261129100000.

DROP INDEX public.rehearsals_one_active_idx;
CREATE INDEX rehearsals_active_idx ON public.rehearsals (user_id, course, event_date) WHERE status = 'active';

DROP FUNCTION public.create_rehearsal(uuid, text, text, date, text, text, jsonb, boolean);

CREATE FUNCTION public.create_rehearsal(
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
    WHERE r.user_id = _user_id AND r.course = _course AND r.status = 'active';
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
REVOKE ALL ON FUNCTION public.create_rehearsal(uuid, text, text, date, text, text, jsonb, boolean, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_rehearsal(uuid, text, text, date, text, text, jsonb, boolean, integer)
  TO service_role;
