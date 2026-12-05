-- The three database functions that call the web app now use the apex host https://learnwithalphonso.com. The old
-- learn.alphonsoecosystem.app host is being turned into a redirect, and a redirect strips the auth header.
-- Each body is the latest definition copied verbatim; only the host changes. Grants are restated as in the originals.

CREATE OR REPLACE FUNCTION public.notify_content_report()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  secret text;
  reporter_name text;
  reported_name text;
  team_name text;
BEGIN
  SELECT decrypted_secret INTO secret FROM vault.decrypted_secrets WHERE name = 'report_notify_secret';
  IF secret IS NULL THEN
    RETURN NULL;
  END IF;
  -- Throttle per reporter (this row included): a spammer cannot flood the owner's inbox.
  IF (SELECT count(*) FROM public.content_reports cr
      WHERE cr.reporter = NEW.reporter AND cr.created_at > now() - interval '1 hour') > 10 THEN
    RETURN NULL;
  END IF;

  SELECT p.display_name INTO reporter_name FROM public.profiles p WHERE p.id = NEW.reporter;
  SELECT p.display_name INTO reported_name FROM public.profiles p WHERE p.id = NEW.reported;
  IF NEW.kind = 'team_name' AND NEW.context ? 'team_id' THEN
    SELECT t.name INTO team_name FROM public.teams t WHERE t.id::text = NEW.context->>'team_id';
  END IF;

  PERFORM net.http_post(
    url := 'https://learnwithalphonso.com/api/internal/report-notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'X-Report-Notify-Secret', secret),
    body := jsonb_build_object(
      'id', NEW.id,
      'kind', NEW.kind,
      'reason', NEW.reason,
      'context', NEW.context,
      'reporterName', reporter_name,
      'reportedId', NEW.reported,
      'reportedName', reported_name,
      'teamName', team_name,
      'createdAt', NEW.created_at
    ),
    timeout_milliseconds := 5000
  );
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'notify_content_report failed for report %: % %', NEW.id, SQLSTATE, SQLERRM;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_content_report() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_content_report() TO service_role;

CREATE OR REPLACE FUNCTION public.support_queue_staff_reply() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  queue_id bigint;
  secret text;
