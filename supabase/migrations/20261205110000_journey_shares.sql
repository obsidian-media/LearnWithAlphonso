-- Rehearsals v4, slice A, part 2: the share link of a journey (a read-only summary for a teacher, mentor or recruiter).
--
--   journey_shares    one row per link the learner made. SERVER ONLY: RLS on, no policy, no privilege for anon or
--                     authenticated. Only the SHA-256 (hex) of the 32-byte random token is stored, never the token.
--                     expires_at is fixed at creation (30 days, not rolling). revoked_at is set by "Stop sharing", by
--                     creating a newer link, and by ending the journey. Deleting the journey or the account removes the row.
--
--   create_journey_share(...)  one transaction: revoke any live link of the journey, insert the new one. Returns the
--                              label, toggles and expiry as jsonb. The hash never leaves the database.
--   revoke_journey_share(...)  sets revoked_at on the journey's live link. Safe to repeat.
--   live_journey_share(...)    the learner's own live link as { label, include, expiresAt } (for the journey screen), or NULL.
--   read_journey_share(hash)   the public read. NULL for unknown, expired, revoked and ended-journey alike (one answer,
--                              so a guesser learns nothing). Otherwise COUNTS AND FLAGS ONLY: the label, the three
--                              toggles, the template id, the anchor date (NULL unless the learner turned dates on: the
--                              toggle is applied here, so a buggy caller cannot print a date that was kept off), and
--                              per step the number of stages finished (hard-mode runs never count) and whether the
--                              step was started. It never selects a column of rehearsal_runs other than stage/hard_mode,
--                              never reads tutor_memory, and never SELECT * over rehearsals.
--   prune_journey_shares()     deletes links that expired more than 60 days ago; a daily cron job runs it.
--
-- end_journey and delete_journey are re-created to also revoke / remove the journey's links.
--
-- Depends on 20261205100000_journeys.sql (journeys, end_journey, delete_journey) and, for the cron form,
-- 20261204110000_notification_prefs.sql. It takes the same per-learner advisory lock key as the rehearsal functions
-- ('rehearsals:' || user), so ending a journey and creating a link cannot interleave.
--
-- Rollback: SELECT cron.unschedule('journey-shares-prune');
--           DROP FUNCTION public.prune_journey_shares(), public.read_journey_share(text),
--             public.live_journey_share(uuid, uuid), public.revoke_journey_share(uuid, uuid),
--             public.create_journey_share(uuid, uuid, text, text, jsonb);
--           re-run end_journey and delete_journey from 20261205100000_journeys.sql; DROP TABLE public.journey_shares;

-- client-grants: none public.journey_shares
CREATE TABLE public.journey_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL REFERENCES public.journeys(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL CONSTRAINT journey_shares_token_hash_ok CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  label text NOT NULL DEFAULT ''
    CONSTRAINT journey_shares_label_ok CHECK (char_length(label) <= 24 AND label !~ '[<>&"\\]'),
  include_stages boolean NOT NULL,
  include_phrases boolean NOT NULL,
  include_dates boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  CONSTRAINT journey_shares_token_hash_key UNIQUE (token_hash)
);
-- One live (unrevoked) link per journey; the create function revokes the old one first, this is the backstop.
CREATE UNIQUE INDEX journey_shares_one_live_idx ON public.journey_shares (journey_id) WHERE revoked_at IS NULL;
CREATE INDEX journey_shares_user_idx ON public.journey_shares (user_id);
CREATE INDEX journey_shares_expires_idx ON public.journey_shares (expires_at);
ALTER TABLE public.journey_shares ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.journey_shares FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.journey_shares TO service_role;

-- ---- create ----
CREATE FUNCTION public.create_journey_share(
  _user_id uuid, _journey_id uuid, _token_hash text, _label text, _include jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  made public.journey_shares;
BEGIN
  IF _user_id IS NULL OR _journey_id IS NULL OR _token_hash IS NULL OR _label IS NULL OR _include IS NULL THEN
    RAISE EXCEPTION 'create_journey_share: missing argument' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(_include) <> 'object'
     OR jsonb_typeof(_include -> 'stages') IS DISTINCT FROM 'boolean'
     OR jsonb_typeof(_include -> 'phrases') IS DISTINCT FROM 'boolean'
     OR jsonb_typeof(_include -> 'dates') IS DISTINCT FROM 'boolean' THEN
    RAISE EXCEPTION 'create_journey_share: include must hold stages, phrases and dates as booleans'
      USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('rehearsals:' || _user_id::text, 0));
  PERFORM 1 FROM public.journeys AS j
    WHERE j.id = _journey_id AND j.user_id = _user_id AND j.status = 'active' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'journey_not_found' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.journey_shares AS s SET revoked_at = now()
    WHERE s.journey_id = _journey_id AND s.revoked_at IS NULL;
  INSERT INTO public.journey_shares
    (journey_id, user_id, token_hash, label, include_stages, include_phrases, include_dates, expires_at)
  VALUES
    (_journey_id, _user_id, _token_hash, _label,
     (_include ->> 'stages')::boolean, (_include ->> 'phrases')::boolean, (_include ->> 'dates')::boolean,
     now() + interval '30 days')
  RETURNING * INTO made;
  RETURN jsonb_build_object(
    'label', made.label,
    'include', jsonb_build_object(
      'stages', made.include_stages, 'phrases', made.include_phrases, 'dates', made.include_dates),
    'expiresAt', made.expires_at
  );
