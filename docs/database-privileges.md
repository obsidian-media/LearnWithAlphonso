# Database privileges: what the client roles may do

Postgres decides access in two layers. **Privileges** are table-wide permissions ("this role may INSERT on this table"). **Row-level security (RLS)** then decides which rows. A request through the API runs as one of two roles:

- `anon`: anyone holding the app's public key, signed in or not.
- `authenticated`: any signed-in user.

The server routes and Edge Functions use `service_role`, which bypasses RLS and keeps full access.

## The rule since 2026-10-06

**A new table in `public` starts with no privileges for `anon` or `authenticated`.** Migration `20261006120000_tighten_default_table_privileges.sql` changed Supabase's default (which handed both roles every privilege on every new table and left RLS as the only barrier). A migration that creates a table must now state, in the same file, what clients may do:

```sql
CREATE TABLE public.example (...);
ALTER TABLE public.example ENABLE ROW LEVEL SECURITY;
CREATE POLICY "example_select_own" ON public.example FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
GRANT SELECT ON public.example TO authenticated;      -- exactly what the policies allow, nothing more
GRANT ALL ON public.example TO service_role;
```

A table only the server touches carries the marker instead: `-- client-grants: none public.example`.

`src/lib/migration-grants.ts` is the CI guard (`migration-grants.test.ts` runs it over every migration after the cutoff): it fails a new table with no grant and no marker, and a client-facing policy with no grant (the policy could never apply, and every client call would return "permission denied"). Keep privileges and policies in step: a privilege without a policy is inert today and dangerous the day someone adds a permissive policy.

After deploying, also prove the default really is closed (one-off, nothing persists):

```sql
BEGIN; CREATE TABLE public._acl_probe (id int);
SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name = '_acl_probe';
ROLLBACK;
```

Only `postgres`/`service_role` should appear. After deploying a table migration, check the real grants (a test of the SQL text cannot see Supabase defaults; this is how `learning_goals` was found over-granted):

```sql
SELECT grantee, string_agg(privilege_type, ',' ORDER BY privilege_type) AS privs
FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND table_name = '<table>' GROUP BY grantee ORDER BY grantee;
```