BEGIN
  -- One notice per burst: skip while a job for this conversation is waiting (not delivered, not given up) or was
  -- delivered within the last 30 minutes.
  IF EXISTS (
    SELECT 1 FROM public.support_notify_queue q
     WHERE q.conversation_id = NEW.conversation_id
       AND ((q.delivered_at IS NULL AND q.gave_up_at IS NULL)
            OR q.delivered_at > now() - interval '30 minutes')
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.support_notify_queue (conversation_id, message_id)
  VALUES (NEW.conversation_id, NEW.id)
  RETURNING id INTO queue_id;

  -- The row is queued before the call, in its own block below, so a failed call leaves the row for the sweep to retry.
  BEGIN
    SELECT decrypted_secret INTO secret FROM vault.decrypted_secrets WHERE name = 'report_notify_secret';
    IF secret IS NOT NULL THEN
      PERFORM net.http_post(
        url := 'https://learnwithalphonso.com/api/internal/support-notify',
        headers := jsonb_build_object('Content-Type', 'application/json', 'X-Report-Notify-Secret', secret),
        body := jsonb_build_object('queueId', queue_id),
        timeout_milliseconds := 10000
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'support_queue_staff_reply could not call the web app for message %: % %', NEW.id, SQLSTATE, SQLERRM;
  END;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'support_queue_staff_reply failed for message %: % %', NEW.id, SQLSTATE, SQLERRM;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.support_queue_staff_reply() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.run_maintenance_sweep() RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  secret text;
  started timestamptz;
  took integer;
BEGIN
  -- Health probes (20261127170000): a real read of an application table and of the auth schema, timed. A failure is
  -- recorded as ok = false; it never stops the pruning below.
  BEGIN
    started := clock_timestamp();
    PERFORM 1 FROM public.app_switches LIMIT 1;
    took := floor(extract(epoch FROM clock_timestamp() - started) * 1000)::integer;
    INSERT INTO public.ops_health_checks (service, ok, latency_ms) VALUES ('database', true, took)
      ON CONFLICT DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.ops_health_checks (service, ok, latency_ms) VALUES ('database', false, NULL)
      ON CONFLICT DO NOTHING;
  END;
  BEGIN
    started := clock_timestamp();
    PERFORM 1 FROM auth.users LIMIT 1;
    took := floor(extract(epoch FROM clock_timestamp() - started) * 1000)::integer;
    INSERT INTO public.ops_health_checks (service, ok, latency_ms) VALUES ('auth', true, took)
      ON CONFLICT DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.ops_health_checks (service, ok, latency_ms) VALUES ('auth', false, NULL)
      ON CONFLICT DO NOTHING;
  END;

  -- A receipt only matters while the app may still retry that grade; the app's queue is long gone after 30 days.
  DELETE FROM public.review_grade_attempts WHERE created_at < now() - interval '30 days';
  -- Retention: see 20261105100600's header.
  DELETE FROM public.ai_usage WHERE day < current_date - 90;
  DELETE FROM public.nudges WHERE created_at < now() - interval '90 days';
  DELETE FROM public.friend_activity_events
   WHERE event_type <> 'league_promotion' AND created_at < now() - interval '180 days';
  DELETE FROM public.podcast_play_events WHERE started_at < now() - interval '400 days';
  -- Reports kept after an account was deleted: 90 days from that deletion (20261105101100).
  DELETE FROM public.content_reports WHERE account_deleted_at < now() - interval '90 days';
  -- Lesson-session redemptions: a token's window is far shorter than this (20261125110000).
  DELETE FROM public.lesson_session_redemptions WHERE created_at < now() - interval '7 days';
  -- Operational events: 90 days (20261125140000).
  DELETE FROM public.ops_events WHERE created_at < now() - interval '90 days';
  -- Health check history: 120 days, enough for the screen's 90 day bars (20261127170000).
  DELETE FROM public.ops_health_checks WHERE at < now() - interval '120 days';
  -- Hector turn token use counts: a token's window is two minutes; a row is only needed until it expires (20261128100000).
  DELETE FROM public.hector_turn_token_uses WHERE expires_at < now();

  -- pg_cron's own run log (cron.job_run_details) grows by about 100 rows a day and is never pruned: keep 14 days. The
  -- function's owner (postgres) holds DELETE on it and bypasses its row policy (checked on production 2026-11-25).
  -- Its own block: a database without pg_cron (a replay of the migration history) or a privilege change must not stop
  -- the pruning above or the call to the web app below.
  BEGIN
    DELETE FROM cron.job_run_details WHERE end_time < now() - interval '14 days';
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'run_maintenance_sweep could not prune cron.job_run_details: % %', SQLSTATE, SQLERRM;
  END;

  -- Support chats: solved conversations go 12 months after they were solved. Its own block, so a
  -- failure here cannot undo the pruning above or stop the call to the web app below.
  BEGIN
    PERFORM public.support_purge_old();
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'run_maintenance_sweep could not purge old support chats: % %', SQLSTATE, SQLERRM;
  END;

  -- Its own block: a failure to reach the web app must not undo the pruning above.
  BEGIN
    SELECT decrypted_secret INTO secret FROM vault.decrypted_secrets WHERE name = 'report_notify_secret';
    IF secret IS NULL THEN
      RETURN;
    END IF;
    PERFORM net.http_post(
      url := 'https://learnwithalphonso.com/api/internal/maintenance',
      headers := jsonb_build_object('Content-Type', 'application/json', 'X-Report-Notify-Secret', secret),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'run_maintenance_sweep could not call the web app: % %', SQLSTATE, SQLERRM;
  END;
END;
$$;
REVOKE ALL ON FUNCTION public.run_maintenance_sweep() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_maintenance_sweep() TO service_role;
