-- Notification gate, server half of slice N4: ONE decision point every server push passes, and the queue that holds a
-- push until a better time. Ships DARK: every new behaviour below is behind one switch that is OFF.
--
--   notification_gate_settings   one row, `enabled` (default FALSE). While it is FALSE nothing in this migration changes
--                                what a learner receives: send-push keeps its old behaviour, the gift and duel triggers
--                                enqueue nothing, the drain does nothing. Turn it on, once real delivery has been seen on
--                                a device (slice N0), with:   SELECT public.set_notification_gate_enabled(true);
--                                and off again with false. Service role only.
--   notification_admit(...)      the gate itself: send, defer (with a time) or drop (with a reason). A SQL twin of admit()
--                                in src/lib/notification-policy.ts; both run every case of
--                                tests/fixtures/notification-gate-cases.json, so they cannot drift.
--   notification_outbox          pushes that wait: a gift or duel enqueued by the triggers below, a nudge deferred out of
--                                quiet hours. Keys and small ids only: NO title, NO body, NO name, NO learner text.
--   notification_reserve(...)    what send-push calls: admit + log in one locked transaction (notification_release undoes the log
--                                when no device got the push)
--   notification_log_sent(...)   records one sent push for the learner's local day (the server half of the 2 a day cap).
--   drain_notification_outbox()  every 5 minutes: hands due rows to send-push (which gates them again at send time).
--   triggers                     a streak-freeze gift and a new duel challenge enqueue ONE friends push each, best effort:
--                                a failure here can never fail the gift or the challenge.
--   notify_nudge_push            only change: the request now also says `type: nudge`, which send-push's type check reads.
--                                Title, body and everything else are exactly as before.
--
-- Deploy order (the legacy mapping inside send-push keeps every old caller working through the window):
--   1. this migration  2. the send-push and complete-lesson functions  3. later, the switch.
--
-- The drain is its OWN cron job, not a block inside run_maintenance_sweep: that function is shared by many migrations and
-- a test pins which migration last defines it (the same reasoning as notification-log-prune in 20261204110000).
--
-- Rollback (nothing else depends on it):
--   SELECT cron.unschedule('notification-outbox-drain');
--   DROP TRIGGER streak_freeze_gifts_push_after_insert ON public.streak_freeze_gifts;
--   DROP TRIGGER duels_push_after_insert ON public.duels;
--   DROP FUNCTION public.streak_freeze_gifts_push(), public.duels_push(), public.enqueue_friend_push(uuid, text, uuid, jsonb),
--     public.drain_notification_outbox(integer), public.notification_log_sent(uuid, text, timestamptz), public.notification_reserve(uuid, text, timestamptz, boolean, uuid),
--     public.notification_release(bigint),
--     public.notification_admit(uuid, text, timestamptz, boolean, uuid), public.set_notification_gate_enabled(boolean),
--     public.notification_gate_enabled();
--   DROP TABLE public.notification_outbox, public.notification_gate_settings;
--   and re-run notify_nudge_push from 20261105100600 (it only gained one JSON key).