Tables created under the rule so far: `team_missions` (server-only), `team_mission_rewards` (owner SELECT), `buddy_pairs`, `buddy_requests`, `buddy_weeks` (SELECT of the caller's own rows), `buddy_members` (server-only, `-- client-grants: none`), `buddy_messages` (SELECT of the caller's own pairs), `buddy_pool` (SELECT of the caller's own row), `buddy_settings` (server-only, `-- client-grants: none`), `speech_days` (SELECT of the caller's own rows; written only by `add_speech_seconds` as the service role), `stories` and `story_quiz_questions` (SELECT of published rows only), `story_progress` (SELECT of the caller's own rows; written only by `save_story_progress` and, as the service role, `submit_story_check`).

## What changed on 2026-10-06 (and what did not)

Removed from existing tables: every write privilege (INSERT, UPDATE, DELETE) plus TRUNCATE, TRIGGER and REFERENCES from `anon`; TRUNCATE, TRIGGER and REFERENCES from `authenticated`. Nothing else was touched. This could not change app behaviour: `anon` has no write policy anywhere, and nothing uses the other three privileges (the API cannot issue TRUNCATE; foreign-key checks run as the table owner).

**Not changed in the first step** (done in the second step below): `authenticated`'s own INSERT/UPDATE/DELETE/SELECT. Some were inert (no matching policy) but client code may still attempt them. `deleteMyAccount` issues DELETEs as the caller on `USER_DELETE_TABLES`; where a privilege exists without a policy that DELETE is a silent no-op, and removing the privilege would turn it into an error. That mapping was done for the second step below. Also unchanged: `service_role`, column-level grants (`teams` keeps its column-level SELECT for `authenticated`), and tables created by `supabase_admin` (dashboard or extensions), whose default ACL the migration role cannot change: create tables through migrations.

### Second step, 2026-10-06 (`20261006130000_trim_authenticated_unbacked_dml.sql`)

Removed `authenticated`'s INSERT/UPDATE/DELETE on 34 tables where **no RLS policy backs the privilege** (RLS already denied it, so this changes only the error a client would see). Audited against live `pg_policies`, every web, Edge Function, iOS and Android write path, and the `public` functions (no SECURITY INVOKER function writes). Per-table list: the `EXPECTED` map in `src/lib/trim-authenticated-dml-migration.test.ts`, which also fails if a policy created in the migrations depends on a revoked privilege. SELECT was deliberately not touched. `deleteMyAccount` no longer pre-deletes from `activity_days`, `user_progress`, `ai_usage` and `ai_rate_limits` (they had a grant but no DELETE policy, so those deletes were silent no-ops; ON DELETE CASCADE removes the rows). Rule of thumb for new tables: grant exactly what a policy backs.

**The audit found a live bug.** `completeLessonRemote` inserted into `friend_activity_events` through the user's RLS client, but that table has a SELECT policy only, so every web lesson completion that earned XP threw after saving progress and the lesson screen showed 0 XP (since the 2026-09-29 error-surfacing change; the friends-feed event had been silently dropped since 2026-09-19). Fixed: the insert now uses the service-role client, like the `complete-lesson` Edge Function. `src/lib/rls-client-writes.test.ts` now fails if server code writes through `supabase.from(...)` to a table with no policy for that command; mocks had hidden this because they returned success.

### Third step, 2026-10-06 (`20261006140000_read_privileges_and_export_policies.sql`)

- **A GDPR export gap, fixed.** `exportMyData` reads as the signed-in user, and `challenge_completions`, `duel_queue`, `season_cohort_members` and `season_placements` had RLS on and no SELECT policy, so the export silently returned nothing for them (live: 2, 1, 2 and 0 rows). Each now has an own-row SELECT policy. `account.functions.test.ts` fails if any export table lacks a SELECT policy for the user.
- `anon` keeps SELECT only on the nine public content tables (achievements, lessons, levels, placement_questions, questions, scenarios, units, vocab_images, weekly_quests); it lost it on the other 29 (every client read carries a user's JWT). A signed-out request to those now gets SQLSTATE `42501` (HTTP 401 for a request with no user JWT, 403 with one) instead of an empty list. Side effect worth knowing: on Android, a transient token-refresh failure sends a request with only the public key; such a read used to return an empty list (which `RootScreen` could mistake for "never placed") and now errors instead, which its `runCatching` guards treat as no-op. `exportMyData` also now throws, naming the tables, when any table read errors, instead of exporting an empty array.
- `authenticated` lost SELECT on `friend_invite_codes`, `season_cohorts`, `team_kicks`, `team_weekly_rewards` (no policy, no client read path; only SECURITY DEFINER functions and the service role use them).
- Left alone: `content_reports` (write-only by policy; an insert's WITH CHECK may need the column privilege), `teams` (column-level SELECT).

Functions were audited and left alone: only six functions in `public` are executable by `anon`, five are plain invoker helpers and one (`notify_nudge_push`) is a trigger function that cannot be called through the API.

## Snapshot before the change (the rollback reference)

Grants for `anon` / `authenticated`, grouped by identical pattern. Every table listed has RLS enabled. "7" = DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE.

| Pattern | Tables |
|---|---|
| anon 7, authenticated 7 | achievements, ai_rate_limits, ai_usage, challenge_completions, challenge_templates, duel_queue, duels, friend_invite_codes, lessons, levels, placement_questions, podcast_playback, podcast_transcripts, profiles, questions, scenarios, season_cohort_members, season_cohorts, season_placements, team_kicks, team_members, team_weekly_rewards, units, user_weekly_quest_claims, vocab_images, weakness_events, weekly_quests |
| anon 7, authenticated 7 minus INSERT, UPDATE (earlier hardening) | activity_days, language_progress, lesson_completions, review_items, user_achievements, user_progress |
| anon 7, authenticated 7 minus INSERT | friendships |
| anon 7, authenticated 7 minus SELECT (column-level SELECT instead) | teams |
| anon and authenticated both REFERENCES, SELECT, TRIGGER, TRUNCATE | podcast_episodes, podcast_folders |
| anon and authenticated both DELETE, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE | podcast_play_events |
| no anon; authenticated 7 | blocked_users, content_reports, device_tokens, friend_activity_events, nudges |
| service_role only | admin_users, apple_auth_tokens |
| authenticated SELECT only (fixed earlier by 20261006110000) | learning_goals |

Default privileges for `postgres` in `public` before: tables `anon`, `authenticated`, `service_role` each `arwdDxtm`; sequences `rwU`; functions `X`. Only the table default changed. Rollback SQL is at the top of the migration.

## Social, moderation and profile privacy (2026-10-08)

- `profiles`: own-row SELECT policy (`profiles_select_own`, `20261008130800`) replaces the read-all policy. Other learners' public fields (display name, avatar seed, and the leaderboard's user-chosen country) are read only through relationship-scoped SECURITY DEFINER RPCs; no view. `src/lib/profile-exposure.test.ts` and `src/lib/profile-read-sites.test.ts` keep it that way.
- Service-only functions: the moderation helpers and term lists, `_random_team_name`, `notify_nudge_push`, `_new_join_code`, `generate_learner_handle`, `_safe_random_team_name`, `admin_rename_team`, `admin_reset_display_name`, `_reset_failing_public_names`. The only new client-callable functions are `display_name_problem` and `confirm_display_name`.
- New tables: `display_name_migration_backup`, `buddy_age_confirmations`, `buddy_pool_attempts` (SELECT of the caller's own rows, for the data export; writes server-only); `team_name_migration_backup` (server-only, `-- client-grants: none`). Drop both backup tables after 2026-11-08.
- Accepted residual: `pg_net` is installed in `public` (advisor `extension_in_public`); it is not relocatable.

## AI consent, onboarding, devices and podcasts (2026-10-08 to 2026-10-09)

- `profiles.ai_consent_at` is writable only through `set_ai_consent` (a guard trigger refuses direct client writes; `service_role`, `postgres` and `supabase_admin` may write it, so a demo account can be reset). `get_ai_consent` and `set_ai_consent` are granted to `authenticated`. `ai_output_blocked` is `service_role` only (`20261012300000`): it was revoked from `authenticated` because a signed-in client could use it to load the database with moderation checks.
- `get_my_name_status` and `skip_display_name_prompt` (`20261010160000`) are `authenticated`-only (`REVOKE ... FROM PUBLIC, anon`, `SET search_path = public`).
- `claim_device_token` (`20261012400000`) is how a push token moves to the next account on a shared phone.
- `podcast_episodes` is still written only by `service_role`; since `20261012500200` a database CHECK also refuses `published = true` unless `voice_provider` is `deepgram` or `human` (validated by `20261013100000`). `podcast_playback.user_id` defaults to `auth.uid()` (`20261012500000`).
- `buddy_pool_exclusions` (`20261013100100`) is server-only (RLS on, no client grant): `join_buddy_pool` consults it so a seeded demo account cannot enter the real matching pool.
- `teams` and `team_members` row visibility (`20261013100300`): `teams_select_visible` shows a team row only when the team is public or the caller is a member, and `team_members_select_own_team` shows membership rows only for the caller's own team, both through `_my_team_id()` (`SECURITY DEFINER`, `search_path = public`, `REVOKE ... FROM PUBLIC, anon`, `GRANT EXECUTE ... TO authenticated`). Column-level grants on `teams` are unchanged (`join_code` is still not selectable). `get_team_leaderboard` (`20261013100200`) lists public teams plus the caller's own team; its grants are as before (no `anon`, `authenticated` yes).
- Name policy helpers (`20261014100000`): `name_policy_blocked` and the term-list functions it reads (`name_policy_terms`, `name_policy_edge_patterns`, `name_policy_staff_terms`, `name_policy_brand_terms`, `name_policy_brand_roles`, `name_policy_bare_brand_terms`) are service-only, so a client cannot read the blocklist. `display_name_problem` keeps its existing grants.
- `admin_users.added_by` (`20261014100100`) now references `auth.users` with `ON DELETE SET NULL`; the table is still service-role only.
- The `vocab-images` Storage bucket (`20261008140000`) is public-read, 512 KiB, `image/jpeg` only, with no `storage.objects` policy, so an anonymous or signed-in upload is refused by RLS; only the service role uploads.

## Follow-ups

1. ~~Trim `authenticated`'s inert DML privileges~~ done (second step). ~~Inert SELECT~~ done (third step) except `content_reports`.
2. ~~Limit `anon` SELECT to the public content tables~~ done (third step).
3. If a table is ever created by `supabase_admin`, run `REVOKE ALL ... FROM anon, authenticated` on it by hand.

## Fourth step (2026-11-03)

`content_reports`: `authenticated` INSERT is now column-level on `reporter, reported, reason, kind, context`
(`20261103100000`). The table-level grant let a client set `created_at`, which the report-notify throttle counts on, and `id`.
`profiles.active_language` was dropped (`20261103100100`): never written, never read.

## Fifth step (2026-11-04)

`lesson_completion_hits` (`20261104100100`): service-role only, no client privileges. It backs the rolling-hour ceiling
in `complete-lesson` and `completeLessonRemote` (`consume_lesson_completion_slot`, service role only).
`podcast_quiz_questions` and `podcast_quiz_awards` (`20261104100200`): `authenticated` has SELECT only (questions: published episodes only, the answer key is readable like lesson questions; awards: the caller's own rows), `service_role` has ALL. `submit_podcast_quiz` is service role only.

## Sixth step (2026-11-05)

Functions are now closed by default too (`20261105100000`): `ALTER DEFAULT PRIVILEGES FOR ROLE postgres` revokes
EXECUTE on new functions from `PUBLIC`, and in `public` from `anon` and `authenticated`. A migration that adds a
callable function must `GRANT EXECUTE` to the role that calls it; `src/lib/migration-grants.ts`
(`checkNewFunctionGrants`) fails CI for any function created after that migration with neither a revoke naming
`authenticated` nor a deliberate grant. Trigger functions need no grant. The default `pg_net` grants are owned by
`supabase_admin` and are not changed by a migration.

Client writes (`20261105100100`): `weakness_events` has no client INSERT (the server writes it); `device_tokens` has
no client INSERT or UPDATE (`claim_device_token` only) and a token-shape check; `nudges` allows INSERT on
`sender_id, recipient_id` and UPDATE on `read_at` only. A trigger caps nudges and content reports at 20 per hour per
sender and drops podcast play events past 120 per hour. `profiles.country` must be two capital letters
(`20261105100200`). The `podcast-audio` bucket can no longer be listed (`20261105100300`). Unpublished podcast audio sits in the private `podcast-audio-drafts` bucket (`20261128120000`, no storage policy).

### Client write privileges, 2026-11-18 (#628, `20261125100000_client_write_privileges.sql`)

Progress and reward tables are no longer deletable from a client: `authenticated` lost DELETE on `lesson_completions`, `language_progress`, `review_items`, `user_achievements`, and UPDATE and DELETE on `podcast_play_events`. `deleteMyAccount` no longer pre-deletes from them (ON DELETE CASCADE removes the rows with the account). `profiles` went from table-level INSERT/UPDATE to a column-level UPDATE on `avatar_seed`, `theme`, `country`; the name is written only through `confirm_display_name`. Per-table reasoning for the grants that stay is in the migration header.

`src/lib/client-write-grants-guard.test.ts` (parser: `src/lib/client-write-grants.ts`) computes every table's final INSERT/UPDATE/DELETE privileges for `anon` and `authenticated` from all migrations, including the implicit platform grants of tables created before 2026-10-06, and fails on anything not on its reviewed allow-list. A new client write privilege needs an entry there with a reason.

## Trial reminders, Rehearsals and notifications (2026-11-28 to 2026-12-04; migrations read, and client grants on every table below probed read-only in production 2026-12-04)

- `20261128150000_trial_reminders.sql` (#741): `trial_reminders` and `trial_reminder_checked` are server-only (`-- client-grants: none`, `REVOKE ALL ... FROM PUBLIC, anon, authenticated`), both cascade from `auth.users`; `trial_reminder_candidates` is `service_role` only. The step is off unless `TRIAL_REMINDER_ENABLED=true`.
- `20261129100000_rehearsals.sql` (#755, #756): `rehearsals`, `rehearsal_runs` and `rehearsal_free_used` give `authenticated` SELECT only (verified in production: no other client privilege); `20261130100000` adds `rehearsals_off` (server-only; no client privilege in production) and the `rehearsals-close-stale` cron job.

- `20261204100000_rehearsals_several_active.sql` (#794): `create_rehearsal` gains `_max_active integer DEFAULT 1` (the 8-argument version is dropped); `REVOKE ALL ... FROM PUBLIC, anon, authenticated`, `GRANT EXECUTE ... TO service_role`. No table changes; the unique index `rehearsals_one_active_idx` is replaced by `rehearsals_active_idx`.
- `20261204110000_notification_prefs.sql` (#795): `notification_prefs` and `notification_local_plan` have RLS on, an own-row SELECT policy and `GRANT SELECT` to `authenticated` (writes only through the functions below); `notification_log` has RLS on and `service_role` only. Functions: `get_my_notification_prefs`, `set_my_notification_prefs(jsonb)` and `report_local_plan(jsonb)` are `SECURITY DEFINER`, `REVOKE ... FROM PUBLIC, anon` and executable by `authenticated` and `service_role` (they act only on `auth.uid()`); `prune_notification_log` is `service_role` only. Cron job `notification-log-prune` (daily 03:41).
- `20261204120000_notification_gate.sql` (#803): `notification_gate_settings` (one row, `enabled` false; marker `-- client-grants: none`) and `notification_outbox` have RLS on and `service_role` only. Every new function (`notification_gate_enabled`, `set_notification_gate_enabled`, `notification_admit`, `notification_log_sent`, `notification_reserve`, `notification_release`, `enqueue_friend_push`, `streak_freeze_gifts_push`, `duels_push`, `drain_notification_outbox`) is `REVOKE ALL ... FROM PUBLIC, anon, authenticated` and `GRANT EXECUTE ... TO service_role`, as is the replaced `notify_nudge_push`. Triggers `streak_freeze_gifts_push_after_insert` and `duels_push_after_insert` enqueue only while the gate is on. Cron job `notification-outbox-drain` (every 5 minutes).

## Journeys v4 (migrations dated 2026-12-05; applied in production, client grants probed 2026-12-04)

- `20261205100000_journeys.sql`: `journeys` and `journey_free_used` have RLS on, an own-row SELECT policy and `GRANT SELECT` to `authenticated`; `REVOKE ALL ... FROM PUBLIC, anon, authenticated`, `GRANT ALL ... TO service_role`. No client INSERT, UPDATE or DELETE. The journey columns on `rehearsals` (`journey_id`, `journey_step`) change no grant. Functions (`create_journey`, `start_journey_step`, `set_journey_date`, `skip_journey_step`, `end_journey`, `delete_journey`, and the replaced `create_rehearsal` and `close_stale_rehearsals`) are `SECURITY DEFINER`, `SET search_path = ''`, `REVOKE ALL ... FROM PUBLIC, anon, authenticated`, `GRANT EXECUTE ... TO service_role`.
- `20261205110000_journey_shares.sql`: `journey_shares` has RLS on and `service_role` only (marker `-- client-grants: none public.journey_shares`); it holds the SHA-256 of the link token (`token_hash`), never the token. Functions (`create_journey_share`, `revoke_journey_share`, `live_journey_share`, `read_journey_share`, `prune_journey_shares`, and the replaced `end_journey` and `delete_journey`) follow the same rule. `read_journey_share(text)` is the only way a link is opened: it takes a hash, returns counts and flags only, and answers an unknown, expired, revoked or ended-journey link with the same NULL. A signed-in client can neither execute it nor select from the table.
- Account data: `journeys.user_id`, `journey_free_used.user_id` and `journey_shares.user_id` are `ON DELETE CASCADE` from `auth.users`, and `journey_shares.journey_id` and `rehearsals.journey_id` cascade from `journeys`, so `deleteMyAccount` (which pre-deletes only `friendships` as the caller) and the staff delete (`auth.admin.deleteUser`) remove every journey row. The export lists `journeys` and `journey_free_used` with `select *` as the caller and `journey_shares` through the service role with an explicit column list that leaves out `token_hash`. Usage counts (`journey_*` events) are `ops_events` rows with no account id, so there is nothing to export or delete.
- `src/lib/journeys-account-deletion.test.ts` runs both migrations in PGlite and pins all of this: a seeded learner's export holds every journey row and no secret, deleting the account (through the real `deleteMyAccount`, and through the service-role delete alone) leaves zero rows in every journey table while another learner's rows stay, every foreign key cascades, no client role can write a journey table, and every journey function is `SECURITY DEFINER` with an empty `search_path` and executable by `service_role` only. The `pg_net` default grants are untouched (the journey SQL never references `net.`).
- Cron job `journey-shares-prune` (daily 03:47, scheduled only where the `cron` schema exists) runs `prune_journey_shares()`, which deletes links that expired more than 60 days ago.

## Where production stands (probed read-only 2026-11-22, main d8350542; table, RLS and `anon` counts re-probed 2026-12-04, main 090e954d)

- 125 tables in `public`, every one with RLS on (SQL on production, 2026-12-04; 110 on 2026-11-25). `anon` holds SELECT on exactly the nine public content tables (`achievements`, `lessons`, `levels`, `placement_questions`, `questions`, `scenarios`, `units`, `vocab_images`, `weekly_quests`) and no write privilege anywhere. The only function in `public` that `anon` can execute is the trigger function `guard_ai_consent_column` (it cannot be called through the API); the "six functions" count in the third step above is the 2026-10-06 snapshot.
- `authenticated` direct table writes left: `blocked_users` (INSERT, DELETE), `device_tokens` (DELETE), `friendships` (DELETE), `listen_progress` (DELETE), `podcast_playback` (INSERT, UPDATE, DELETE), `tutor_memory` (DELETE), `video_watches` (DELETE) (not re-probed 2026-12-04; the new tables above add only SELECT); column-level `profiles` UPDATE (`avatar_seed`, `theme`, `country`), `nudges` INSERT (`sender_id`, `recipient_id`) and UPDATE (`read_at`), `streak_freeze_gifts` UPDATE (`read_at`), `content_reports` INSERT (`reporter`, `reported`, `reason`, `kind`, `context`). Everything else is read-only for clients or not reachable at all.
- Server-only tables (no `anon` or `authenticated` privilege at all): the staff and support tables (`staff_roles`, `staff_audit_log`, `staff_notes`, `staff_rate_limits`, `user_restrictions`, `pro_grants`, `admin_settings`, `admin_users`, `support_conversations`, `support_messages`, `support_notes`, `support_notify_queue`), `app_switches`, `ai_cost_log`, `ai_cost_daily`, `ai_cost_alert_days`, `ops_events`, `ops_event_alerts`, `ops_health_checks`, `lesson_completion_hits`, `lesson_session_redemptions`, `hector_call_ends` (migration `20261128200000`: one row per saved Hector call, the atomic claim of `/api/hector-call-end`; in the export, cascades on account deletion), `hector_turn_token_uses` (#717, migration `20261128100000`: `REVOKE ALL` from PUBLIC, anon and authenticated; its `consume_hector_turn_use` function is service role only), `explanation_cache`, `apple_revocation_pending`, `revenuecat_erasure_pending`. The security advisor lists them as "RLS enabled, no policy" (INFO, 41 tables as counted by SQL on 2026-11-25: RLS on, no policy; not re-counted since, the server-only tables added after it raise the number); that is the intended state, not a finding.
- **Admin console (#684-#703).** Every `staff_*` and `admin_*` function in `public` is `SECURITY DEFINER` and executable by `service_role` only (no `anon`, no `authenticated`). The console server calls them after `requireStaff` checks the scope; the functions that change anything take the acting staff member and a reason (3 to 500 characters, checked in SQL before any change, written to `staff_audit_log` in the same transaction), and the owner-only ones re-check the actor's role in SQL. See `docs/security.md`. New tables in this rebuild: `admin_settings`, `ops_health_checks` (marker `-- client-grants: none`), `staff_rate_limits`.
- The advisor's other findings are the intended `authenticated` SECURITY DEFINER app functions (63 of them, each a deliberate grant) and `pg_net` in `public` (see `docs/operations.md`).
- Both name-migration backup tables from 2026-10-08 (`display_name_migration_backup`, `team_name_migration_backup`) still exist in production (re-checked 2026-12-04); the "drop after 2026-11-08" note above is overdue (owner decision; the data export still lists `display_name_migration_backup`).