END;
$$;
REVOKE ALL ON FUNCTION public.create_journey_share(uuid, uuid, text, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_journey_share(uuid, uuid, text, text, jsonb) TO service_role;

-- ---- revoke ("Stop sharing") ----
CREATE FUNCTION public.revoke_journey_share(_user_id uuid, _journey_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF _user_id IS NULL OR _journey_id IS NULL THEN
    RAISE EXCEPTION 'revoke_journey_share: missing argument' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('rehearsals:' || _user_id::text, 0));
  UPDATE public.journey_shares AS s SET revoked_at = now()
    WHERE s.journey_id = _journey_id AND s.user_id = _user_id AND s.revoked_at IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.revoke_journey_share(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_journey_share(uuid, uuid) TO service_role;

-- ---- the learner's own live link ----
CREATE FUNCTION public.live_journey_share(_user_id uuid, _journey_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'label', s.label,
    'include', jsonb_build_object(
      'stages', s.include_stages, 'phrases', s.include_phrases, 'dates', s.include_dates),
    'expiresAt', s.expires_at
  )
  FROM public.journey_shares AS s
  WHERE s.journey_id = _journey_id AND s.user_id = _user_id
    AND s.revoked_at IS NULL AND s.expires_at > now()
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.live_journey_share(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.live_journey_share(uuid, uuid) TO service_role;

-- ---- the public read ----
CREATE FUNCTION public.read_journey_share(_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  s public.journey_shares;
  tpl text;
  anchor date;
  steps jsonb;
BEGIN
  IF _token_hash IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT sh.* INTO s
    FROM public.journey_shares AS sh
    JOIN public.journeys AS j ON j.id = sh.journey_id
    WHERE sh.token_hash = _token_hash
      AND sh.revoked_at IS NULL
      AND sh.expires_at > now()
      AND j.status = 'active';
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT j.template_id, j.anchor_date INTO tpl, anchor FROM public.journeys AS j WHERE j.id = s.journey_id;
  -- Per step: the best of its rehearsals, counting distinct stages that are not hard-mode runs (as stageProgress).
  SELECT coalesce(jsonb_agg(jsonb_build_object('key', x.step, 'stages_done', x.done, 'started', true)
                            ORDER BY x.step), '[]'::jsonb)
    INTO steps
    FROM (
      SELECT r.journey_step AS step, least(3, coalesce(max(c.n), 0))::int AS done
        FROM public.rehearsals AS r
        LEFT JOIN LATERAL (
          SELECT count(DISTINCT rr.stage) AS n
            FROM public.rehearsal_runs AS rr
            WHERE rr.rehearsal_id = r.id AND rr.hard_mode IS NOT TRUE
        ) AS c ON true
        WHERE r.journey_id = s.journey_id AND r.user_id = s.user_id AND r.journey_step IS NOT NULL
        GROUP BY r.journey_step
    ) AS x;
  RETURN jsonb_build_object(
    'label', s.label,
    'template_id', tpl,
    'anchor_date', CASE WHEN s.include_dates THEN to_jsonb(anchor) ELSE 'null'::jsonb END,
    'include_stages', s.include_stages,
    'include_phrases', s.include_phrases,
    'steps', steps
  );
END;
$$;
REVOKE ALL ON FUNCTION public.read_journey_share(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.read_journey_share(text) TO service_role;

-- ---- housekeeping: links that lapsed more than 60 days ago ----
CREATE FUNCTION public.prune_journey_shares()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  n integer;
BEGIN
  DELETE FROM public.journey_shares AS s WHERE s.expires_at < now() - interval '60 days';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;
REVOKE ALL ON FUNCTION public.prune_journey_shares() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_journey_shares() TO service_role;

DO $$
BEGIN
  IF to_regnamespace('cron') IS NOT NULL THEN
    PERFORM cron.schedule('journey-shares-prune', '47 3 * * *', 'SELECT public.prune_journey_shares()');
  END IF;
END
$$;

-- ---- ending and deleting a journey also stops / removes its links ----
CREATE OR REPLACE FUNCTION public.end_journey(_user_id uuid, _journey_id uuid)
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
  UPDATE public.journey_shares AS s SET revoked_at = now()
    WHERE s.journey_id = _journey_id AND s.user_id = _user_id AND s.revoked_at IS NULL;
  RETURN changed;
END;
$$;
REVOKE ALL ON FUNCTION public.end_journey(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.end_journey(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.delete_journey(_user_id uuid, _journey_id uuid)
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
  DELETE FROM public.journey_shares AS s WHERE s.journey_id = _journey_id AND s.user_id = _user_id;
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