-- ---- the switch ----
-- client-grants: none public.notification_gate_settings
CREATE TABLE public.notification_gate_settings (
  singleton boolean PRIMARY KEY DEFAULT true CONSTRAINT notification_gate_settings_one_row CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notification_gate_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_gate_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.notification_gate_settings TO service_role;
INSERT INTO public.notification_gate_settings (singleton, enabled) VALUES (true, false);

CREATE FUNCTION public.notification_gate_enabled() RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce((SELECT s.enabled FROM public.notification_gate_settings AS s WHERE s.singleton), false);
$$;
REVOKE ALL ON FUNCTION public.notification_gate_enabled() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notification_gate_enabled() TO service_role;

CREATE FUNCTION public.set_notification_gate_enabled(_on boolean) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF _on IS NULL THEN
    RAISE EXCEPTION 'set_notification_gate_enabled: true or false' USING ERRCODE = '22023';
  END IF;
  UPDATE public.notification_gate_settings SET enabled = _on, updated_at = now() WHERE singleton;
  RETURN _on;
END;
$$;
REVOKE ALL ON FUNCTION public.set_notification_gate_enabled(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_notification_gate_enabled(boolean) TO service_role;

-- ---- the outbox ----
-- client-grants: none public.notification_outbox
CREATE TABLE public.notification_outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Only the kinds that may wait. Overtake is never queued (a stale "someone passed you" is worse than none). A support
  -- reply (product) waits out quiet hours under FIXED name-free server copy keys (product.support.*): no free text.
  type text NOT NULL CONSTRAINT notification_outbox_type_ok CHECK (type IN ('gift', 'duel', 'nudge', 'product')),
  -- Copy KEYS (tests/fixtures/notification-copy.json), resolved to words in the learner's language at send time.
  title_key text NOT NULL CONSTRAINT notification_outbox_title_key_ok CHECK (title_key ~ '^[a-z]+(\.[A-Za-z]+)+$'),
  body_key text NOT NULL CONSTRAINT notification_outbox_body_key_ok CHECK (body_key ~ '^[a-z]+(\.[A-Za-z]+)+$'),
  -- Parameters for the keys (none of the friends keys has one) and the payload the phone routes a tap with. Small JSON
  -- objects of ids and kind words; never text a person wrote.
  params jsonb NOT NULL DEFAULT '{}'::jsonb
    CONSTRAINT notification_outbox_params_ok CHECK (jsonb_typeof(params) = 'object' AND length(params::text) <= 200),
  data jsonb NOT NULL DEFAULT '{}'::jsonb
    CONSTRAINT notification_outbox_data_ok CHECK (jsonb_typeof(data) = 'object' AND length(data::text) <= 400),
  -- Who caused it, so the gate can recheck blocks and restrictions at send time. Not part of what a phone receives.
  sender_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  not_before timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  -- A gift or a duel that hits the daily cap is deferred to tomorrow ONCE; this remembers it.
  deferred boolean NOT NULL DEFAULT false,
  attempts smallint NOT NULL DEFAULT 0,
  claimed_at timestamptz,
  sent_at timestamptz,
  dropped_reason text CONSTRAINT notification_outbox_dropped_reason_ok CHECK (dropped_reason ~ '^[a-z-]{1,40}$'),
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notification_outbox_done_consistent CHECK ((done_at IS NULL) = (sent_at IS NULL AND dropped_reason IS NULL))
);
CREATE INDEX notification_outbox_due_idx ON public.notification_outbox (not_before) WHERE done_at IS NULL;
CREATE INDEX notification_outbox_user_idx ON public.notification_outbox (user_id, type, created_at);
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_outbox FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.notification_outbox TO service_role;

-- ---- the gate ----
-- notification_admit(user, type, now, already deferred, sender) -> (decision, not_before, reason)
--   decision  'send' | 'defer' | 'drop'
--   not_before  set only for 'defer'
--   reason      set only for 'drop': unknown-type, toggle-off, restricted, blocked, quiet-hours, cap, weekly-cap, type-limit
-- Reads the learner's `friends` switch (default ON), zone (UTC when none), what the server sent today and what the phone
-- planned for today. Rules, in the order of admit() in src/lib/notification-policy.ts:
--   product                -> send, except defer to 08:00 local in quiet hours (21:30-08:00)
--   an unknown type        -> drop
--   friends switch off     -> drop
--   a restricted learner, or a block either way with the sender -> drop
--   overtake               -> never deferred: drop in quiet hours, drop unless nothing was sent or planned today, drop at 2 a week
--   everything else        -> quiet hours defer to 08:00; per-type daily limit (gift 2, nudge 1) drops; the cap (sent + planned
--                             >= 2) defers a gift or duel to tomorrow 08:00 once, and drops anything else
-- The numbers below are the same constants as POLICY in the TypeScript reference; the shared fixture goes red if one differs.
CREATE FUNCTION public.notification_admit(
  _user uuid,
  _type text,
  _now timestamptz DEFAULT now(),
  _already_deferred boolean DEFAULT false,
  _sender uuid DEFAULT NULL
)
RETURNS TABLE (decision text, not_before timestamptz, reason text, cap_defer boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  zone text;
  local_ts timestamp;
  local_minute integer;
  today date;
  quiet boolean;
  friends_on boolean;
  sent_today integer;
  sent_of_type integer;
  planned integer;
  week_overtakes integer;
  type_limit integer;
  quiet_end timestamptz;
BEGIN
  SELECT z.time_zone INTO zone FROM public.learner_time_zones AS z WHERE z.user_id = _user;
  zone := coalesce(zone, 'UTC');
  BEGIN
    PERFORM _now AT TIME ZONE zone;
  EXCEPTION WHEN OTHERS THEN
    zone := 'UTC';
  END;

  local_ts := _now AT TIME ZONE zone;
  today := local_ts::date;
  local_minute := extract(hour FROM local_ts)::integer * 60 + extract(minute FROM local_ts)::integer;
  quiet := local_minute >= 1290 OR local_minute < 480;
  -- The next 08:00 local strictly after now.
  quiet_end := (today + time '08:00') AT TIME ZONE zone;
  IF quiet_end <= _now THEN
    quiet_end := ((today + 1) + time '08:00') AT TIME ZONE zone;
  END IF;

  IF _type = 'product' THEN
    IF quiet THEN
      RETURN QUERY SELECT 'defer'::text, quiet_end, NULL::text, false;
    ELSE
      RETURN QUERY SELECT 'send'::text, NULL::timestamptz, NULL::text, false;
    END IF;
    RETURN;
  END IF;
  IF _type IS NULL OR _type NOT IN ('gift', 'duel', 'nudge', 'overtake') THEN
    RETURN QUERY SELECT 'drop'::text, NULL::timestamptz, 'unknown-type'::text, false;
    RETURN;
  END IF;

  SELECT p.friends INTO friends_on FROM public.notification_prefs AS p WHERE p.user_id = _user;
  IF NOT coalesce(friends_on, true) THEN
    RETURN QUERY SELECT 'drop'::text, NULL::timestamptz, 'toggle-off'::text, false;
    RETURN;
  END IF;

  -- A learner under a block or ban receives no friends push, and neither does anyone from a restricted or blocked sender.
  IF public.is_social_restricted(_user) THEN
    RETURN QUERY SELECT 'drop'::text, NULL::timestamptz, 'restricted'::text, false;
    RETURN;
  END IF;
  IF _sender IS NOT NULL AND (
       public.is_social_restricted(_sender)
       OR EXISTS (
         SELECT 1 FROM public.blocked_users AS b
          WHERE (b.blocker = _user AND b.blocked = _sender) OR (b.blocker = _sender AND b.blocked = _user)
       )
     ) THEN
    RETURN QUERY SELECT 'drop'::text, NULL::timestamptz, 'blocked'::text, false;
    RETURN;
  END IF;

  SELECT count(*)::integer, (count(*) FILTER (WHERE l.type = _type))::integer
    INTO sent_today, sent_of_type
    FROM public.notification_log AS l
   WHERE l.user_id = _user AND l.local_day = today AND l.type <> 'product';
  SELECT coalesce((SELECT lp.planned FROM public.notification_local_plan AS lp
                    WHERE lp.user_id = _user AND lp.local_day = today), 0)::integer INTO planned;

  IF _type = 'overtake' THEN
    IF quiet THEN
      RETURN QUERY SELECT 'drop'::text, NULL::timestamptz, 'quiet-hours'::text, false;
      RETURN;
    END IF;
    IF sent_today + planned > 0 THEN
      RETURN QUERY SELECT 'drop'::text, NULL::timestamptz, 'cap'::text, false;
      RETURN;
    END IF;
    SELECT count(*)::integer INTO week_overtakes FROM public.notification_log AS l
     WHERE l.user_id = _user AND l.type = 'overtake' AND l.sent_at > _now - interval '7 days' AND l.sent_at <= _now;
    IF week_overtakes >= 2 THEN
      RETURN QUERY SELECT 'drop'::text, NULL::timestamptz, 'weekly-cap'::text, false;
      RETURN;
    END IF;
    RETURN QUERY SELECT 'send'::text, NULL::timestamptz, NULL::text, false;
    RETURN;
  END IF;

  IF quiet THEN
    RETURN QUERY SELECT 'defer'::text, quiet_end, NULL::text, false;
    RETURN;
  END IF;
  type_limit := CASE _type WHEN 'gift' THEN 2 WHEN 'nudge' THEN 1 ELSE NULL END;
  IF type_limit IS NOT NULL AND sent_of_type >= type_limit THEN
    RETURN QUERY SELECT 'drop'::text, NULL::timestamptz, 'type-limit'::text, false;
    RETURN;
  END IF;
  IF sent_today + planned >= 2 THEN
    -- A gift or a duel waits for tomorrow, once; a nudge is not worth a second chance.
    IF _type IN ('gift', 'duel') AND NOT coalesce(_already_deferred, false) THEN
      RETURN QUERY SELECT 'defer'::text, ((today + 1) + time '08:00') AT TIME ZONE zone, NULL::text, true;
    ELSE
      RETURN QUERY SELECT 'drop'::text, NULL::timestamptz, 'cap'::text, false;
    END IF;
    RETURN;
  END IF;
  RETURN QUERY SELECT 'send'::text, NULL::timestamptz, NULL::text, false;
END;
$$;
REVOKE ALL ON FUNCTION public.notification_admit(uuid, text, timestamptz, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notification_admit(uuid, text, timestamptz, boolean, uuid) TO service_role;

-- ---- the record of a sent push ----
-- One row per learner per push that reached at least one device (written by send-push, never for a push that had nowhere
-- to go). The local day is the learner's own at send time, which is what the daily cap counts.
CREATE FUNCTION public.notification_log_sent(_user uuid, _type text, _now timestamptz DEFAULT now()) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  zone text;
BEGIN
  SELECT z.time_zone INTO zone FROM public.learner_time_zones AS z WHERE z.user_id = _user;
  zone := coalesce(zone, 'UTC');
  BEGIN
    PERFORM _now AT TIME ZONE zone;
  EXCEPTION WHEN OTHERS THEN
    zone := 'UTC';
  END;
  INSERT INTO public.notification_log (user_id, type, local_day, sent_at)
  VALUES (_user, _type, (_now AT TIME ZONE zone)::date, _now);
END;
$$;
REVOKE ALL ON FUNCTION public.notification_log_sent(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notification_log_sent(uuid, text, timestamptz) TO service_role;

-- ---- admit + reserve, atomically per learner ----
-- send-push asks THIS, not notification_admit directly. It takes a per-learner advisory lock (its own namespace, the same
-- pattern as the other per-learner locks), runs the gate and, when the answer is 'send', writes the log row in the SAME transaction,
-- so two simultaneous nudges cannot both read "nothing sent yet". The lock is held to the end of the transaction, i.e. until
-- the row is written. send-push then delivers; if no device received it, it calls notification_release so the day's cap is
-- not spent on a push that went nowhere. A support reply (product) is never logged: it does not count toward the cap.
CREATE FUNCTION public.notification_reserve(
  _user uuid,
  _type text,
  _now timestamptz DEFAULT now(),
  _already_deferred boolean DEFAULT false,
  _sender uuid DEFAULT NULL
)
RETURNS TABLE (decision text, not_before timestamptz, reason text, cap_defer boolean, log_id bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
DECLARE
  a record;
  new_id bigint := NULL;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('notification-gate:' || _user::text, 0));
  SELECT * INTO a FROM public.notification_admit(_user, _type, _now, _already_deferred, _sender);
  IF a.decision = 'send' AND _type <> 'product' THEN
    PERFORM public.notification_log_sent(_user, _type, _now);
    SELECT max(l.id) INTO new_id FROM public.notification_log AS l WHERE l.user_id = _user AND l.type = _type;
  END IF;
  RETURN QUERY SELECT a.decision, a.not_before, a.reason, a.cap_defer, new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.notification_reserve(uuid, text, timestamptz, boolean, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notification_reserve(uuid, text, timestamptz, boolean, uuid) TO service_role;

CREATE FUNCTION public.notification_release(_log_id bigint) RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.notification_log WHERE id = _log_id;
$$;
REVOKE ALL ON FUNCTION public.notification_release(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notification_release(bigint) TO service_role;

-- ---- enqueueing a friends push (gift, duel) ----
-- Called only by the two triggers below. Does nothing while the switch is off. A duel push is limited to one per sender and
-- recipient per 24 hours (the table keeps the evidence). Copy keys are fixed per type; nothing a person wrote goes in.
CREATE FUNCTION public.enqueue_friend_push(_user uuid, _type text, _sender uuid, _data jsonb) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.notification_gate_enabled() THEN
    RETURN;
  END IF;
  IF _type NOT IN ('gift', 'duel') THEN
    RAISE EXCEPTION 'enqueue_friend_push: only gift and duel are queued here' USING ERRCODE = '22023';
  END IF;
  IF _type = 'duel' AND EXISTS (
       SELECT 1 FROM public.notification_outbox AS o
        WHERE o.user_id = _user AND o.type = 'duel' AND o.sender_id = _sender
          AND o.created_at > now() - interval '24 hours') THEN
    RETURN;
  END IF;
  INSERT INTO public.notification_outbox (user_id, type, title_key, body_key, data, sender_id, not_before, expires_at)
  VALUES (
    _user, _type, 'friends.' || _type || '.title', 'friends.' || _type || '.body', coalesce(_data, '{}'::jsonb), _sender,
    now(),
    -- Gift waits at most 36 hours, a duel 24 (a stale challenge is not worth a buzz).
    now() + CASE _type WHEN 'gift' THEN interval '36 hours' ELSE interval '24 hours' END
  );
END;
$$;
REVOKE ALL ON FUNCTION public.enqueue_friend_push(uuid, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_friend_push(uuid, text, uuid, jsonb) TO service_role;

-- A row in streak_freeze_gifts exists only for a gift that SUCCEEDED (gift_streak_freeze inserts it after every check), so
-- a refused gift (recipient-full, not-friends, ...) enqueues nothing. Best effort: any failure here is swallowed.
CREATE FUNCTION public.streak_freeze_gifts_push() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  BEGIN
    PERFORM public.enqueue_friend_push(NEW.recipient_id, 'gift', NEW.sender_id, jsonb_build_object('type', 'friends', 'kind', 'gift'));
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'streak_freeze_gifts_push: not queued: %', SQLSTATE;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.streak_freeze_gifts_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.streak_freeze_gifts_push() TO service_role;
CREATE TRIGGER streak_freeze_gifts_push_after_insert
  AFTER INSERT ON public.streak_freeze_gifts
  FOR EACH ROW EXECUTE FUNCTION public.streak_freeze_gifts_push();

-- Only a PENDING challenge addressed to a learner (create_duel). The weekly-challenge duels are inserted already active
-- and are not a challenge, so they push nothing.
CREATE FUNCTION public.duels_push() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  BEGIN
    PERFORM public.enqueue_friend_push(NEW.opponent_id, 'duel', NEW.challenger_id, jsonb_build_object('type', 'friends', 'kind', 'duel', 'id', NEW.id));
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'duels_push: not queued: %', SQLSTATE;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.duels_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.duels_push() TO service_role;
CREATE TRIGGER duels_push_after_insert
  AFTER INSERT ON public.duels
  FOR EACH ROW WHEN (NEW.status = 'pending')
  EXECUTE FUNCTION public.duels_push();

-- ---- the drain ----
-- Every 5 minutes. Does nothing while the switch is off. Closes rows past their expiry or out of attempts, removes finished
-- rows after 14 days, then hands each due row (claimed for 10 minutes so two runs never double-send) to send-push, which
-- gates it AGAIN at send time (a switch, a block or the cap may have changed) and marks the row done. The request carries
-- only the row id: send-push reads the row itself. Returns how many rows it handed over.
CREATE FUNCTION public.drain_notification_outbox(_limit integer DEFAULT 50) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  push_secret text;
  service_key text;
  auth_headers jsonb;
  due record;
  handed integer := 0;
BEGIN
  -- Housekeeping runs whatever the switch says, so rows left behind by a switched-off gate still expire and go.
  UPDATE public.notification_outbox SET dropped_reason = 'expired', done_at = now()
   WHERE done_at IS NULL AND expires_at <= now();
  UPDATE public.notification_outbox SET dropped_reason = 'attempts', done_at = now()
   WHERE done_at IS NULL AND attempts >= 3 AND (claimed_at IS NULL OR claimed_at < now() - interval '10 minutes');
  DELETE FROM public.notification_outbox WHERE done_at IS NOT NULL AND done_at < now() - interval '14 days';

  IF NOT public.notification_gate_enabled() THEN
    RETURN 0;
  END IF;

  SELECT decrypted_secret INTO push_secret FROM vault.decrypted_secrets WHERE name = 'send_push_secret';
  IF push_secret IS NOT NULL THEN
    auth_headers := jsonb_build_object('X-Send-Push-Secret', push_secret);
  ELSE
    SELECT decrypted_secret INTO service_key FROM vault.decrypted_secrets WHERE name = 'push_trigger_service_key';
    IF service_key IS NULL THEN
      RETURN 0;
    END IF;
    auth_headers := jsonb_build_object('Authorization', 'Bearer ' || service_key);
  END IF;

  FOR due IN
    SELECT o.id FROM public.notification_outbox AS o
     WHERE o.done_at IS NULL AND o.not_before <= now() AND o.expires_at > now() AND o.attempts < 3
       AND (o.claimed_at IS NULL OR o.claimed_at < now() - interval '10 minutes')
     ORDER BY o.not_before, o.id
     LIMIT greatest(1, least(coalesce(_limit, 50), 200))
     FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      UPDATE public.notification_outbox SET attempts = attempts + 1, claimed_at = now() WHERE id = due.id;
      PERFORM net.http_post(
        url := 'https://qhcjpfbxfcltjbiuknyt.supabase.co/functions/v1/send-push',
        headers := jsonb_build_object('Content-Type', 'application/json') || auth_headers,
        body := jsonb_build_object('outboxId', due.id),
        timeout_milliseconds := 5000
      );
      handed := handed + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'drain_notification_outbox: row not handed over: %', SQLSTATE;
    END;
  END LOOP;
  RETURN handed;
END;
$$;
REVOKE ALL ON FUNCTION public.drain_notification_outbox(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.drain_notification_outbox(integer) TO service_role;

DO $$
BEGIN
  IF to_regnamespace('cron') IS NOT NULL THEN
    PERFORM cron.schedule('notification-outbox-drain', '*/5 * * * *', 'SELECT public.drain_notification_outbox()');
  END IF;
END
$$;

-- The deferred-nudge rows are written by send-push itself; the retention above covers them.

-- ---- the nudge trigger: one extra key ----
-- Identical to 20261105100600 except the request body also says `type: nudge` (send-push's type check). Title and body stay
-- the old text: they are what send-push uses while the switch is off; with it on the copy comes from keys in the learner's
-- language ("A friend is cheering you on").
CREATE OR REPLACE FUNCTION public.notify_nudge_push()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  push_secret text;
  service_key text;
  auth_headers jsonb;
  recent_push_exists boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.nudges n
    WHERE n.sender_id = NEW.sender_id
      AND n.recipient_id = NEW.recipient_id
      AND n.id <> NEW.id
      AND n.created_at > now() - interval '24 hours'
  ) INTO recent_push_exists;

  IF recent_push_exists THEN
    RETURN NEW;
  END IF;

  SELECT decrypted_secret INTO push_secret
    FROM vault.decrypted_secrets WHERE name = 'send_push_secret';
  IF push_secret IS NOT NULL THEN
    auth_headers := jsonb_build_object('X-Send-Push-Secret', push_secret);
  ELSE
    SELECT decrypted_secret INTO service_key
      FROM vault.decrypted_secrets WHERE name = 'push_trigger_service_key';
    IF service_key IS NULL THEN
      RETURN NEW;
    END IF;
    auth_headers := jsonb_build_object('Authorization', 'Bearer ' || service_key);
  END IF;

  PERFORM net.http_post(
    url := 'https://qhcjpfbxfcltjbiuknyt.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json') || auth_headers,
    body := jsonb_build_object(
      'userId', NEW.recipient_id,
      'type', 'nudge',
      'title', 'You''ve been nudged!',
      'body', 'A friend nudged you to keep your streak going.',
      'data', jsonb_build_object('type', 'nudge', 'senderId', NEW.sender_id)
    ),
    timeout_milliseconds := 5000
  );

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_nudge_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_nudge_push() TO service_role;
