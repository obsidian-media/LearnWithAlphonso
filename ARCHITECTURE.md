# Architecture

Written 2026-09-13, last substantially updated 2026-12-04 (new sections through #902; the older sections were re-verified 2026-11-22; a full verification pass against
`main` at d8350542, #705, of everything down to the middle of "Native Android app"; earlier passes were against #498 on 2026-11-13 and #365 on 2026-11-04; the 2026-10-07 to 2026-10-09 changes are summarised in the
sections from "AI integrations" through "Release and QA tooling", and the
2026-10-19 to 2026-11-04 changes in "Word cards", "Podcast quiz" and "Anti-farming and quotas" after
"Vocab images") — re-verify
against `supabase/migrations/*.sql` and `src/routes/` before trusting a
detail here; this codebase's own audit history shows even a careful
point-in-time doc goes stale within weeks. This doc favors "where to look"
over "what the answer currently is," since the latter goes stale fast.

## Stack

- **Framework:** TanStack Start (SSR) on Vite 8 + Nitro, React 19
- **Routing:** TanStack Router, file-based (`src/routes/`, see
  `src/routes/README.md` for conventions)
- **Styling:** Tailwind CSS v4, hand-written components (no third-party UI kit;
  `src/components/ui/` was removed 2026-09-13 and is back since the admin console
  redesign, #568, as four small in-house primitives: `Button`, `Card`, `StatPill`, `TileCard`)
- **Client state:** Zustand (`src/lib/progress.ts`)
- **Server state / data fetching:** TanStack Query + TanStack Start server
  functions (`createServerFn`, in `src/lib/*.functions.ts`)
- **Backend:** Supabase (Postgres + Auth + Row-Level Security + RPCs)
- **Package manager:** bun (`bun.lock` is authoritative; there is
  deliberately no `package-lock.json`)

## Request flow

1. A route component calls a server function from `src/lib/*.functions.ts`
   (e.g. `completeLessonRemote`, `fetchDueReviews`).
2. Every server function is wrapped in the `requireSupabaseAuth` middleware
   (`src/integrations/supabase/auth-middleware.ts`), which verifies the
   caller's Supabase JWT and hands the handler a request-scoped Supabase
   client authenticated **as that user** — so normal queries run under RLS,
   not admin privilege. Access is two layers: table privileges for the
   `anon`/`authenticated` roles, then RLS. Privileges are minimal and new
   tables start with none (`docs/database-privileges.md`).
3. Handlers either query tables directly (RLS-scoped) or call a Postgres
   RPC for anything that needs to write across users (friend invites,
   leaderboard) or that needs a hardcoded server-side limit a client
   shouldn't control (AI quota/rate limit). RPCs are `SECURITY DEFINER`
   for exactly those two reasons — see `supabase/migrations/`.
4. `src/integrations/supabase/client.server.ts` (`supabaseAdmin`) is the
   only place with the service-role key, used sparingly and only from
   server-only code (never from a `*.functions.ts` file directly, since
   those ship to the client bundle — see the comment in that file).

## Database (see `supabase/migrations/*.sql` for the source of truth)

| Table                                                            | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`                                                       | Display name, avatar seed, country, theme — one row per `auth.users` row (see `handle_new_user` trigger). **Readable by its owner only** since `20261008130800` (cross-user reads go through relationship-scoped definer RPCs). `name_confirmed_at` marks the one-time public-name step (`confirm_display_name`, `get_my_name_status`, `skip_display_name_prompt`; sign-up never fails because of a name, and old email-prefix names were reset to `Learner-XXXX` handles with a backup table). `ai_consent_at` is the account-level AI consent: written only through `set_ai_consent` (a guard trigger refuses direct client writes; service_role can reset it), read through `get_ai_consent`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `user_progress`                                                  | Account-wide state: streak, longest streak, hearts, hearts refill timestamp, streak freezes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `language_progress`                                              | Per-course state: xp, cefr_level, placement result, league tier. PK `(user_id, language)`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `lesson_completions`                                             | Best score per lesson per course                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `activity_days`                                                  | XP earned per calendar day, powers the activity heatmap and weekly-XP leaderboard scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `hector_turn_token_uses` | #717 (migration `20261128100000_hector_turn_token_uses.sql`): `(sig_hash, part, uses, expires_at)`, how often each (Hector turn token, part) has been spoken by `/api/tts?turn=`; no client privileges at all; written by `consume_hector_turn_use` (service role, 2 uses allowed per part); expired rows are deleted by `run_maintenance_sweep` |
| `speech_days`                                                    | Seconds of the learner's own transcribed speech per LOCAL day since #497 (UTC when no zone is known) (`user_id, day, speech_seconds`); written only by `add_speech_seconds` from `/api/stt`; own-row SELECT; feeds Profile "minutes spoken" |
| `learning_days` / `mastered_words` / `learner_time_zones` / `skill_days` | Build 61 Profile data (`20261107120000_profile_data.sql`, #472): learning seconds per day (lesson and practice; the learner's local day since #497), a marker per retired saved word, the learner's IANA time zone (it sets the day boundary for streaks and days since #497; everything else stays UTC), right/total answers per skill per day. Own-row SELECT only, no client write; written by SECURITY DEFINER functions for the service role. All four cascade on account deletion and are in the account export |
| `listen_progress` | Build 61 "continue listening" (`20261107130000_listen_progress.sql`, #474): `(user_id, episode_id, position_s, completed_at)`. Client SELECT and DELETE only; written by `save_listen_progress(episode_id, position_s)` (user from `auth.uid()`, published episodes only, position clamped to the duration, completion never cleared). Cascades on account deletion and is in the export |
| `explanation_cache` | Build 62 "Explain in my language" (`20261112100000_explain_in_my_language.sql`, #488): one generated explanation per (kind, course, native language, item); `cache_key` is a SHA-256 of the item, never the learner's text; no user id. RLS on, no policy, no client privilege (service role only, marker `client-grants: none`), CHECKs on key, kind, course, language and length. The same migration adds the `explain` AI quota kind (40 a day, 10 a minute) by restating `consume_ai_quota` and `consume_ai_rate_limit` |
| `staff_roles` / `staff_audit_log` / `user_restrictions` / `pro_grants` / `staff_notes` | Build 62 staff console (`20261113100000_staff_console.sql`, #496): who is staff and their scopes (`owner`, `support`, `support_ai`); the append-only action record (no foreign keys, so rows outlive the learner and the staff member; INSERT and SELECT only for the service role and a trigger refuses UPDATE, DELETE and TRUNCATE); a learner's block or ban with reason and who lifted it (one active row per kind); each gifted Pro period (the entitlement itself lives in RevenueCat); internal notes. All five: RLS on with no policy, service role only. Every change goes through a SECURITY DEFINER function (`staff_record`, `staff_set_restriction`, `staff_lift_restriction`, `staff_revoke_sessions`, `staff_search_users`, `staff_add_note`, `staff_record_pro_grant`, `staff_record_pro_revoke`, `staff_add_member`, `staff_update_member`, and the team and report helpers) so the change and its record row commit together. `is_restricted(uid, kind)` is also executable by `authenticated`. `20261113100100_restriction_enforcement.sql` makes block and ban hold in every RPC and policy where learners meet. `user_restrictions` and `pro_grants` are in the account export; notes and the record are not |
| `user_progress.day_basis` / `learner_local_date` | Build 62 local-day streaks (`20261114100000_local_days.sql`, #497): `day_basis` is `utc` (every streak before the switch) or `local` (what the stored `last_active_date` means); `learner_local_date(user, instant)` is the learner's calendar date, UTC without a valid zone |
| `practice_calls`                                                 | One row per Practice or campaign call: the server's tally of judged replies (right, short, English); written only by `record_practice_reply` from `/api/chat`; own-row SELECT |
| `practice_stars`                                                 | Best stars (1 to 3), plays and last played per user, course and item; written only by `finish_practice_call` from `POST /api/practice`; own-row SELECT; drives Continue on the Practice hub |
| `achievements` / `user_achievements`                             | Achievement catalogue + unlocks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `friendships`                                                    | `(user_id, friend_id, status)`, written both directions atomically by `accept_friend_invite`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `friend_activity_events`                                         | Feed rows (`lesson_completed`/`streak_milestone`/`league_promotion`) written by `complete-lesson`/`completeLessonRemote` when something feed-worthy happens; read scoped to friends via `friendships`                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `nudges`                                                         | `(sender_id, recipient_id, read_at)` — the weaker, polling-based nudge-a-friend feature (see "Native iOS app" below); recipient's app checks for unread rows on foreground, not real push                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `review_items`                                                   | SRS queue: `(user_id, item_key, language)` unique, `ease`/`interval_days`/`repetitions`/`due_on`/`lapses`. `source` (`"lesson"` default / `"weakness"` / `"saved_word"`) discriminates a real lesson-question item from the two self-contained kinds: a synthetic weakness-detection item (`weakness_label`/`weakness_display`/`prompt`/`choices`/`answer_index`/`explanation` — embedded gradable content, no `lessons`/`questions` row to point at) and a learner-saved word (`saved_word`/`saved_context` plus the same prompt/choices/answer/explanation, written only by `POST /api/define-word`; `lesson_id = "savedword"`, `item_key = "savedword:<16 hex>"`). `grade-review` and web `gradeReview` grade both self-contained kinds from the stored `choices[answer_index]`. See "AI integrations" below.                                                                                                                                                                                                            |
| `ai_usage`                                                       | Daily per-kind (chat/stt/tts/translate/define/hector) request counter, read by `consume_ai_quota`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `ai_rate_limits`                                                 | Per-minute per-kind request counter, read by `consume_ai_rate_limit`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `lesson_completion_hits` | Anti-farming (#367): one row per accepted lesson completion `(user_id, at)`, service-role only (`-- client-grants: none`), pruned after 2 days by `consume_lesson_completion_slot`. See "Anti-farming and quotas" |
| `podcast_quiz_questions` / `podcast_quiz_awards` | Podcast quiz (#374): authored questions keyed by (course, folder slug, episode slug), seeded from `src/data/podcast-quizzes.ts` by a generated migration, and the per-user best score per episode that XP is paid against. `authenticated` has SELECT only (questions: published episodes only, and, like lesson questions, the key is readable; awards: own rows); every write goes through `submit_podcast_quiz` / the `complete-podcast-quiz` Edge Function. See "Podcast quiz" |
| `levels` / `units` / `lessons` / `questions`                     | Curriculum data mirrored from `src/data/curriculum.ts`/etc. into real tables (`scripts/seed-curriculum-db.ts` populates them) — exists so the `complete-lesson` Edge Function can validate a completion claim server-side without bundling curriculum JSON. **The web app itself still reads `curriculum.ts` directly, not these tables** — same precedent as `achievements` below. See `docs/archive/2026-09/2026-09-18-curriculum-db-schema-design.md`.                                                                                                                                                                                     |
| `vocab_images` / `placement_questions` / `scenarios`             | Same mirroring, for the rest of the curriculum-adjacent static data (`src/data/vocab-images.ts`, `placement.ts`, `scenarios.ts`) — currently no consumer queries these yet. The `vocab_images` rows point at the self-hosted public `vocab-images` Storage bucket (see "Vocab images" below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `teams` / `team_members` / `team_weekly_rewards`                 | V4 #7 (deeper gamification) — persistent groups: invite code, public/private, `switch_locked_until` (7-day anti-hop lock), `_random_team_name`/`_join_team_impl` shared join logic with `FOR UPDATE` locking. Weekly-XP-sum leaderboard (`get_team_leaderboard`) and a lazy-resolved weekly win bonus (+100 XP to last week's #1 team's members, granted as a side effect of the next `get_my_team` read, no cron). Added `supabase/migrations/20260922040000_teams.sql`. **Broken until 2026-10-06:** `_join_team_impl` and `get_my_team` shipped with an unqualified `team_id` that clashed with their own `RETURNS TABLE(team_id ...)` column (run-time error 42702), so no team could be created or joined and a member could not load their team (`claim_weekly_quest` had the same mistake in a `SELECT xp INTO` and stopped every weekly quest claim); fixed in `20261006170000_fix_team_joins_and_course_aware_payouts.sql`, and `src/lib/plpgsql-output-column-clash.test.ts` now guards the class. The weekly +100 team bonus pays each member on the course they study (their latest completed lesson), not `profiles.active_language`. **Private teams are private (2026-10-10, #272, #273):** `get_team_leaderboard` lists public teams plus the caller's own team; the `teams` SELECT policy `teams_select_visible` shows a row only when the team is public or the caller belongs to it, and `team_members_select_own_team` shows membership rows only for the caller's own team, both via the `SECURITY DEFINER` helper `_my_team_id()` (callable by signed-in users, not by `anon`). The apps read these tables directly only for the team-name report lookup (a team shown on the public board) and the account export (the caller's own row); everything else goes through definer functions. The `get_my_team` last-week winner is deliberately global (it only decides the payout). |
| `season_cohorts` / `season_cohort_members` / `season_placements` | V4 #7 — Duolingo-style weekly promotion/demotion ladder, ~30-person cohorts ranked by weekly XP, 5 divisions. Resolved by the `get-season-status` Edge Function (below), not raw SQL — the ranking/promotion math (`floor(size/3)` promote, `floor(size/6)` demote) is unit-tested Deno/TS, not PL/pgSQL. No client RLS policy — only the Edge Function (service_role) touches these directly. Added `supabase/migrations/20260922050000_season_ladder.sql`.                                                                                                                                                                                    |
| `challenge_templates` / `challenge_completions`                  | V4 #7 — fixed weekly solo goals (6 seeded templates), same DB-seeded pattern as `achievements` rather than hardcoded TS constants (a deliberate deviation from that plan's original framing). `get_weekly_challenges()` RPC computes live progress per caller.                                                                                                                                                                                                                                                                                                                                                                                  |
| `team_missions` / `team_mission_rewards` | Study-together Part 1 (`docs/archive/2026-10/2026-10-06-study-together-design.md`) -- a weekly shared goal per team of 2+ members: target = members x 4 lessons, snapshotted on the first read of the ISO week (UTC) so late joiners raise it only next week. Progress is lessons (one `lesson_completions` row per user per lesson, so replays do not count) first completed this week by current members, counted from the later of the week start and their `joined_at`. Reaching the target pays +50 XP to each member with a contributing lesson, once, lazily on the next read (previous week resolved too), guarded by an atomic `UPDATE ... rewarded_at IS NULL`; no cron. `team_missions` is server-only (no client grant); `team_mission_rewards` is readable by its owner for the data export. All logic is in `get_team_mission()` (SECURITY DEFINER; helpers `_team_mission_count`/`_resolve_team_mission` are not client-callable); the web wording lives in `src/lib/team-mission.ts`, pinned by `team-mission.fixtures.json` for iOS/Android. Members who are paid also unlock the `team_player` achievement (category `team`, granted by `_resolve_team_mission` in the same payout via `20261006160000_team_player_badge.sql`; no client stat exists for that category, so only the server can unlock it; the catalog entry is mirrored in `src/data/achievements.ts` and the three bundled JSON copies). Added `supabase/migrations/20261006150000_team_missions.sql`. |
| `buddy_pairs` / `buddy_members` / `buddy_requests` / `buddy_weeks` | Study-together Phase 3a (friends only): a pair of accepted friends with a shared weekly goal (3 distinct lessons each, from the pairing) and a streak with one grace week, resolved lazily by `get_my_buddy` (`_resolve_buddy_pair`, `FOR UPDATE` on the pair, one `buddy_weeks` row per judged week). One active buddy per user = `buddy_members.user_id` PRIMARY KEY. Requests: at most one pending per two people (unique partial index on least/greatest). All writes through SECURITY DEFINER RPCs returning a typed `status`; clients only SELECT their own rows (`buddy_members` is server-only). Triggers on `friendships` (delete) and `blocked_users` (insert) end the pair via `_end_buddy_pair_between`. Migration `20261006180000`. |
| `buddy_messages` | Study-together Phase 5: preset messages between buddies, preset id only (CHECK list of 8), written only by `send_buddy_message` (active pair, `_lock_buddy_users`, 20 per sender per hour), read through `get_buddy_messages` (active pair, newest 50) or RLS (own pairs, history kept after a pair ends). Migration `20261007100000`. |
| `buddy_pool` / `buddy_settings` | Study-together Phase 3b: opt-in matching. `buddy_pool` = one row per learner waiting (course, CEFR level), owner-readable; `buddy_settings.matching_enabled` (server-only) is the kill switch. `join_buddy_pool` (pool advisory lock; same course, CEFR within one step, no block, no past pair; oldest first) pairs via `_create_buddy_pair(.., 'match')`. Migration `20261007120000`. |
| `buddy_age_confirmations` / `buddy_pool_attempts` / `buddy_pool_exclusions` | Matching hardening (`20261008130700`, `20261013100100`): a durable record of the 13+ declaration, per-learner attempt counts behind the matching rate limits (20 tries an hour, 3 matches a week), and an exclusions table (RLS on, no client access) that `join_buddy_pool` checks so a seeded demo account can never enter the real matching pool. The first two are in the data export. |
| `duel_queue`                                                     | V4 #7 — open/stranger duel matchmaking (as opposed to `duels`' friend-challenge flow): `join_open_duel_queue(_course, _match_by_level)` uses `FOR UPDATE SKIP LOCKED` to safely match two waiting rows concurrently, going straight to an `active` duel with XP baselines captured (mirroring `respond_to_duel`'s logic, since both sides already consented by queueing — no separate accept step). Added `supabase/migrations/20260922030500_weekly_challenges.sql`, which also fixed a real pre-existing bug: `duels.course`'s `CHECK` constraint only allowed `('en','fr')`, silently breaking Spanish duels since the V4 #1 Spanish launch. |

| `podcast_folders` / `podcast_episodes` / `podcast_playback` / `podcast_play_events` | Podcast library Phase 1a — a self-referencing folder tree of arbitrary depth (the editorial Course/Level/Series shape is a convention for filling it, not a schema constraint), published episodes, per-user resume positions, and play events. Only `service_role` writes folders and episodes; there is no client insert/update policy on either. Two constraints carry weight: root folder slugs need their own partial unique index because Postgres treats `NULL` parent_id values as mutually distinct, and cycle prevention lives in `src/lib/podcast-tree.ts` (tested) rather than a trigger, since only the CLI writes. Added `supabase/migrations/20260926030000_podcast_library.sql`. **`podcast_play_events` is written only through `record_podcast_play_event()`** -- the direct INSERT grant it shipped with let any signed-in client write arbitrary `seconds_listened`, arbitrary `started_at`, and any episode id including unpublished ones (foreign keys do not consult RLS), on the one table Phase 2's XP and SRS wiring is meant to trust. Hardened the same way the gamification tables were in `20260920050000`; see `20260926223031_podcast_play_event_rpc.sql`. `podcast_playback` deliberately keeps its direct grant: falsifying your own resume position affects only you. **Since 2026-10-08:** `podcast_playback.user_id` defaults to `auth.uid()` (`20261012500000`; the iOS first save upserts on `(user_id, episode_id)`), `podcast_episodes` records `voice_provider` and `voice_model` (`20261012500100`; rows from before provenance tracking defaulted to `unknown`), and `CHECK (NOT published OR voice_provider IN ('deepgram','human'))` (`20261012500200`, validated by `20261013100000`) makes licensed-only publishing a property of the table rather than of one tool. The episodes live today are AI-narrated with Deepgram Aura-2 voices (21 published on 2026-11-22, all `voice_provider = 'deepgram'`; the per-language split was not re-derived); the unlicensed audio (69 rows with provenance `unknown`) is unpublished. |
| `podcast_transcripts` | Podcast library Phase 2a. One row per episode (`episode_id` PRIMARY KEY, cascade), plain text with blank-line paragraph breaks. **An accessibility obligation, not a feature**: the players carry no captions, so without text on screen an episode is unavailable to deaf and hard-of-hearing learners. A separate table rather than a column on `podcast_episodes` because the episode row is read by every folder listing and every search, and a transcript is kilobytes nobody needs until they open one episode. Plain text only -- timed cues need forced alignment against the audio, which is the Deepgram path and is gated on the unrun chunk-join probe. Added `supabase/migrations/20260927230000_podcast_transcripts.sql`, versioned deliberately after **both** `20260926030000` and `20260926223031`: wall-clock "now" was 2026-09-25, which sorts below both, because the library migration was itself renumbered forward out of a version collision. **A transcript is not the TTS script** -- `--transcript` rejects markup, since episode 1's script carries ElevenLabs SSML that would otherwise render to the exact readers the feature exists for. |
| `blocked_users` / `content_reports` | App Store compliance for user-generated content: Apple requires a way to block and report when an app carries social features, and this one has friends, nudges, duels, open matchmaking and leaderboards. **The table is the easy half.** A block that stores a row and changes nothing is a guard that cannot act, so the block is enforced at every path a blocked relationship could reach -- `get_friends_progress`, `get_leaderboard`, `join_open_duel_queue`, `create_duel`, `accept_friend_invite`, the `nudges` insert policy, and the `friend_activity_events` RLS policy. `blocked_users` is owner-scoped (a user reads, adds and removes their own blocks). `content_reports` is **insert-only with no select policy for anyone including the reporter** -- same reasoning as `admin_users`: a report list a client can read is one an abuser can audit. Added `supabase/migrations/20260928020000_block_and_report.sql`. **Block and report are two of the four things Guideline 1.2 actually requires** for an app with user-generated content -- filtering objectionable material *before* it posts, and published contact information, are the other two. A 2026-09-28 audit found the filter was the one genuinely missing piece: `profiles.display_name` and `teams.name` (the only user-authored text shown to other users) had length checks only, nowhere in the codebase. `20260930030000_ugc_content_filter.sql` closes it -- a `BEFORE INSERT OR UPDATE OF display_name` trigger on `profiles` (the one write path with no server function to validate in, since it's a direct PostgREST PATCH from iOS) plus an inline check inside `create_team` itself, both calling one shared `contains_blocked_term`/`normalize_for_moderation` pair so there is exactly one blocklist to review or extend. Deliberately documented as a real, working baseline rather than a claim of completeness -- report/block remain the backstop for anything it misses. **Superseded in detail by the 2026-10-08 moderation work**: the filter is now v2 (Unicode normalisation, bidi overrides refused, punctuation-split words caught, one rule set shared by `display_name_problem` and `team_name_problem`), `content_reports` gained `kind` (`user`, `team_name`, `ai_response`) and `context`, and each new report notifies the owner; see "Moderation, names and reports" below. |
| `apple_auth_tokens` | Apple refresh tokens, stored **only** so account deletion can revoke the Sign in with Apple grant -- which Apple requires and checks. **RLS enabled with zero policies** plus `REVOKE ALL FROM anon, authenticated`: a refresh token a client can read is a credential it can exfiltrate, and this one authorises Apple identity operations for the whole app. Deliberately no own-row policy -- the app never reads it back, it only ever posts a fresh authorization code to `/api/apple-link`. We store the refresh token rather than the authorization code because the code is single-use, five-minute-lived, and the app's copy does not survive relaunch, so "sign in with Apple, quit, return tomorrow, delete account" would have had nothing to revoke with. Added `supabase/migrations/20260928030000_apple_auth_tokens.sql`. |

**Podcast on iOS (Phase 1b).** `PodcastClient` in `LearnWithAlphonsoKit` is the
first time the iOS app fetches _content_ from the server rather than its
bundle — `ContentStore` is deliberately "No network calls, no async" because
curriculum ships in the binary, which podcast content cannot do if the library
is to grow without an App Store release. Models, folder-tree logic, resume
clamping and audio-URL building are ported into the Kit so they are actually
tested; the app target has no unit tests anywhere in this repo.

Resume position uses **optimistic concurrency on `podcast_playback.updated_at`**:
the client sends the value it last read and the write is rejected if the stored
one moved on. Guarding on position magnitude would reject a deliberate rewind,
and guarding on `now()` would accept the stale write it is meant to reject,
since `now()` is evaluated when the write lands. Only observation recency
separates a stale device's flush from a rewind.

Audio is one `AVPlayer` owned by `RootView` above the view tree, with
`UIBackgroundModes=audio` (App Store review-visible) and the `.playback`
category. Interruptions are handled **by type**: `.shouldResume` is honoured for
a call, alarm or Siri, and suppressed only when one of the app's own mic screens
took the session, tracked by `RecordingState` and read at interruption-_began_
because a recorder's `stop()` is itself what makes iOS send `.shouldResume`.
Reading the session category instead would be wrong — a lingering
`.playAndRecord` is a known problem in this app.

**Podcast admin deployment.** Live at **admin.learnwithalphonso.com** (the old
`admin.alphonsoecosystem.app` host still answers),
served by a **separate Vercel project** (`learnwithalphonso-admin`) built
from this same repo with `bun run build:admin`. No admin code is in the
learner project's build and no key was added to it.

One behaviour to understand before testing anything: the project keeps
Vercel Auth at **`all_except_custom_domains`**, so the `*.vercel.app`
deployment URLs answer with a 302 to Vercel's SSO before the app is
reached, while the **custom domain serves the app directly**. That makes
the custom domain the only place where the allowlist is the thing being
exercised -- a "non-admin is refused" check run against a deployment URL
is checking Vercel, not `admin_users`, and would pass no matter what the
allowlist said.

`SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_PUBLISHABLE_KEY` are scoped to
the **production** target only. Preview deployments therefore build but
cannot reach Supabase, which is the right trade for an admin surface:
a preview URL of a service-role-holding app is a liability, not a
convenience.

**`admin/start.ts` is not optional.** `srcDirectory: "admin"` means
TanStack Start loads `admin/start.ts` and never `src/start.ts`, so the
admin app needs its own copy registering `attachSupabaseAuth` as a global
`functionMiddleware`. Without it no middleware is registered at all, the
browser attaches no bearer token to any serverFn RPC, and
`requireSupabaseAuth` rejects every admin call -- which presents exactly
as a rejected login: sign in, land on `/`, `adminWhoAmI` throws, bounce
back to `/signin`. Nothing in the build, the types or the suite could see
it, because the missing piece was a file nothing referenced by name.
`admin-route-isolation.test.ts` now asserts the file exists, registers the
attacher, and lists the _same_ middleware as `src/start.ts` -- add one
there and it must be added here.

Sign-in (`src/components/console/auth/SignInScreen.tsx`, rebuilt in the #684 to #703 console redesign, which
also rebuilt the 11 console screens: Home, Support, Users, Numbers, Staff, Reports, Action record, Health,
Sign-in, Podcasts and the shell; every admin route sits under `console-no-hardcoded-data.test.ts` and its
`LEGACY_ROUTES` is empty) offers **Google and email/password**, plus a reset link, then a second-factor step. Google
matters because the owner's account carries both `email` and `google`
identities, and an admin page that only accepted a password would look
like it was rejecting someone who normally clicks "Sign in with Google"
-- at exactly the moment they need to get in. Offering both costs nothing
in authorization terms: `requireAdmin` decides what a caller may do, and
the provider only decides how they proved who they are.

The OAuth callback lands on **`/signin`, not `/`**. The client exchanges
the PKCE `code` from the URL on load, and `/`'s loader calls
`adminWhoAmI` immediately -- landing there races the exchange and bounces
a valid admin straight back to the sign-in page. `/signin` has no loader
guard, so it waits for the session and then navigates.

**Prerequisite in the Supabase dashboard:** `https://admin.learnwithalphonso.com/**`
(and, while the old host is kept, `https://admin.alphonsoecosystem.app/**`; the dashboard setting itself is
unverified here, it is not readable from the repo) must be in Authentication → URL Configuration → Redirect URLs, or Google
sign-in is refused before it starts. Password sign-in works without it,
which is what makes this easy to miss. Password reset deliberately
redirects to the LEARNER app's existing `/reset-password` route rather
than a second copy built here.

The allowlist is seeded by hand in the SQL editor, once:

```sql
insert into public.admin_users (user_id, note)
select id, 'account owner' from auth.users where email = '<owner email>';
```

There is deliberately no bootstrap endpoint, no seed script and no
environment variable naming an email -- every self-bootstrapping admin
mechanism is an authentication bypass waiting for a misconfiguration.

**App Store compliance surface (2026-09-26).** Four things an external
audit found missing, all now shipped, recorded together because they are
one requirement set rather than four features.

**Sign in with Apple** is mandatory under Guideline 4.8 once an app
offers Google. `AppleSignIn.swift` (`AppleSignInCoordinator`) drives
`ASAuthorizationController` directly -- a sibling to
`GoogleSignInPresenter`, not a shared abstraction, because Apple's flow
is a native controller and Google's is a web session and forcing one
path would fight both. The nonce detail is the one that matters: the
**SHA-256 hash** goes to Apple on the request, the **raw** string goes to
GoTrue, which hashes it and compares against the token's `nonce` claim.
Getting that backwards is a replay vulnerability that still authenticates
successfully.

The entitlement is written to **three** places -- `project.yml` and both
hand-written `.entitlements` files -- because `project.yml`'s generated
entitlements file is **not** what either build config signs with; both
override `CODE_SIGN_ENTITLEMENTS`. Adding it only to the obvious place
compiles fine and fails at runtime with no error.

**The App Group entitlement (`group.com.obsidianmedia.learnwithalphonso`,
app ↔ widget shared UserDefaults) hit exactly this trap for real**,
found in a 2026-09-28 audit: `project.yml` declared it, and the
widget's own entitlements file (auto-generated, no override) correctly
had it -- but both hand-written app entitlements files never did, so
the main app could read the App Group's own capability being enabled
on the App ID (confirmed live) but was never actually authorized to
*write* into the shared container in a signed build. Fixed the same
way Sign in with Apple's own gap above was; proven with a real signed
archive run afterward, not just a source-level fix, since a
provisioning profile that predates a capability being enabled would
fail codesigning outright.

**Apple token revocation** (`src/lib/apple-revocation.ts`) closes what
Apple requires on account deletion. It is server-side because the
`client_secret` is an ES256 JWT signed with the team's `.p8`, which
cannot ship in a binary. Signed with Node's own crypto rather than a JWT
dependency; `dsaEncoding: "ieee-p1363"` is load-bearing, since Node
defaults to DER and Apple answers `invalid_client` without saying the
encoding is why. **Deletion never fails on it** -- a user's right to
delete their account cannot depend on Apple being reachable, so the
outcome is reported as `appleRevocationStatus`
(`"revoked" | "not_applicable" | "failed"`) and deletion proceeds
regardless. Was a bare boolean that collapsed "nothing to revoke" and
"revocation genuinely failed" into the same `false` -- and neither the
web nor the iOS client ever actually read the result, so a real failure
had no trace anywhere (found in the same audit). Both server call sites
now log the `"failed"` case, and the iOS `AccountClient` decodes and
logs it too.

**Native account deletion and export** live in Settings and call the
_same_ `deleteMyAccount`/`exportMyData` the web uses, through thin routes
in `src/routes/api/`. Apple requires deletion to be initiated in the app;
a link out to a web profile is what gets rejected.

**AI consent (rewritten 2026-10-08; the earlier per-device `AIDisclosureGate` flag is gone).** Consent is an account fact (`profiles.ai_consent_at`) enforced by the server on every AI endpoint; see "AI consent, safety and the chat model" below. On iOS the Kit's `AIConsentStore` reads and writes it through `get_ai_consent` / `set_ai_consent` (a choice made on the web counts on iOS and the reverse; a failed read is a retry state, never "AI is off"; a 403 `ai-consent-required` from any AI call closes the gate). Screens that are wholly AI (Hector, Practice, Campaigns) sit behind a gate that is never unmounted once shown, so a transcript survives a withdrawal. Lessons and review are never walled: each item decides (`AIConsentPolicy`). A translate answer is graded on the device without consent and offers "Turn on AI grading", `SpeakQuestionCard` types by default and names the cause when it falls back, and placement is graded on the device only. Settings has the "AI features" switch (off withdraws at once).

**Save-any-word (Hector, Practice and Campaign replies, English-course lesson explanations and podcast transcripts, 2026-10-05).** In `HectorView`, `ConversationView` and `CampaignView`, each assistant reply is a `TappableText` (one shared view; it takes the course and hands back a ready `SaveWordRequest`): one `Text` built from an `AttributedString` whose word runs carry `lwa-word://save?w=...` links (`WordSegmenter` + `WordLink` in the Kit), with an `OpenURLAction` turning a tap into a `SaveWordSheet`. The saved sentence is the one the word was TAPPED in (`WordSegmenter.sentence(containing:in:atOffset:)`; the link carries the word's Character offset), it must match the word as a WHOLE word because `POST /api/define-word` rejects a sentence that does not contain it as one, and its 300 limit is measured in UTF-16 units like the server's JS `.length`. Words the server would reject (over 40 units after NFC) are not linked, and "letter" is Unicode category L, exactly the server's `\p{L}`. `AIConversationClient.defineWord` calls the route, which makes one AI call and stores a self-contained `saved_word` review item; `ReviewQueueView` renders any `ReviewItem.isSelfContained` item through `question(fromWeaknessItem:)`, and the web review page does the same. Lesson and review explanations reach it through the environment: a screen provides `saveWordHandler` once and the shared `ExplanationView` / `AlphonsoTipCard` read it, for every word in the English course and, in French and Spanish, only for the course-language spans (`SavedWordPolicy`, `CourseLanguageSpans`), because those explanations are English text with quoted foreign words. `TappableText` takes an explicit required `Mode` (`.allWords`, `.spans`, `.plain`), so "no spans" can never silently switch off saving in Hector replies or transcripts. Podcast transcripts (`PodcastTranscriptSheet`) use `TappableText` in `.allWords` mode under the episode's own course. Saving needs the same AI consent as every other AI path (`AIDisclosureGate`, with `.aiDisclosureSheet` presenting it on demand).

**Save-any-word on the web (phase 4, 2026-10-05).** `SaveWordProvider` (`src/components/SaveWord.tsx`) holds one confirmation dialog and exposes an `open(request, returnFocusTo)` function through context; `TappableText` renders each savable word as a `<button>` that calls it, and renders plain text when there is no provider above it or `allowsSaving(course)` is false (en, fr and es since #371). In a French or Spanish lesson only the spans `courseLanguageSpans` proves are course-language are tappable (translate answers, listening audio text, speak answers, and mc/fill answers whose prompt names the language), and the saved sentence is that text, never the English around it; iOS (`CourseLanguageSpans.swift`, #373) and Android (#372) twin it and all three assert one shared `save-word-spans.fixtures.json`. Pages opt in with a wrapper component registered as the route `component` (`ConverseChatPageWithSave`, `CampaignChatPageWithSave`, `LessonPageWithSave`, `ReviewPageWithSave`); `PodcastTranscriptPanel` wraps its own body. The dialog shows the word and the sentence and states that they are sent to an AI service BEFORE anything is sent, then calls `POST /api/define-word` through `saveWord` (`src/lib/saved-word-client.ts`), which maps the route's statuses to the same user messages as iOS and treats a 200 of the wrong shape as a failure. The tapped sentence is chosen by position (`saveRequestFor`), windowed to 300 UTF-16 units in code points around the tapped occurrence. Transcript words are `tabIndex=-1` (hundreds of tab stops would bury the page) with a keyboard path instead: one tabbable "Browse words with the keyboard" button focuses the first `[data-save-word]` and a native keydown listener on the scroll container walks them with the arrow keys; chat and explanation words are tabbable. No new route, table or quota: the web reuses the route and the stored row shape unchanged.

**Learning goal planner (2026-10-06).** `learning_goals(user_id, language, target_level, target_date, created_at, updated_at)`, PK `(user_id, language)`, RLS select-own, no client write grant. `/api/learning-goal` authenticates with the Bearer token, reads `language_progress.cefr_level` and `lesson_completions` once (`loadLearnerState`, which throws on a database error so a failed read is a 500 and never "no goal"), and calls the pure `planGoal`. Lessons remaining are the uncompleted lessons in the course's units from the learner's CURRENT level through the target level (a learner who placed at B1 is not charged for A1); the weekly requirement is that number over the weeks left, rounded up, with at least a one-day week; status compares first-completions of IN-SCOPE lessons in the last 7 days to it (`just_started` for the first 7 days or a preview, `ahead` at 1.25x, `expired` once the date is today or earlier, with no weekly number). `goal.createdAt` is normalised to ISO-8601 with milliseconds and Z for Swift decoders. The web offline cache is keyed by user id and used only when the failure is network-offline. A target below the learner's level returns `plan: null` rather than an error. GET with `targetLevel` and `targetDate` is a preview that writes nothing. Days are UTC like the rest of the app.

**Learning goal planner on iOS (2026-10-06).** Kit: `LearningGoalClient` (same init and one-shot 401 refresh as `AIConversationClient`) maps statuses to `LearningGoalError` (`invalid(reason)`, `notSignedIn`, `unavailable`, and `offline` for any `URLError`), `LearningGoalDecoding` reads the route's JSON with `JSONSerialization` (a required field missing or mistyped is `.unavailable`; an unknown `status` or `realism` string is `.unknown`; `createdAt` is a plain string), `GoalCopy` is the wording plus UTC day helpers, `GoalCache` is a `UserDefaults` cache keyed by user id and course holding only a state with both goal and plan. App target: `GoalCardView` is a `Section` in `LessonBrowserView` above the weekly challenges; a reload for a course the learner has left is ignored; the cached plan is shown only for `.offline`, with editing disabled; a failed remove is an inline error, not offline; `GoalSetupSheet` previews with `.task(id:)` so a newer selection cancels an older preview, and the DatePicker is pinned to the UTC calendar and time zone.

**Team mission on iOS (2026-10-06).** Kit: `TeamMission` (decodes one `get_team_mission` row, owns the wording word-for-word with `src/lib/team-mission.ts`; a missing or mistyped field returns nil, an unknown status falls back to in progress, days left never go negative, percent rounds down and a zero target never divides) and `ProgressSyncClient.getTeamMission(now:)` (the RPC with the user's token; no team returns nil, a server error or a malformed row THROWS so a broken contract never looks like "no team"). `Tests/.../Fixtures/team-mission.fixtures.json` is a byte-for-byte copy of `src/lib/team-mission.fixtures.json`, pinned by `src/lib/team-mission-ios-fixtures.test.ts`. App: `TeamMissionSection` (`TeamMissionCardView.swift`) is self-contained like `WeeklyChallengesSection`: nothing while loading, without a team, or on failure; mounted on `TeamsView` (which passes its member count as `reloadKey`, so a kick that turns a two-person mission into "invite a friend" refreshes the card) and the Learn tab. It uses `session.freshAccessToken()` like the goal card. The SwiftUI layer is compiled by CI (`ios-app-build`) but not run on a device by this change. Not in any build.

**Team mission on Android (2026-10-06).** `:core` (pure JVM): `TeamMission` + `buildTeamMission` (decodes the row's values and owns the wording, word-for-word with `src/lib/team-mission.ts`; `TeamMissionStatus.fromWire` reads an unknown status as in progress, days left never go negative, percent rounds down, a zero target never divides, an impossible `week_end` is a contract break), `ProgressSyncClient.getTeamMission(nowMillis)` (the RPC; no team returns null, a server error or a row that does not decode THROWS at the client, so a broken contract never looks like "no team"; `TeamMissionModel` then shows no card for any failure, as the web card and iOS do), and `TeamMissionModel` (refresh logic with a generation counter so a slow older answer cannot overwrite a newer one, a failure shows nothing, a cancellation leaves the card as it was). `core/src/test/resources/team-mission.fixtures.json` is a byte-for-byte copy of `src/lib/team-mission.fixtures.json`, pinned by `src/lib/team-mission-ios-fixtures.test.ts` (which covers both native copies). App: `TeamMissionViewModel` (thin wrapper) and the stateless `TeamMissionCard`; the Learn screen refreshes it on every entry and only adds the list item while there is a mission, and the team screen refreshes it when the member count changes (a removal). Merged but in no release; the Compose layer is compiled and lint-checked by CI, not run on a device (DEVICE-CHECKLIST.md has the manual steps).

**Learning goal planner on Android (2026-10-06).** `:core` (pure JVM): `ApiHttp.get/put/delete` (bearer token and one refresh-retry on a 401, like `post`); `LearningGoalClient` (implements `GoalApi`) maps 400 to `Invalid(reason)`, 401/403 to `NotSignedIn`, other non-2xx to `Unavailable`, `java.io.IOException` to `Offline` and rethrows `CancellationException`; `LearningGoalDecoding` reads the JSON strictly (a required field missing or mistyped is `Unavailable`; unknown `status`/`realism` are `UNKNOWN`; `createdAt` is a plain string); `GoalCache` over a `GoalCacheStore` keyed by user id and course; and `GoalCardModel`, a `StateFlow` state machine whose `generation` counter makes every load, save and remove drop its result when a newer request started or the course changed (cache writes and clears are NOT dropped: they belong to the request's own course and user). `:app`: `GoalPrefsStore` (SharedPreferences), `GoalCardViewModel` (one per course, keyed in `LearnScreen`), `GoalCard` and its setup dialog (the Material3 date picker works in UTC milliseconds, which is exactly the app's UTC day).

**Follow-ups after phase 4 (2026-10-05).** The extra-practice explanation after a lesson is tappable on both platforms (web passes `saveCourse` to `AnswerFeedback`; iOS gives `GeneratedPracticeSection` the same `SavedWordPolicy` gate and `saveWordHandler` as `ExplanationView`). Sentence splitting (`splitSentences` in `word-segmenter.ts` and Kit `WordSegmenter.swift`, same rules, change them together) ends a sentence at a full stop only when whitespace follows it and it is not after an abbreviation (`ABBREVIATIONS`), the tail of a dotted abbreviation (e.g.), or a capital initial other than I/A. The demo seed (`scripts/seed-demo-account.ts`) writes the CEFR level to `language_progress`, not the frozen `user_progress.cefr_level`.

**Podcast admin (Phase 4).** A second TanStack Start build from the same
repo. `vite.admin.config.ts` sets **`srcDirectory: "admin"`** — that is
the key that moves the app, and `router.routesDirectory` alone does
nothing, because it resolves _relative to_ `srcDirectory` (passing both
creates an empty `admin/admin/routes/`, and passing only the latter kills
the build inside the manifest plugin with `Cannot convert undefined or
null to object`). No admin route can reach the learner bundle, and
`src/lib/admin-route-isolation.test.ts` checks both directions: losing
that override silently turns the admin app into a copy of the learner
app, which is invisible in review.

Two consequences worth knowing before touching it. `admin/routeTree.gen.ts`
is **committed**, like `src/routeTree.gen.ts`, because the generator only
runs under `vite dev` — ignoring it builds on the machine that made it
and fails in CI. And `src/styles.css` carries **`@source "../admin"`**:
it declares `source(none)`, so without that line Tailwind never scans the
admin files and every utility they use is missing from the generated CSS,
producing an unstyled app with no error anywhere. The admin shell sets
`data-palette="royal"` explicitly (it has no theme picker).

Authorization is `admin_users` (`added_by` references `auth.users` with `ON DELETE SET NULL`, so deleting the admin who added another admin no longer blocks the account deletion): **RLS enabled with zero policies**, plus
`REVOKE ALL FROM anon, authenticated`, so only `service_role` (which
bypasses RLS) can read it. An allowlist the guarded application can read
is one an attacker can enumerate, and one it can write is not an
allowlist; the revoked grant means a future migration that adds a
permissive policy for some other reason still does not open the table.
The first row is inserted by hand in the SQL editor — there is
deliberately no bootstrap endpoint, because every self-bootstrapping
admin mechanism is an authentication bypass waiting for a
misconfiguration. It is excluded from the GDPR export for documented
reasons (see `account.functions.test.ts`'s `NOT_PERSONAL_DATA`); deletion
rides on `ON DELETE CASCADE` from `auth.users`.

`requireAdmin` chains `requireSupabaseAuth` and then checks the allowlist
with the service-role client. It throws `UNAUTHORIZED_MESSAGE`, which is
copied **verbatim** from one of `requireSupabaseAuth`'s own failures and
pinned to it by a test — every message there is suffixed, so the bare
`"Unauthorized"` it threw at first was a string no bad token could
produce, which is exactly the oracle it was meant to avoid. Endpoint
existence still leaks through the HTTP status a framework gives a thrown
error, so the property this actually buys is the narrower and achievable
one: **a non-admin cannot be distinguished from a bad token.** Every admin server function lives in `src/lib/admin.functions.ts`
so one test can enumerate them and fail if any lacks the middleware —
that test reads the **source**, because TanStack does not expose the
middleware chain at runtime.

**There is no separate identity provider and cannot be one:** the admin
writes to the same database the learner app reads. What is separate is
the deployment, the origin — and therefore the browser storage holding
the Supabase session, since this repo authenticates with a Bearer token
rather than a cookie — and the authorization check.

**No admin write reports a success it did not have.** A PostgREST
`update`/`delete` against an id that no longer exists succeeds with no
error and zero rows touched, and every admin mutation returned
`{ ok: true }` for it -- so deleting a folder someone had already removed
was reported as done. `affectedOrThrow` asks for an exact count and
refuses zero, and treats a NULL count as nothing-matched rather than
success, so a caller that ever stops asking for the count fails loudly
instead of sliding back. The database's own error still wins: reporting a
constraint violation as "nothing matched" sends someone hunting for a
missing row.

The folder move refusal **names the cycle** it found (`cycleFor` returns
the path `findCycle` always produced and the first version discarded),
and the folder list carries a **parent picker** -- without it
`adminMoveFolder` was gated, counted and tested but unreachable, so the
cycle guard protected nothing a person could actually do. The picker
offers every folder including the illegal ones: the server owns that rule
and explains itself, and a pre-filtering picker would be a second copy of
the rule that could disagree with the first.

Audio upload goes **straight to Storage through a signed URL**, never
through a server function: a serverless body is capped near 4.5 MB and
base64 inflates by a third, so an ordinary 3 MB episode would fail at the
platform. The signed URL targets a **staging key** (`<audio_path>.incoming`),
never the live object, and the server promotes it onto `audio_path` only
after proving it is audio from its **signature rather than its
extension**; every failure removes the staging object and leaves the live
one untouched. The first version uploaded onto the live path and deleted
on failure, which destroyed a published episode's audio on one mis-picked
file — unrecoverably, with no bucket versioning and no backup, while the
row stayed `published` and pointed at nothing. Same rule as the iOS
cache: a file at the final path always means a finished, verified object.

The storage path is resolved **server-side from the episode id** and
never accepted from the client — an id and a path arriving as unrelated
fields let one episode's duration be written onto another's row, which
iOS's `durationDisagrees` then reads as a truncated download forever. The
metadata parse is wrapped, because it throws on input the sniffer accepts
(three `ID3` bytes and anything after them), and an escaping throw would
leave the object in the bucket. `Content-Type` is set from the sniffed
bytes, not from what the browser sent, since the stored type is what the
bucket serves with and sniffing alone does not control that. Transcripts go through the same
`normalizeTranscript` the CLI uses, which _throws_ on markup rather than
returning null; null means empty, and a handler that conflated them would
save an empty transcript and report success.

**Creating a brand-new episode (Phase 5, 2026-09-28).** Until this, the
admin UI could only rename/publish/delete an existing episode or replace
its audio -- the *first* upload for a folder required `scripts/
podcast-tool.ts add` from a terminal. `adminCreateEpisodeUploadUrl` +
`adminCreateEpisode` add a UI path that reuses `podcast-authoring.ts`'s
`validateEpisodeDraft`/`storagePathFor` (the same functions the CLI
uses, not a second copy) so the two ways of creating an episode cannot
disagree about validity or the storage key. The one real constraint
this ran into: `podcast_episodes.duration_seconds` is `NOT NULL CHECK
(> 0)`, so there is no "insert a draft row, fill in the file later"
order the replace-audio flow above gets to use -- the object must be
uploaded and verified **first**, and the row is only inserted once a
real duration is known, matching the CLI's own order. `slugPathFor`
(`podcast-tree.ts`) is the one new piece of pure logic this needed:
folder id → its root-to-leaf slug path, the reverse of the existing
`resolveFolderPath`. `verifyStagedAudio` (`admin.functions.ts`) is
`adminVerifyUploadedAudio`'s sniff-and-duration check pulled out into
its own function so both flows share one implementation instead of two
that could drift.

**Offline download (Phase 3).** Downloaded episodes live in
**Application Support**, not Caches: the system may purge Caches under
memory pressure, and a file someone deliberately asked for should not
evaporate. The directory is **excluded from iCloud backup** — it is
re-downloadable content, which Apple has rejected apps for including.

Every rule lives in `PodcastCache`/`PodcastCacheBudget` in the Kit and
nothing decides anything in `PodcastDownloadManager`, because
`ios-swift-tests` covers the Kit and **nothing in this repo covers the
app target**. A rule decided in the app target is a rule no test can
reach.

The write order is staging name → verify byte count against
`Content-Length` → atomic move → _then_ insert the row, so a file at the
final path always means a finished download and a row pointing at no
file cannot exist. `reconcile()` runs at launch in both directions,
because being killed mid-transfer is ordinary on iOS rather than
exceptional. The budget is re-checked against the **real** size after
the transfer, not only the pre-flight estimate.

**Nothing is ever deleted automatically.** Exceeding the budget names
what could be removed — never-played episodes first, least recently
played after — and waits for the learner. The first draft evicted
automatically while exempting explicit downloads, and since automatic
downloading is out of scope, every download is explicit: the policy
could never have run. The budget is a parameter at every level rather
than a constant read internally, so a test can pass 2 MB and actually
reach the refusal path; at the 500 MB default and a library this small
that guard would never execute.

Republish detection uses the Supabase `ETag`, which **is the MD5 of the
object's content** (probed 2026-09-25 against the live object: the header
matched the hash of the downloaded bytes and was stable through
Cloudflare). Content-derived means it changes when the content changes,
which is what makes this work with no server-side marker and therefore
no migration. When nothing is known — offline — a cached copy is never
discarded: a slightly old episode beats no episode.

Offline browsing is a **flat, title-ordered list** of the downloaded
set, not the folder tree. Folders are a browsing aid for a library you
can see all of; offline you can only see what you downloaded. "Offline
with nothing downloaded" is a distinct state from "no episodes", because
telling someone who downloaded three episodes that there are none would
be a lie about their own device.

**Podcast audio storage.** **Published** episodes live in a **public-read** Supabase
Storage bucket, `podcast-audio`, with no client write policy, so client
URLs never change. Audio that is **not published** (new uploads, staged
admin uploads, unpublished episodes) lives at the same path in the
**private** bucket `podcast-audio-drafts` (`20261128120000`, no storage
policy, service role only; owner decision "make it private please", item
29a). Publishing copies the file into the public bucket before the row
flips; unpublishing copies it back and then removes the public file
(`src/lib/podcast-audio-buckets.ts`, used by `scripts/podcast-tool.ts` and
the admin console). Existing unpublished audio is moved once by
`scripts/podcast-audio-privatise.ts`. The `stories/` narration in
`podcast-audio` stays public by design. Still true: **a public bucket
cannot enforce a Pro entitlement** — if podcasts are ever gated, the move to a private
bucket with signed URLs must happen first, and it is the expensive,
hard-to-reverse part of the design. Audio egress is also far heavier
than this app's existing text-and-thumbnail traffic and Supabase
bandwidth is metered: a 6-minute 64kbps mono episode is ~2.9 MB, so 100
episodes played once each by 100 learners is ~29 GB.

RPCs worth knowing (all `SECURITY DEFINER`, all in `supabase/migrations/`):
`get_leaderboard`, `get_friends_progress`, `accept_friend_invite`,
`consume_ai_quota`, `consume_ai_rate_limit`, `restore_hearts_if_due`,
`record_podcast_play_event` (validates the episode is published and bounds
`seconds_listened` by its real duration -- the podcast analytics table has
no direct client INSERT grant),
`buy_heart_with_xp`, `claim_review_clear_bonus` (the last three: atomic,
row-locked hearts-economy operations — see "Hearts economy" below),
`lose_heart`, `set_cefr_level`, `save_placement_result` (added
2026-09-20 — the iOS client's remaining direct-write replacements, see
"Known rough edges" below), and (V3 package 2, same day)
`buy_streak_freeze_with_xp`, `create_duel`, `respond_to_duel`,
`get_my_duels`, `claim_weekly_quest` — see CHANGELOG.md's V3 entry. V4
#7 (2026-09-22) added `weekly_xp` (extracted out of `get_leaderboard`,
the shared building block the rest of this batch depends on),
`join_team`/`join_public_team`/`auto_join_team`/`leave_team`/
`get_my_team`/`get_team_leaderboard`, `get_weekly_challenges`,
`join_open_duel_queue`/`leave_duel_queue`, and
`get_cohort_weekly_xp` (service_role-only, called by the
`get-season-status` Edge Function below, not client-callable).

`user_progress`, `language_progress`, `lesson_completions`,
`user_achievements`, `activity_days`, and `review_items` all carry `CHECK`
constraints on their numeric/enum columns (added 2026-09-18), **and, as of
2026-09-20 (`supabase/migrations/20260920050000_revoke_direct_gamification_writes.sql`),
no longer grant direct `INSERT`/`UPDATE` to `authenticated` at all** — the
real fix the 2026-09-18 migration's own comment deferred. Every write now
goes through either `supabaseAdmin` (web server functions -- the value was
already server-computed, so this is the same trust boundary the
complete-lesson/grade-review Edge Functions' own writes already use) or one
of three new `SECURITY DEFINER` RPCs (`lose_heart`, `set_cefr_level`,
`save_placement_result`) that the native iOS client (`ProgressSyncClient.swift`)
calls directly, replacing the three direct-write operations it used to
depend on. SELECT and the existing DELETE grants (GDPR export/delete,
`gradeReview`'s retire path) are unchanged. **A currently-shipped TestFlight
build predates this change** and will see permission-denied errors on
heart loss / CEFR level / placement save until a new build ships.

**Applying migrations:** `.github/workflows/ci.yml`'s `deploy-supabase` job
now runs `supabase db push` (and redeploys all eight Edge Functions)
automatically on every push to `main`, gated on `lint-and-typecheck`/`web-build`/`admin-build`/`e2e`/
`deno-tests` passing first; it also runs the "Seed curriculum data" step
(`bun scripts/seed-curriculum-db.ts`) on every main deploy, so nobody seeds by hand. The generated-types freshness check
(`types-fresh`) is deliberately NOT in that gate: it fails on any PR that adds
a table until this very job applies the migration (see "Known rough edges" below for the incident history that
motivated this, and the job's own comment for the required repo secrets).
Before this existed, every file under `supabase/migrations/` needed a
manual `supabase db push` or hand-applied SQL before the corresponding code
path worked in the real app -- a new RPC or table referenced by app code
but not yet pushed fails at request time (typically a 500), not at build
time. The manual path is still the fallback if the CI job's credentials
ever lapse.

`supabase/migrations/` doesn't fully reconstruct the live schema from
scratch: a 2026-09-20 repair found the remote migration-tracking table
carried 23 entries (`harden_function_search_paths`,
`tighten_rls_and_leaderboard`, `fix_fr_delete_own_predicate_regression`,
etc.) with no corresponding local file at all, applied at some point via
the Supabase MCP `apply_migration` tool directly against the live project
rather than through a committed `.sql` file. Live schema was verified
consistent with every local file's expected end state before repairing the
tracking table (`list_tables`/`pg_proc` against the full local migration
set), so this was safe to resolve as pure bookkeeping -- but it means a
handful of early hardening changes exist in prod with no SQL file to
reproduce them from a fresh project. Not solved here; if a from-scratch
rebuild is ever needed, `supabase db pull` against the live project first.

## Content model

`src/data/courses.ts`'s `getCourse(course)` is the single entry point for
lesson content — returns a `CourseBundle` (curriculum, question index,
placement pool) for `"en"`, `"fr"`, or `"es"`. Each course pairs
hand-written units (`curriculum.ts` / `curriculum-fr.ts` / `curriculum-es.ts`)
with a generator-produced bank (`lesson-bank.ts` / `lesson-bank-fr.ts` /
`lesson-bank-es.ts`, via `generatedUnits()`/`unitsFromBank()`). Actual
counts, re-derived 2026-11-22 from the live `lessons`/`questions` tables (re-run the count rather than trusting this
without checking — see README.md's Content table for the same numbers,
kept in sync): English 609 lessons, French 611, Spanish 610 (1,830 in all). The authored base is 3,726 / 3,055 /
3,050 questions (9,831); the lesson-mix pass (#692 tooling, #700 content, live 2026-11-22) appended 3,598 extras
(ids `lx1`/`sx1`/`tx1`: 918 English, 1,340 French, 1,340 Spanish, in 1,500 lessons), so the database holds 13,429
questions (4,644 / 4,395 / 4,390). French and Spanish
were 575 / 583 lessons until the generated practice packs shipped in #319. French's phase 2
(`docs/archive/2026-09/2026-09-24-french-phase-2-question-types-design.md`)
closed the type gap English opened on 2026-09-24 by porting
`listening`/`speak`/`translate` to the shared generator (`bank-engine.ts`,
PR 1) and then authoring French content per type, one PR each: `translate`
(PR 2), `listening` (PR 3), and `speak` (PR 4) are all done, adding 125
questions each (375 total) — French now has full question-type parity with
English. `speak` needed a new French speech-normalisation module
(`spoken-answer-fr.ts`) across three ports (TS/Deno/Swift) before any
content could be authored against it — see that module's header comment
for why it's a sibling of `spoken-answer.ts` rather than an extension of
it.

**Spanish's own phase 2** (`docs/archive/2026-09/2026-09-25-spanish-content-audit-design.md`
§6-7) followed the same four-PR sequence, all done: generator check (PR
1 — `bank-engine.ts` needed zero Spanish-specific changes, verified
against real Spanish content rather than inferred from French's passing
tests); `translate` content (PR 2 — 125 questions, Latin American
variety `tú`/`usted`/`ustedes`, no `vosotros`/`vos`, matching what the
existing 2,540 questions already used exclusively); `listening` content
(PR 3 — 125 questions, minimal pairs across seseo, b/v and yeísmo
mergers, measured at 96.0% confusability); and `speak` content (PR 4 —
125 questions plus its own `spoken-answer-es.ts` module across all three
ports, a categorical silent-h rule (h is silent except inside the "ch"
digraph) rather than French's elision rule, since Spanish has no
phonological equivalent to elision — round-tripped through the real
normaliser before authoring). Spanish now has full type parity with
English and French (583 lessons / 2,915 questions at the time). French/Spanish
still need a native-speaker review pass for grammar/naturalness
(`docs/BACKLOG.md`, gitignored), and each new pack adds to that same
unreviewed surface.

**There are six question types**, not three: `mc`, `fill`, `reorder`,
`listening`, `speak`, and `translate`. `listening` (added 2026-09-24) plays
`audioText` via TTS and asks the learner to choose what they heard; `speak`
(added 2026-09-24) shows a phrase, records the learner saying it, and grades
the speech-to-text transcript; `translate` (added 2026-09-24) describes an
idea and has the learner write it, accepting any of a curated list of
wordings. Four things about them are load bearing:

- Every type except `mc` carries its answer as **text**, not as an index
  (`listening` stores the correct choice's text; `speak` stores the phrase and
  has no choices at all).
  That matches `fill`/`reorder` and is why `srs.ts`'s
  `deriveAnswerCorrectness` — and both web players' non-`mc` comparison —
  grade it with no type-specific code. Adding a variant with a numeric
  answer would break that, since several call sites narrow `mc` away and
  then assume the remainder has a string answer.
- A new question type must be wired into **both** players on **both**
  platforms: `lesson.$id.tsx` AND `review.tsx` on web; on iOS the review
  queue hosts the same shared `QuestionCard` as the lesson player, and the
  compiler-enforced `Question` switches (11, plus 4 hand-checked spots) are
  listed in `docs/ios-notes.md` section 3. A type handled only in the lesson
  player renders as a blank card in spaced review on web, and is a compile
  error on iOS.
- Anything graded with a rule of its own needs that rule in
  `deriveAnswerCorrectness` (`src/lib/srs.ts`), not in the player. The
  review server re-derives correctness independently, so a rule that lives
  only client-side shows the learner "Still got it" and then lapses the item
  behind their back. `speak` is the case in point: its tolerant transcript
  match (`src/lib/spoken-answer.ts`) exists in **three** hand-kept copies —
  TypeScript, the `grade-review` Deno mirror, and `SpokenAnswer.swift` — with
  the same test vectors in all three suites, which is the only thing keeping
  them honest.

- **`translate` is graded in three places, and they must agree.** Its rule
  is hybrid: the curated `acceptableAnswers` decide it locally and for free,
  and only what they reject is put to an AI grader
  (`src/lib/translation-grader.server.ts`, mirrored for Deno). That AI half
  runs **server-side in all three paths that grade** —
  `/api/grade-translation` for the lesson player, `gradeReview` in
  `review.functions.ts` for web review, and the `grade-review` Edge Function
  for iOS review. Putting it in only one would recreate the lapse-behind-your-
  back bug: a wording accepted on screen and re-derived by string comparison
  in the scheduler. The review players therefore **display the verdict from
  the same call that scheduled the item** rather than grading it a second
  time — `gradeReview` returns `correct` on web, and `grade-review` does the
  same for iOS, which grades on Check rather than on Next so there is one call
  and one verdict. A first attempt had iOS _displaying_ a verdict from
  `/api/grade-translation` while `grade-review` independently decided the
  schedule: two AI calls, two answers, no guarantee they matched. A `null` from the grader (vendor
  down, no key, quota spent, unparseable reply) always means "no opinion" and
  leaves the local verdict standing — it never means "wrong".

**The placement exam assesses three of the six types**, not one: `mc`,
`listening` and `translate`. It used to be multiple-choice only, which meant a
learner was placed by a text-only exam and then met a course that is roughly
one-eighth listening, speaking and translation — assessed on nothing they would
actually do.

`speak` is excluded **deliberately**. Including it would gate onboarding on a
microphone-permission prompt before the learner has any reason to grant one,
and a denial makes the question unanswerable; the typing fallback that rescues
a speaking question inside a lesson would here be assessing writing while
claiming to assess speaking. That is a product decision, argued in
`docs/archive/2026-09/2026-09-24-placement-question-types.md`, not a
technical limitation — one type the exam still does not cover, but as a stated
gap rather than an accidental one.

Two properties hold the exam together and are easy to break:

- **Every question must resolve to an answer.** There is no skip. A translation
  with no network keeps its local verdict; listening questions are removed from
  the pool entirely on a browser with no TTS, _before_ the three-per-band draw
  (`playablePool`), rather than falling back to printing the sentence the way a
  lesson does — here the sentence is the answer. Filtering after the draw is the
  same bug in the other direction: it can leave a band holding one question,
  and a band needs two correct. An unanswerable lesson question costs a heart —
  an unanswerable placement question mis-places the learner, or leaves the exam
  unable to finish and them with no level at all.
- **Grading takes the submitted TEXT, for every type** (`isPlacementAnswerCorrect`
  in `src/data/placement-grading.ts`). The exam used to compare an option
  index, which only multiple choice can express.

`placement_questions` mirrors the pool into Postgres, but **nothing reads it at
runtime** — the app uses bundled content and `scripts/seed-curriculum-db.ts` is
its only writer.

`Question` decoding on iOS **fails loudly** on an unrecognised `type`. A
lenient version (decoding to a filtered `.unsupported` case) was tried and
reverted: content ships inside the same binary and CI fails the build if the
exported JSON drifts from source, so an app older than its own bundle cannot
happen — while skipping a question leaves the lesson with fewer questions than
the server's copy, and `deriveLessonCompletion` throws on that mismatch, so the
learner finishes and silently receives no XP, no streak and no unlock. When
over-the-air content exists this needs a real migration story, not leniency.

Listening and speaking questions contribute no vocabulary (`deriveVocab` skips
them, same as `reorder` — a whole-sentence answer makes a nonsense vocab card),
so those lessons go straight from overview to quiz with no vocabulary step.

Speech capture is one implementation, not one per feature:
`src/lib/use-speech-capture.ts` on web (used by the conversation route and
`SpeakAnswer.tsx`) and `SpeakQuestionCard.swift` on iOS. Both only report a
transcript that still says something once normalised — hesitation noise ("Um.")
is non-empty but normalises to nothing, and every failure path surfaces an error
and reports nothing, because a grading caller handed "nothing" would take a
heart for a microphone problem.

Whenever speech cannot be captured the control degrades to **typing the
phrase** — and that is driven by actual failure, not only by feature detection.
A denied microphone, a dead network, a failing `/api/stt` and silence all reach
it, as does the absence of `getUserMedia` (and, on iOS, being offline, since
transcription is a network call). Feature detection alone was not enough: a
learner who denied the microphone kept a mic button that could never produce an
answer, on a question with no skip, which makes the lesson unfinishable — no
XP, no streak, no unlock, and nothing on screen explaining why. iOS asks for
microphone permission **explicitly** for the same reason: a denial does not
throw, `AVAudioRecorder.record()` simply returns false and records silence.
Found missing on the other three recorder types (`ConversationView`,
`HectorView`, `CampaignView`) in a 2026-09-28 live bug hunt — this
explicit-request pattern is now applied consistently across all four, not
just this one.

Server-side score validation (`completeLessonRemote` in
`src/lib/sync.functions.ts`) looks lessons up through this same
`getCourse().findLesson()` path, so the curriculum data doubles as the
server's source of truth for "does this lesson exist and how many
questions does it have."

## Generative content pipeline (`src/data/generative/`: English pilot, French and Spanish)

Added 2026-09-22 (PR #76) — a `generate` subcommand on
`scripts/pack-tool.ts` that produces real course content from
hand-authored grammar templates and an LLM-proposed, compiler-validated
vocabulary dataset, feeding the _existing_, unmodified
`validate`/`preview`/`apply --confirm` pipeline (`src/lib/
pack-authoring.ts`) — a generated pack looks identical to a
hand-authored one once it lands in `lesson-bank.ts`.

- `src/data/generative/templates.ts` — hand-authored grammar skeletons
  (`TEMPLATES`, currently `svo-present`/`svo-past` only) and the fixed
  7-word `PRONOUNS` closed class. Templates are never LLM-proposed.
- `src/data/generative/vocab.ts` — `GENERATIVE_VOCAB`, grows only
  through the CLI (never hand-edited) after each candidate passes a
  real part-of-speech cross-check against `compromise`'s own tagging.
  "be" is permanently excluded (needs a full person-varying present
  paradigm this pipeline doesn't derive).
- `src/data/generative/compile.ts` — `baseForm`/`thirdPersonForm`/
  `pastForm` conjugate via a verified fixed-context derivation
  (`nlp("I " + verb)`/`nlp("he " + verb)`), never trusting `compromise`'s
  own subject-agreement detection directly — a hands-on spike found it
  mis-conjugates "you" as 3rd-person-singular and fails to conjugate a
  bare isolated word to past tense with no context. `compileLine`
  compiles one template + slot assignment into a literal
  `"sentence|answer"` line, capitalized, with `a`/`an` articles on
  countable noun slots.
- `src/data/generative/expand.ts` — combinatorial template × vocab
  expansion, deduped to one verb per (subject, object) pair (prevents
  the same prompt appearing twice with different "correct" answers),
  verb pool capped at 4 per pack (bounds — doesn't eliminate —
  cross-verb multiple-choice distractor pollution, since
  `bank-engine.ts`'s `pickDistractors` is shared/unmodified), then
  sampled via `sampleStratified` (groups by subject, round-robins
  across groups) so every pronoun's agreement class is proportionally
  represented — a naive sort-by-hash was found to cluster picks into
  one or two pronoun classes.
- `src/lib/generative-vocab.server.ts` — LLM vocab-candidate proposal
  (same OpenRouter integration as every other AI feature) +
  `verifyCandidatePos` (the real POS cross-check gate) +
  `proposeVocabForTopic` orchestration.
- `src/lib/generative-vocab-authoring.ts` — pure `mergeVocabEntries`
  (unions topics into an existing entry rather than duplicating it) and
  `replaceVocabArrayInSource` (splices `vocab.ts`'s array via
  bracket-depth counting, not a literal string search — the real
  committed file collapses an empty array onto one line, which a naive
  `"\n];"` search couldn't find).

**French and Spanish (2026-10-17).** A second, separate path in the same
folder, specified in
`docs/archive/2026-10/2026-10-17-generative-content-fr-es-design.md`. It has
no LLM step: words come only from the committed lexicons, which are built from
nouns and verbs already in the shipped course.

- `fr-data.ts` / `es-data.ts` — the authority: hand-written verb tables
  (present, preterite, passé composé participles, English glosses, a
  hand-written meaning allowlist per verb) and noun lexicons (gender,
  number, countability, classes, source pack). The conjugation libraries
  (`french-verbs`, `french-verbs-lefff`, `spanish-verbs`, devDependencies)
  are a second source that has to agree; they are imported only by
  `romance-libs.testutil.ts`.
- `fr-compile.ts` / `es-compile.ts` — pure compilers from (subject, verb,
  noun, article kind) to a `"prompt|answer"` cloze line: French partitive for
  mass nouns, elision, contractions; Spanish bare mass nouns, animals
  indefinite only. `je` never meets a vowel-initial verb, and the avoir
  passé composé never uses `je`, so the blank never needs `J'___`.
- `romance-packs.ts` — the named pack plans (one verb per pack), balanced
  deterministic selection, the existing-prompt filter, and a pack size chosen
  so every question has three distinct wrong options (`bank-engine`'s
  distractor walk steps by 7).
- `fr-check.ts` / `es-check.ts` — independent surface checkers run on the
  completed sentence for every choice. `romance-gates.test.ts`,
  `fr-data.test.ts`, `es-data.test.ts`, `romance-isolation.test.ts` are the
  gates; the in-repo cross-check compares the tables with the existing
  hand-written cloze lines, and `docs/superpowers/generative-wiktionary-check.json`
  is the committed summary of the local Wiktionary check
  (`scripts/check-wiktionary.ts`; the data itself is not committed).
- Shipped 2026-10-17: the 21 planned packs are applied (`frga2p1-6` A2, `frgb1p1-6` B1, `esga2p1-9` A2). Regenerating a pack from the plan must give the committed lines (the gate tests check it).
- `bun scripts/pack-tool.ts generate --course fr|es --pack <id>` writes a
  draft; `scripts/romance-sample.ts` prints an owner spot-check sample with
  English meanings (never stored in the banks). Licensing of the Lefff data:
  `THIRD_PARTY_NOTICES.md`; `scripts/check-no-lefff-in-bundle.ts` runs in CI.

**Known, documented limitations** (not silently solved): French/Spanish
out of scope for the pilot itself; cross-verb MC distractors reduced but not eliminated
(would need semantic verb/object modeling or a shared `bank-engine.ts`
change, both out of scope for the pilot); a new LLM-proposed verb
beyond the 7 spike-verified ones (have/go/do/walk/run/eat/play) is
never re-checked against a known-correct conjugation table before
compiling; the POS cross-check still false-rejects some genuinely
ambiguous common words (book/cook-class) — a context-based fix was
investigated and found to be a _worse_ regression (verified it
wrongly accepts "coffee" as a verb, "relax" as a noun), so the
fail-safe bare-word check stays. Full detail, every finding, and the
verified spike data: `docs/archive/2026-09/
2026-09-22-generative-sentence-content-design.md`.

## Edge Functions (Deno, `supabase/functions/`)

Trust-sensitive write/issue paths that aren't TanStack Start server
functions, because the native iOS client has no server layer of its own
to run them in. Also home to `get-season-status`, which needs genuinely
complex server-side logic (not just a trust boundary) — see below. Eight
are deployed by `ci.yml`'s `deploy-supabase` job (project `qhcjpfbxfcltjbiuknyt`); the two story functions
below were added after the first six:

- **`complete-lesson`** — 1:1 port of `completeLessonRemote`
  (`src/lib/sync.functions.ts`) to Deno, reading curriculum data from the
  `lessons`/`units`/`questions` tables above instead of the in-process
  `curriculum.ts` the web app uses. Also upserts `review_items` rows for
  any missed questions (folds in `recordMisses`' logic, since this
  function already has the validated lesson/question data recordMisses
  would otherwise need a second session-token round trip to re-verify).
  **Re-grades every submitted answer itself** (docs/BACKLOG.md §0.1-d #6):
  the client sends `answers: { questionId, answer }[]` — one raw
  submission per real question, covering every question, not a claimed
  pass/fail — and the server derives `correct`/which were missed by
  running each one through `deriveAnswerCorrectness` (the same function
  `grade-review` already used, now in `_shared/`), including the same
  local-first/AI-fallback path for `translate` questions the player uses
  live. Previously it only checked that a client-claimed
  `missedQuestionIds` list named real question ids for this lesson —
  membership-checked, but never actually re-derived from an answer, so a
  forged client could claim a perfect score regardless of what it
  submitted.
- **`start-lesson-session`** — issues the HMAC session token
  `complete-lesson` requires as proof a lesson was actually opened. On
  the web app this comes from `startLessonSession`, a TanStack Start
  server function reachable only via the web app's own RPC layer — this
  is that same issuance exposed over plain HTTP so iOS can call it too.
- **`grade-review`** — 1:1 port of `gradeReview`
  (`src/lib/review.functions.ts`): re-derives an SRS review answer's
  correctness server-side against the real question (never trusts a
  client-supplied `correct` boolean), rejects grading an item that isn't
  due yet, updates/retires the item. Branches on `review_items.source`:
  a `"weakness"` row derives correctness from its own embedded
  `choices`/`answer_index` instead of looking up a `questions` row.
- **`send-push`** — V4 real-push-notifications work: sends a real APNs
  push (`supabase/functions/_shared/apns.ts`) for nudge-a-friend and
  leaderboard-overtake, upgrading those from the weaker
  polling-on-foreground/in-app-toast approaches described elsewhere in
  this doc. No-ops gracefully when `APNS_KEY_P8`/`APNS_KEY_ID`/
  `APNS_TEAM_ID`/`APNS_BUNDLE_ID` aren't all set (see `ci.yml`'s "Sync
  APNs secrets" step) — same "do nothing until configured" precedent as
  `REVENUECAT_API_KEY`. Since 2026-09-30 `sendPushToUser` also fans out
  to Android: `device_tokens.platform` accepts `'android'`
  (`20260930170000_device_tokens_android.sql`) and rows with it go to
  Firebase Cloud Messaging through `_shared/fcm.ts` (RS256
  service-account JWT exchanged for an OAuth token, then the HTTP v1
  `messages:send` endpoint, both calls bounded by a 10 s deadline; only
  FCM's `UNREGISTERED` error code prunes the row, the way 400/410 prunes
  an APNs row, since a bare 404 can be a routing failure for a live token). FCM no-ops until
  `FCM_SERVICE_ACCOUNT_JSON` and `FCM_PROJECT_ID` are set as Edge
  Function secrets; `not_configured` now means neither sender is
  configured. `fcm.test.ts` runs in `ci.yml`'s `deno-tests` job.
- **`complete-podcast-quiz`** — #374: the podcast quiz's one write path. Takes `{ episodeId, answers, completedAt }` (never a score) and calls `submit_podcast_quiz` through the service role after the caller's JWT is checked; the grading, the XP and every anti-farming rule live in that SQL transaction. Its handler is unit-tested in `deno-tests` (10 cases) and `src/lib/edge-functions-deploy.test.ts` fails if a function directory is missing from the CI deploy list. See "Podcast quiz".
- **`complete-story-check`** and **`finish-branching-story`** — the native apps' write path for graded stories
  and interactive branching stories (the web goes through `src/lib/stories.functions.ts`). Each authenticates the
  learner, takes the user id from the token, checks the account is not banned and calls a service-role-only
  database function (`submit_story_check`, `finish_branching_story`; migrations `20261121100000_graded_stories.sql`
  and `20261122100000_branching_stories.sql`) that grades from the stored key and pays the one-time reading credit.
- **`get-season-status`** — V4 #7 (deeper gamification): resolves the
  caller's previous week's season-ladder cohort lazily (a side effect
  of this call, same no-cron pattern as `get_my_duels`), ensures a
  current-week cohort exists (room-or-create, same pattern as Teams'
  `auto_join_team`), and returns live division/rank/cohort-size. Unlike
  the three above, this isn't wrapping a trust boundary an existing web
  server function already has — the ranking/promotion math itself is
  genuinely complex enough to want real unit tests (`season-math.ts`/
  `season-math.test.ts`, pure functions, no Supabase client), which is
  why this system is an Edge Function instead of a PL/pgSQL RPC like
  every other V4 #7 write path.

**Not an Edge Function, deliberately**: `/api/analyze-weaknesses`
(weakness detection, see "AI integrations" below) is a plain TanStack
Start API route (`createFileRoute`, same shape as `api/chat.ts`), not a
fourth Edge Function — it needs both AI provider access and
`ai-quota.server.ts`'s quota enforcement, both of which only exist in
the TanStack Start runtime, and nothing on the web side calls it (only
iOS does), so there's no portability reason to duplicate it in Deno. It
writes `review_items` using the caller's own RLS-scoped client (anon
key + bearer token), **not** service-role — the trust boundary it
protects is "the LLM decides the question content, not the caller,"
which holds regardless of which key signs the request.

Because Edge Functions bundle each function directory independently,
each carries its own Deno copies of the pure math specific to it
(`complete-lesson/{progress-math,hearts,lesson-session}.ts`,
`start-lesson-session/lesson-session.ts`, `grade-review/srs.ts`) rather
than importing across the `supabase/functions/` boundary — **these must
be kept byte-for-byte in sync with their TypeScript source of truth by
hand**. `_shared/` is the one deliberate exception to "no cross-boundary
imports": genuinely shared code that isn't a source-of-truth port of
anything on the web side lives there and both call it (`_shared/apns.ts`
for push; `_shared/{answer-correctness,spoken-answer,spoken-answer-fr,
spoken-answer-es,translation-answer,translation-grader}.ts`, moved from
`grade-review/` so `complete-lesson` could reuse the exact same
per-question grading `grade-review` already had instead of a second
hand-kept copy — see §0.1-d #6 above). `srs.ts`/`hearts.ts`/the shared
answer-correctness cluster now have a parity/coverage guard (`deno-tests`
in `.github/workflows/ci.yml`, running `grade-review/srs.test.ts`,
`_shared/hearts.test.ts` and the `_shared/*.test.ts` files, which
mirror `src/lib/srs.test.ts`/`hearts.test.ts`'s exact vectors) so a
future drift fails CI instead of surfacing as a silent behavior mismatch
between web and iOS; `progress-math.ts` and `lesson-session.ts` don't
have this yet. Deployed via `supabase functions deploy <name>` (or the
Supabase MCP `deploy_edge_function` tool); `complete-lesson` and
`start-lesson-session` both need the `LESSON_SESSION_SECRET` Edge
Function secret to match the web app's own env value exactly, or tokens
issued by one side won't verify on the other (`grade-review` doesn't use
session tokens at all — the `due_on <= today` check is what prevents
grading a never-actually-reviewed item).
See `docs/archive/2026-09/2026-09-17-complete-lesson-edge-function-design.md`.

**Fixed (found 2026-09-27, closed by 2026-09-28):** `complete-lesson`'s
`courseSchema` used to be `z.enum(["en", "fr"])`, which rejected every
Spanish completion from iOS; it is now `["en", "fr", "es"]`, like every other
course-aware schema here.

**Hearts gate and version mismatch (2026-10-08).** `start-lesson-session`
refuses to open a lesson at 0 hearts with `409 { error: "out-of-hearts",
refillAt }` (a due refill is resolved first; review and practice never come
through this path; a failed hearts read fails open and is logged; switch:
`ENFORCE_HEARTS_GATE`, off only for the literal `false`). The web
`startLessonSession` returns the same shape as a value. `complete-lesson`
answers a lesson whose content no longer matches the server (different
question count or ids) with `409 { error: "lesson-version-mismatch" }` so a
client knows the rejection is permanent. A lesson that gained APPENDED extras (ids `lx1`/`sx1`/`tx1`,
the lesson-mix pass) is accepted in two shapes, judged against the server's own lesson by
`src/lib/lesson-version.ts` (`resolveLessonSubmission`, byte-identical copy in `complete-lesson/lesson-version.ts`):
every question (full) or every non-extra question (base, what an older build sends). An answer for an extra id the
server lesson lacks (a newer build before the re-seed) is dropped, never graded or counted; any other unknown id, a
duplicate, a missing real question or a partial set of the server's extras is still 409. Grading, XP, hearts and
streak run on the accepted set only. The stored best completion is a (correct, total) pair whose total only grows, so
a base replay of a lesson stored on the full version keeps `correct <= total` and cannot re-earn the perfect bonus.
Both functions share `_shared/hearts.ts`. With consent withheld, `complete-lesson` and
`grade-review` grade against the curated list only (no AI grader).

## Hearts economy

`src/lib/hearts.ts` (ported to Deno for the Edge Function, and to Swift as
`ios/LearnWithAlphonsoKit/.../HeartsEconomy.swift`) is the pure math for:
passive regen (while hearts are below 5, one heart comes back every 30 minutes
from the moment the learner first dropped below 5 or from the last refill;
`hearts_refill_at` is when the NEXT heart arrives and is null exactly at 5
hearts; time away adds every heart that came due, capped at 5, the leftover
carries over, and losing a heart while a refill is pending keeps the clock.
Resolved lazily on the next read/write, not via a cron job. SQL:
`hearts_refill_resolve`, used by `lose_heart`, `restore_hearts_if_due`,
`buy_heart_with_xp`, `claim_review_clear_bonus`, `settle_lesson_hearts`;
the same rule is in `hearts.ts`, the Deno copy, `HeartsEconomy.swift` and
`HeartsEconomy.kt`, with the same test vectors),
+1 heart for a perfect lesson, a full refill at every 7-day streak
milestone, +1 heart for spending XP (`buy_heart_with_xp` RPC), and +1/day
for clearing the SRS review queue (`claim_review_clear_bonus` RPC, guarded
by `user_progress.last_review_bonus_date`). The three RPCs exist
specifically to make "check current state, then write" atomic under
concurrent calls (`FOR UPDATE` row lock) — the equivalent logic in
`completeLessonRemote`/the Edge Function doesn't need its own RPC since a
single server-function invocation is already atomic from the client's
perspective.

The server also owns the entry rule since 2026-10-08: a lesson cannot start
at 0 hearts (see "Edge Functions"), the web lesson page and Learn's hearts
dialog offer "Use 50 XP for a heart" and "Practice or review instead", and
iOS starts the lesson session when a lesson opens and holds the token to the
finish, so a heart lost mid-lesson never costs the lesson. Android does the
same since #303 (2026-10-16): `LessonViewModel.openSession` runs once per
screen, a `409 out-of-hearts` becomes `ProgressSyncError.OutOfHearts` and the
out-of-hearts screen replaces the lesson (countdown, "Use 50 XP for a heart"
online only, "Review instead"); offline the cached hearts decide with
`HeartsEconomy.gate`, and losing the last heart offline starts the 30-minute
refill timer in the cache (`afterLosingHeart`). A held token older than the
server's 3-hour limit is replaced once at finish on a 403.

## Themes

Two user-selectable themes on every platform: **Royal** (navy and gold, the default; light and
night appearances) and **Meadow** (green; light only: it stays light, even in dark mode, on every
platform, so the app has exactly three looks: Royal light, Royal night and Meadow; every screen follows the theme, night included, since #900: see "UI/UX batch, night mode and the first-launch ask"). Studio Ink, Manuscript and Canopy were removed on
2026-11-16 (visual round 6 had already moved the screens onto the design-system tokens, so the
three older themes were only a second, unused layer). A theme swaps the `--c-*` token values:
`src/styles/ds-tokens.generated.css` reads `data-palette` on `<html>` (Royal is `:root`, Meadow is
`:root[data-palette="meadow"]`, night is `data-ds-mode="night"` and its selectors skip Meadow). Since #577 the web follows the device's dark mode in Royal: the boot script sets `data-ds-mode="night"` before first paint and a listener keeps it live, selectors use `:not([data-palette="meadow"])` so Meadow is always light, and `color-scheme: dark` is set for the browser's own controls. Learn, Profile and the Practice hub show night; the lesson stage, pre-call sheet and Learn hero art stay light. `src/lib/theme.ts` is a small
Zustand store: the account value (`profiles.theme`) wins over the value kept on the device
(`localStorage` "theme"), over the Royal default, and an inline `<script>` in `src/routes/__root.tsx`
(`THEME_BOOT_SCRIPT`) applies it before first paint. `normalizeTheme` is the one rule: `meadow`
stays Meadow and anything else (a removed theme, an unknown or missing value) is Royal, silently.
The same rule runs on iOS (`DSPaletteID.resolve(stored:)` in the Kit, used by `AlphonsoThemeID.resolve`)
and Android (`AlphonsoThemeId.resolve`), at launch and when the account value arrives.
`profiles.theme` holds `royal`, `meadow` or null (no choice yet): migration
`20261116110000_themes_royal_and_meadow.sql` rewrote the old values to `royal`, narrowed the CHECK
constraint to the two names, and added a trigger that stores a retired value from an older app build
as `royal`. `updateProfile` (`leaderboard.functions.ts`) maps any non-`meadow` string to `royal`
instead of rejecting it. Fonts: Royal uses Baloo 2 and Geist, Meadow uses Fraunces and Geist; the
other families (Instrument Serif and Sans, Newsreader, Source Sans 3) were removed from all three apps.
League tiers are shown to learners as Sprout, Sapling, Grove, Treetop and
Summit (`src/lib/league-tier-copy.ts`, Kit `LeagueTierCopy`); the database
keys (`bronze` to `diamond`) did not change, so the names are display-only.

## Native iOS app (`ios/`)

Two pieces: `LearnWithAlphonsoKit` (a plain Swift Package — content
models, `ContentStore` bundled-JSON loader, SRS/progress-math/hearts-economy
ports, and network clients: `SupabaseAuthClient`, `ProgressSyncClient`
(PostgREST + the `complete-lesson`/`start-lesson-session`/`grade-review`
Edge Functions), `AIConversationClient` (this repo's own
`/api/chat`/`/api/tts`/`/api/stt`), `TutorConversationClient` (Hector,
Pro-only — this repo's own `/api/hector-respond` since the 2026-09-27
decouple, see below)) and `LearnWithAlphonso` (the SwiftUI app target, scaffolded via
XcodeGen so the `.xcodeproj` is generated from `project.yml` rather than
hand-clicked/committed).

There is no local Xcode/macOS in this development environment. The Kit
was written and tested on Windows via
`ios/LearnWithAlphonsoKit/swift-test.ps1` (zero UIKit/SwiftUI
dependency, so this works); the app target's _only_ compile
verification is CI — `.github/workflows/ci.yml`'s `ios-app-build` job
runs a real `xcodebuild` on a macOS GitHub Actions runner on every PR,
and `.github/workflows/ios-release.yml` (manual trigger) produces a
real signed archive/`.ipa` and can optionally upload it to TestFlight,
using an App Store Connect API key (`-allowProvisioningUpdates`) rather
than any interactive Apple ID login. Empirically confirmed (two full
runs) that this signing flow does not permanently accumulate
certificates on the Apple account, despite each CI run starting from an
empty keychain — no certificate-persistence (`.p12`/fastlane-match)
infrastructure was needed.

**Access-token lifecycle (build 48, 2026-09-29).** `Session` holds the
Supabase session and is the only thing that refreshes it. About 47 call
sites build an API client from the plain `session.accessToken`, so that
token must stay valid on its own: `Session.refreshIfNeeded` runs on a
timer five minutes before expiry and on every return to the foreground
(`RootView`'s scenePhase handler -- the timer doesn't advance while
suspended). Only a refresh token the auth server actually rejects
(400/401/403) signs the learner out; being offline, rate-limited or
hitting a 5xx keeps the session and retries every 30s. The voice screens
and account export/delete additionally use `freshAccessToken()` plus a
one-retry-on-401 backstop. Before build 48, deletion, export, reporting
and sync all failed after about an hour in the app.

**iPhone only (build 49).** `TARGETED_DEVICE_FAMILY: "1"` must be set on
each *target* in `project.yml`, not just in the project-level
`settings.base`: XcodeGen's iOS-application preset sets `"1,2"` at target
level and silently wins. Every build through 48 shipped as iPhone+iPad
because of this, and App Store Connect demanded iPad screenshots.
`ios-release.yml` now fails any `.ipa` whose `UIDeviceFamily` isn't `[1]`.

**Two AI-conversation modes, one backend (as of the 2026-09-27 Hector
decouple).** `ConversationView.swift`/`AIConversationClient.swift`
(free) and `HectorView.swift`/`TutorConversationClient.swift` (Pro)
both call this repo's own already-deployed endpoints, same Supabase
account/session the rest of the app uses -- `TutorConversationClient`
posts to `AppConfig.hectorRespondEndpoint`
(`api/hector-respond`; both it and `api/chat` log a per-stage
`[ai-timing]` line and send a `Server-Timing` header via
`src/lib/stage-timer.server.ts`, as since #717 do `/api/stt`, `/api/tts` and
`/api/call-recap` -- search the Vercel runtime logs for
`[ai-timing]` to see where a slow reply spent its time), which runs the same LLM-reply + TTS-audio
pipeline `/api/chat`/`/api/tts` already run. **This used to be two
backends**: Hector ran on AlphonsoCompanion's separate "Cloud Voice"
system (`voice.obsidianmedia.online`), a different Supabase project
(`ywavjlmjbxuslbxactsx`) with its own email-OTP sign-in and device
enrollment (`HectorSession.swift`/`DeviceEnrollmentClient.swift`,
both now deleted). That project auto-paused once during this
project's lifetime, which was part of the motivation for decoupling
it -- Hector now stores no transcript and persists nothing beyond the
main account, so deleting the account removes all Hector data by
construction, with no separate revocation step needed. Speech-to-text
for both modes goes through the app's own `/api/stt`, unchanged by the
decouple.

**RevenueCat**: `EntitlementStore.swift` wraps the SDK
(`Purchases.configure` in `LearnWithAlphonsoApp.init`) — every
Pro-gated view reads only `EntitlementStore.isPro`/`.packages`, never
touches `Purchases` directly. **The real Offering/Package/Entitlement
are fully configured and confirmed live** (re-verified via the App
Store Connect and RevenueCat APIs directly, 2026-09-28) — the repo
source still carries a Test Store key (`ios-release.yml` substitutes
the real production key at archive time; see its own comment for why
the key cannot live as an `INFOPLIST_KEY_*` build setting). The actual
remaining blocker is that Apple requires a first auto-renewable
subscription to be submitted and reviewed alongside a real app version
before `Purchases.shared.offerings()` can succeed for anyone, including
sandbox testing -- not a dashboard configuration gap. (That is the
2026-09-28 state; the `check-app-store-status.yml` and
`check-revenuecat-offering.yml` workflows read the current one.) While no
offering loads, `PaywallView` shows a plain message with "Try again"
rather than a broken purchase button (see "Paywall and entitlements
(iOS)"); `docs/BACKLOG.md` tracks the App Store submission entries. The release workflow now also (2026-09-28 audit): rejects a
misconfigured `test_`-prefixed key before archiving *and* re-checks the
actually-exported `.ipa`'s `Info.plist` after, asserts `xcodebuild
-version` meets Apple's current Xcode 26+ floor (mandatory for
submissions since 2026-04-28) rather than trusting whatever
`macos-latest` happens to resolve to, and inspects the unzipped `.ipa`
itself for the embedded widget, the privacy manifest, and the signed
entitlements -- previously the workflow archived and exported but never
looked at what actually came out.

App Store Connect app record exists: "Learn With Alphonso", app id
`6813969159`, bundle `com.obsidianmedia.learnwithalphonso`, Team ID
`9Y6GYPM3K5`.

**Design system** (`ios/LearnWithAlphonso/Sources/DesignSystem/`,
2026-09-22, extended to a full theme system 2026-09-22, extended again
2026-09-23 with a fourth theme, Canopy; since 2026-11-16 only Royal and Meadow remain, see Themes above):
ported from the web app's themes rather
than inventing a separate native-only look, so web and iOS read as one
product. `AlphonsoTheme.swift` defines `AlphonsoThemeID` — **raw values
match the web's `THEME_NAMES`/`profiles.theme` CHECK constraint
(`royal`, `meadow`), and `AlphonsoThemeID.resolve` sends any other stored value to Royal)** —
`AlphonsoPalette` (colors converted from each theme's oklch
values to sRGB via a standard OKLab conversion — computed, not
eyeballed — plus each theme's font base names/optical-size range and a
`ColorScheme`), and `AlphonsoThemeManager` (an `@Observable` singleton,
`UserDefaults`-backed — the iOS equivalent of the web's `theme.ts`
Zustand store). `AlphonsoColor`'s members are computed properties
reading the active theme's palette rather than fixed constants, so
adding a theme required zero changes at any of the ~16 already-styled
screens' call sites.

Each theme's font pair is bundled as its upstream **variable** font
file(s) (`Sources/Fonts/*.ttf`, all from google/fonts, OFL-licensed:
Baloo 2/Geist for Royal, Fraunces/Geist for Meadow) and `AlphonsoFont.swift` resolves a
specific weight/optical-size instance at request time via CoreText's
`kCTFontVariationAttribute`, rather than depending on iOS's per-OS-
version support for resolving a variable font's named instances by
PostScript name. Fonts are registered via `Info.plist`'s `UIAppFonts`
array (the same "merged custom Info.plist" mechanism already used for
Google Sign-In's `CFBundleURLTypes`) — no `project.yml` change needed,
since XcodeGen already treats non-Swift files under a `sources:` path
as Copy Bundle Resources.

`RootView` applies `.preferredColorScheme(theme.colorScheme)` around
the whole app (including `AuthView`, shown before sign-in) so SwiftUI's
own dynamic/system colors — navigation-bar titles, `ContentUnavailableView`,
segmented-Picker tint — resolve against the _active theme's_
light-or-dark-ness rather than the device's own system Dark Mode
setting. This is a real-bug fix, not speculative hardening: a Meadow-
only build (no `preferredColorScheme` override) shipped to TestFlight
and was illegible on a device in system Dark Mode — native chrome
flipped to light-on-dark text while the app's then-fixed-light palette
stayed put. Studio Ink is a genuinely dark theme by design (not "Meadow
following system dark mode"), so this same mechanism is what makes it
render correctly too, not just Meadow/Manuscript.

`SettingsView.swift` (new — the app had no settings screen before this)
is the in-app theme picker, reachable from a gear button on the Learn
tab. Picking a theme applies instantly (via `AlphonsoThemeManager`) and
syncs to `profiles.theme` in the background
(`ProgressSyncClient+Profile.swift`, new Kit extension) — a plain
PostgREST GET/PATCH, since `profiles` (unlike the gamification tables)
never had its direct-write grant revoked; RLS's `profiles_update_own`
policy is the same one the web's `updateProfile` server function relies
on. `restRequest` widened from `private` to `internal` in
`ProgressSyncClient.swift` so this extension file can call it, same
precedent as `ProgressSyncClient+Season.swift`'s earlier widening.

`AlphonsoComponents.swift` has the reusable button styles (the primary
one replicates `styles.css`'s `.hard-shadow` pressed effect),
card/badge/progress-bar/empty-state views, `SpringEntrance` (promoted
out of `LessonPlayerView`'s original private copy), and
`alphonsoInputBackground()` (parchment fill + a visible hairline
border, applied to every text-input field app-wide — added after a
real device showed parchment-on-surface alone was too subtle to read as
an input field). Still deliberately deferred: no in-app light/dark
override independent of the chosen theme, and no grain-texture effect
(no trivial SwiftUI equivalent to the CSS `feTurbulence` noise).

**Liveliness pass + mascots** (2026-09-22, direct real-device feedback
after the theme system shipped): `CoursePicker` (`AlphonsoComponents.swift`)
replaced a duplicated `Picker` in both `LessonBrowserView` and
`ReviewQueueView` that used full course names ("English"/"Français"/
"Español") in `.segmented` style — with no room to spare in the toolbar,
this truncated to a single indistinguishable letter each on a real
device. Now flag + 2-letter code (2026-09-22 correction: flag+code alone
still wasn't enough -- `.segmented` itself is too narrow a control for a
`.topBarLeading` slot competing with a large `navigationTitle`, clipping
even the compact labels to unreadable slivers on a real device; switched
to `.pickerStyle(.menu)`, which only ever renders one selection plus a
chevron in the toolbar). `StatusHeaderView.swift` (new) shows
streak/hearts/XP/league tier at the top of the Learn tab — reads
`SyncQueueStore`'s already-cached last-known progress, no new network
call — with a continuously pulsing flame (`PulsingGlow` modifier,
`AlphonsoComponents.swift`) as the one element that's always quietly
animating rather than only reacting to a tap. `AlphonsoPrimaryButtonStyle`
moved from a flat fill to a subtle top-to-bottom gradient. Lesson and
leaderboard rows use `.springEntrance` with a small index-based delay so
they cascade in as they scroll into view (`List` is lazy — each row's
own `onAppear` fires independently, so this doesn't animate an entire
long list at once).

Two named personas (**Alphonso**, the app's own namesake/host;
**Hector**, the Pro AI tutor) had zero visual form anywhere in the app
or its docs before this — confirmed by search, not assumed
(`LESSON_ASSETS.md`'s own status banner says its image/character section
was never built). The user generated real character portraits for both
and provided them directly; both cropped to tight face/shoulders avatars
and compressed for bundle size (`Assets.xcassets`'
`Alphonso.imageset`/`Hector.imageset` — originals were 1.1MB/6.6MB,
now ~470KB/~750KB). **Alphonso does wrong-answer help**: a new
`AlphonsoTipCard` (his portrait + "Alphonso says" + the question's
explanation) slides in from the trailing edge on a wrong answer, via a
shared `ExplanationView` (`question`/`picked` in, a plain caption for a
correct answer vs `AlphonsoTipCard` for a wrong one out) so every
question-type call site across `LessonPlayerView`'s `QuestionCard`/
`GeneratedPracticeSection` and `ReviewQueueView` (it now hosts the shared `QuestionCard`; `ReviewQuestionCard` no longer exists)
shares one decision point. **Deliberately Alphonso, not Hector, for
this** — Hector is the paid-tier persona; giving him away for free in the
ordinary lesson/review flow would undercut the subscription. Hector
instead gets real presence in his own paid screen: his portrait on
Hector's sign-in step, a small avatar beside his chat bubbles during
conversation. Alphonso also now greets the user on the app's own
sign-in screen (`AuthView`), replacing the generic SF Symbol icon the
liveliness pass had used there. `QuestionCard`'s (formerly also `ReviewQuestionCard`'s)
`body` (a bare `switch` before this) is now wrapped in `Group { switch
... }` so `.animation(value: checked)` can drive the slide-in transition
— without an explicit animation tied to that state change, the card
would just pop in instead of animating.

**`AlphonsoTipCard` redesign** (2026-09-22, same day): the user sent a
mockup showing Alphonso larger and speaking through a real speech
bubble rather than the original small circular-avatar-in-a-card design,
and asked for exactly one version, not both. New `SpeechBubbleShape` (a
real `Shape` — rounded rect + a tail pointing at the portrait, not a
plain box); portrait grew from a 52pt circle to an 88×112pt rounded
rectangle. Deliberately kept in-flow (same `VStack` as the Check/
Continue button below it, never an absolute overlay) specifically
because the user's own mockup had Alphonso's cape covering the Check
button — this can't repeat that regardless of portrait size. The
card's public API (`explanation:` only) didn't change, so no call site
needed touching.

**Canopy theme (2026-09-23, iOS; ported to the web in #91; REMOVED 2026-11-16, only Royal and Meadow remain, see Themes)**: a fourth theme — emerald/coral,
mascot-forward — added as the new default for installs/accounts with no
saved theme preference, following direct feedback ("too much like a
book and wordish") that the original three themes' serif-display
pattern and a real usage gap (mascot art bundled but barely used, e.g.
`PaywallView` was an SF Symbol and plain text) read as generic and
lifeless. Meadow/Studio Ink/Manuscript are unchanged. New shared
components: `AlphonsoMascotBanner` (mascot portrait + message on a
`moss`→`mossDeep` gradient) and `AlphonsoRowCard` (replaces plain
`List` text rows). Two new per-theme tokens, `onPrimary`/`onAccent`,
fix a real contrast bug (Canopy's bright coral `ember` fails WCAG with
light text); a third, `onMossGradient`, fixes a second one found in
review (Studio Ink's `moss`/`mossDeep` are medium-bright, not dark, so
`onPrimary` — correct for its solid-fill button — drops to 2.16:1
against `mossDeep` in the new banner's two-stop gradient). Full design:
`docs/archive/2026-09/2026-09-23-ios-canopy-theme-redesign-design.md`.

See `docs/archive/2026-09/2026-09-17-native-ios-app-design.md` for the
original design (note: that doc's plan to reuse Cloud Voice for _all_ AI
conversation, and its V2 deferral of hearts/streak-freezes, were both
superseded in practice — see this file's git history / session
decisions rather than trusting that doc's roadmap section as current).

## Native Android app (`android/LearnWithAlphonso/`)

Kotlin + Jetpack Compose (Material 3), minSdk 26, targetSdk 36, compileSdk
37 (minor 2), against the same Supabase project, Edge Functions and `/api/*` routes
the iOS app uses. Started 2026-09-29 on the long-lived `android` branch and merged to `main`
on 2026-10-01 (#200); the app is not on Google Play yet (owner-gated: the Play app and
RevenueCat setup; the release is blocked only on the `REVENUECAT_ANDROID_PUBLIC_KEY` build secret). The 2026-10-08 iOS and web
safety work has since been ported: the account-level AI consent screen, the hearts gate at lesson open, the
public-name step (`ui/onboarding/NameOnboarding.kt`) and report-an-AI-reply (`AiResponseReport`, below). Design in `docs/archive/2026-09/2026-09-29-android-app-design.md`, plans
under `docs/superpowers/plans/2026-09-29-android-plan-*.md`.

- **Two Gradle modules.** `core` is pure JVM Kotlin: content models with
  loud-failing JSON decoding (an unknown question `type` throws), ports of
  the shared logic that carry the same test vectors as their TS files
  (`SrsEngine`, `HeartsEconomy`, `ProgressMath`, `SpokenAnswer{,Fr,Es}`,
  `TranslationAnswer`, `QuestionGrading`, `PlacementLogic`, `VocabDerivation`,
  `LessonReinforcement`, `ReviewBadge`), Ktor clients over an injected engine
  (`SupabaseHttp` with one-retry-on-401, `ProgressSyncClient`,
  `SupabaseAuthClient` over the GoTrue endpoints, `ApiHttp` for
  `/api/account-*` and `/api/grade-translation`), `SyncEngine` (completions
  drain independently, review grades strictly in order) and the
  `SessionManager` state machine. `app` renders and persists: two themes
  (Royal with a night variant, Meadow light only) and five OFL fonts, `EncryptedSharedPreferences`
  session store, Room offline queue (`RoomSyncQueueStore`), connectivity,
  `SyncCoordinator` (sync on launch, resume and reconnect, then read the
  server when nothing was pushed), navigation-compose with five tabs.
- **Content** is the iOS bundle byte for byte, written by
  `scripts/export-android-content.ts` into `app/src/main/assets/content/`;
  core tests read that directory as a resource root, so it exists once in
  git and `android-ci.yml` fails on drift.
- **Google sign-in** is Supabase's own PKCE flow in a Chrome Custom Tab with
  redirect `com.obsidianmedia.learnwithalphonso://login-callback` (must be
  allow-listed in the Supabase dashboard). Email code and password flows
  match the web.
- **Pipeline** is separate from `ci.yml` by owner decision:
  `.github/workflows/android-ci.yml` runs content drift, JVM tests and lint,
  a debug APK, and Room/launch instrumentation tests on an API 34 emulator.
  Nothing Android-related gates a web or iOS deploy.
- **Profile tab (Plan 2).** `ProfileHubScreen` opens League
  (`LeaderboardScreen` with `wasOvertaken` against a cached snapshot, the
  weekly recap over `activity_days` between two UTC Mondays, `TeamsScreen`,
  `SeasonScreen`), Friends (`FriendsScreen` over `get_or_create_my_friend_code`
  and `accept_friend_invite(_code)`, an App Link intent filter for
  `/invite/{code}`, nudges with a SharedPreferences 24h cooldown, the activity
  feed, `DuelsScreen`) and `AchievementsScreen` with the weakness trend. Every
  user row carries `SocialSafetyMenu` (block, report). Settings edits display
  name and avatar seed. The Learn tab shows weekly challenges with claims and
  a streak-freeze purchase.
- **Audio, AI and Pro (Plan 3).** `ConversationTurnEngine` (core) is the
  hold-to-talk state machine every recording screen shares: one press at a
  time, a 400 ms minimum press, a 4096-byte minimum capture, transcription
  through `/api/stt`, and `tearDown` on leave; `TurnRecorder` implements its
  `RecorderPort` over `MediaRecorder` (AAC in MP4). `AiConversationClient`
  and `TutorConversationClient` (core) cover chat, TTS, STT, weakness
  analysis, generated practice (with a real timeout) and Hector.
  `SpeakQuestionCard` grades the transcript with the same `SpokenAnswer`
  ports, offline falls back to typing. `PracticeScreen` lists scenarios and
  campaigns; `HectorViewModel` sends `TutorMemoryContext.buildPrimingMessage`
  once at the head of the history. AI consent is the account's
  (`profiles.ai_consent_at`), not a device flag: `AiConsentStore` (core, JVM
  tested) reads and writes it through `get_ai_consent` / `set_ai_consent`
  (`ProgressSyncClient.fetchAiConsent` / `setAiConsent`), keeps a per-account
  cache for when the server is unreachable (a failed read is UNAVAILABLE with
  a retry, never "AI is off"), drops a read that began before a local
  decision, and never lets one account's grant show for another. `ApiHttp`
  reports a 403 `ai-consent-required` through `onAiConsentRequired` so the
  store closes the gate at once and re-reads. `AiConsentPolicy`,
  `AiConsentGate.presentation` and `TranslationGradingPolicy` are the iOS
  rules ported: Hector, Practice scenarios and Campaigns sit behind the
  `AiConsentGate` composable, which never unmounts the screen once shown (a
  withdrawal covers the live conversation); lessons and review are never
  walled, a translate answer is graded locally without consent and offers
  "Turn on AI grading", a speak question types instead and says why, and
  placement asks the server grader only with consent (a deliberate
  difference from iOS, whose placement is graded on the device only: here a
  learner who allowed AI keeps the AI second opinion on a written placement
  answer, and neither is ever asked or walled). Settings has the
  "AI features" switch (on opens the same sheet, off withdraws at once). The
  old device-wide "Got it" flag is gone and is not carried to the account,
  because it was a forced acknowledgement, not an Allow naming the providers.
  `src/lib/ai-consent-copy-parity.test.ts` also checks `AiConsent.kt` against
  the web strings.
  Pro is `EntitlementStore` over a `BillingPort`; `RevenueCatBilling` is
  created only when `REVENUECAT_ANDROID_PUBLIC_KEY` was set at build time,
  and a null port makes the paywall say subscriptions are unavailable.
- **Report an AI reply.** `AiResponseReport` (core) is the iOS Kit's
  `AIResponseReport` and the web's `ai-report-budget.ts`: the message is
  stripped of U+0000 and lone surrogates and cut to 2500 code points and to the
  database's 8192-byte budget on the JSON text of the context (escapes cost
  2 or 6 bytes, an emoji 4), always on a code point boundary;
  `ai-consent-copy-parity.test.ts` pins the cap, the budget, and the reason
  codes and labels to the web. `ProgressSyncClient.reportAiResponse` is a plain
  insert into `content_reports` (kind `ai_response`, `platform` `android`, no
  reported user, RLS `content_reports_insert_own`). `ReportableAiMessage` wraps
  a bubble with a long-press menu and TalkBack long-click and custom actions
  (no click handler, so a plain tap is inert); `AiReportSender` (core, owned by
  `AppContainer`) sends one report at a time on the app scope, ignoring a second
  while one is in flight, and `AiReportStatusHost` shows its progress and result
  once per screen; only assistant
  turns that are not an opener are reportable. Openers are tracked by position
  (`ConversationUiState.openerIndices`, updated by a campaign's next scene and
  restart), so a model reply that repeats an opener's words is still reportable
  and a report records the scene the reply was made in
  (`AiReplyReporting`). A report carries the course of the conversation it came
  from (`AiReplyReports`, with `course` `fr` for a French scenario, campaign or
  Hector).
- **Conversation content per course.** `scripts/export-android-content.ts`
  now also writes `scenarios-fr.json`, `scenarios-es.json`, `campaigns-fr.json`
  and `campaigns-es.json` (the same builders as the iOS export; the English
  files keep their names and bytes, since earlier builds send those exact
  prompts and `/api/chat` only accepts prompts it knows). `ContentStore`
  exposes `scenarios(course)` / `campaigns(course)`. The active course is
  `ActiveCourseStore` (core, over the `activeCourse.<userId>` preference, as on
  iOS): Learn sets it from its course picker and opens on the account's own
  choice, Practice and Hector follow it, and an account change loads that
  account's course (English when it has none). A conversation fixes its course
  when it opens (its view model is keyed by it) and sends it with chat, speech
  synthesis, speech to text, weakness analysis and the Hector tutor call, so the
  voice, transcription language and replies match; the level read is that
  course's, and the tutor call carries `cefr_level`. Hector's priming turn no longer says "English" (as on iOS). The course is loaded while composing `RootScreen`, before any screen reads it (a restored session is signed in without suspending, so an effect would run after Learn had already written its default back); Learn writes the course only when the learner picks one. The weakness trend Hector reads covers every course, as on iOS.
- **One-time public-name step.** After the first sign-in `SignedInApp`
  reads `get_my_name_status` (`fetchNameStatus`) in its own coroutine, started
  before sync, billing sign-in, reminders and push registration; while
  `name_confirmed_at` is NULL a full-screen `NameOnboardingScreen` covers the
  app, then English placement follows. The order is `OnboardingSequence`, and
  `OnboardingFlow` (held by `AppContainer`, so for the life of the process)
  keeps its inputs and the steps already done: the launch work runs once per
  account (a rotation neither redoes it nor loses the prompt; a run cancelled
  half way is run again), each prompt has its own id which keys its view
  model, and an account change or sign-out drops the previous account's
  prompt and prefilled name. All rules and copy are core's
  `DisplayNameOnboarding` (length 2 to 40 in code points, the prefill order
  given name then first word of full or short name, the generated
  `Learner-XXXX` handle shown as a hint and never as text), decoded from the
  same `name-onboarding.fixtures.json` as the web and iOS (the Android copy is
  byte-checked by `name-onboarding-native-fixtures.test.ts`). The live check
  is a debounced `display_name_problem` call whose answer is dropped when the
  text changed meanwhile; an unreachable filter still allows Save because
  `confirm_display_name` checks again; a refused save (`blocked-content`,
  `invalid-name`) becomes the field's problem. Skip calls
  `skip_display_name_prompt` and always closes the prompt, even offline
  (nothing is stamped, so it returns next launch). Names come from
  `GET auth/v1/user` user_metadata (`SupabaseAuthClient.fetchUserNames`);
  Android has no Apple given-name source. `NameReasonCopy` words the refusal
  codes for this prompt and for Settings' name save.
- **Offline queue reliability (iOS #261, #284, #291, #293).** `core.sync` has
  `LessonCompletionError` (offline, timeout, server 5xx and 429, a rejected 4xx
  with its stable code, unauthorized, invalid payload; `shouldQueue`,
  `finishDisposition`, the learner copy, a support line and a reason code),
  `LessonCompletionService` (one attempt shared by the live finish and the
  queue; a held session token is used as is and replaced once on a 403) and the
  rewritten `SyncEngine`. Per item, transient failures reschedule with
  `SyncRetryPolicy` (30 s doubling, capped at 6 h) and are never dead-lettered;
  no connection waits the base delay and keeps the failure count (a lesson
  finished on a train must not wait hours); out of hearts waits for a refill
  and keeps the count; a 401 leaves the row alone; only a permanent rejection
  becomes a `DeadLetter`. Grades still stop at a transient failure to keep
  SM-2 order and carry `queueIdentity` as the server's `attemptId`; a rejected
  grade is dead-lettered and the next continues. Rows with another owner are
  never sent and stay queued for that account: sign-out keeps an account's
  rows (`SyncQueueStore.endSession`; only account deletion's `clearAccount`
  removes them), `ForeignOwnerClock` records when it left, and a pass of
  another account deletes them 30 days after that (`AccountQueueRetention`,
  as on iOS #627). Settings' Sign out first tries to sync and asks when work
  is still waiting (`SignOutGuard`). Rows with no owner (queued before owners were recorded) are
  adopted once, by the account restored at the first launch after the upgrade
  (`AppContainer` restores the session and calls `resolveOrphanedRows` with the
  restored user, or null, before any pass: the coordinator's `startup` gate holds
  every pass until then), and dropped otherwise, so they can never move to a
  different account. A pass never sends one account's rows under another
  account's token, by two layers. The engine asks `isCurrentAccount` before
  every request and stops the pass the moment the account changes. And each
  pass gets a client of its own (`SyncCoordinator`'s `client(userId)`) whose
  token reads and refreshes are `SessionManager.freshAccessTokenFor(userId)`:
  the account is checked INSIDE the session's refresh lock, and a different (or
  no) account throws `AccountChangedException`, so a request is not sent. That
  covers the requests the engine cannot interleave with: the re-mint after a
  403 (`start-lesson-session`, then `complete-lesson` again) and the HTTP
  seam's retry after a 401, which refreshes whichever session is current and
  would otherwise resend the first account's body. `PassClients` builds that
  client (so the wiring is testable: it must use `freshAccessTokenFor`, never the
  plain `freshAccessToken`), and the pass closes it when it ends, however it
  ends: only its HTTP client is closed, never the shared engine, or every pass
  would leave a client attached to the engine for ever. A refresh that
  finishes after its account left is discarded (`SessionManager`): it is not
  stored over the session now signed in, and a rejected refresh token ends only
  the session it belonged to. A row with no owner after startup is removed,
  never sent.
  The read-modify-write of the sync-state row (progress, last-synced time, the
  orphan flag) runs in a transaction.
  Launch: `SessionStartup` restores the session and settles the store before
  any pass (the `startup` gate). With nobody restored (a rejected refresh token,
  or the process died after a sign-out before it could clear) it clears the
  store, so the next account never sees the previous account's cached progress,
  due cards or queue.
  Sign-out: `SignOutCleanup` runs in the app scope, so it happens with no screen
  composed and cannot be cancelled by one. It reacts to any change away from a
  signed-in account (a switch included), calls `SyncCoordinator.clearAccount`
  under the pass lock, and that removes only the ended account's rows, its dead
  letters and the single-account caches; another account's queued rows stay for
  that account's own sync. The home-screen widget is told to forget its
  snapshot too, so it never shows the previous account's streak. A failing
  clear is logged and the next change is still seen.
  Room is at version 3 (`MIGRATION_2_3`: owner, session token, attempt count and
  next attempt on both queues, an `orphansResolved` flag, and a `dead_letters`
  table that records its owner; the newest 50 are kept). `SyncCoordinator`
  applies a whole pass in one transaction (`applySyncResult`), writes nothing
  back if the signed-in account changed while the pass ran, exposes `syncing`,
  and after each pass sleeps until the next due item (`SyncWakeup`, with a 30 s
  floor that stops a loop; skipped offline or after an account change). The
  pass the timer starts runs in its own job, because it ends by re-arming the
  timer and would otherwise cancel itself. Two triggers need no screen: the
  connection coming back (false to true) starts a pass, and any change to the
  queue re-arms the wake-up, so work queued after the last pass is not left for
  the next foreground.
  Known limits, accepted: the server prunes `review_grade_attempts` receipts
  after 30 days, while a queued grade retries forever, so a grade whose first
  response was lost and which then waits more than 30 days is graded again
  (the same on iOS). Connectivity flapping starts an extra pass for each
  false-to-true change (bounded: passes are serialised and each is cheap). A
  persistent 401 with a session still present is retried every 30 s, as on iOS.
  Dismissals of lost-lesson notices are only pruned against a non-empty list, so
  a stale one can stay in preferences (harmless). The lesson finish says it is saved only for causes
  waiting can fix and otherwise shows `LessonPhase.SaveFailed` with the reason
  and a support line. A 401 that survives the HTTP seam's one refresh is
  connection trouble (queued) while the session is still there, and "signed
  out" only when it is gone. The review screen creates its submission before the first
  network attempt and reuses it for Check, Next and the queue, and drops an item
  from the due cache once the server says it is no longer due. The Learn tab
  shows `PendingSyncNotice` with "Sync now" (counts are for the signed-in
  account) and the dead-letter notice for lesson completions only ("N lessons
  couldn't be saved. Contact support." with the queue identities and reason
  codes in a mailto; a lost review grade only reschedules a card and is not
  shown; dismissals are kept in preferences and pruned only against a
  non-empty list).
- **Podcast resume reliability and the AI-narrated label.** Ports of
  PodcastSaveGate.swift and PodcastSavedPositions.swift (`core.podcast`):
  `PodcastClient.savePlaybackPosition` returns the `updated_at` the SERVER
  stored (the device clock never matched what the database kept, so every
  second save looked stale), and with no row known it is an upsert on
  `(user_id, episode_id)` (`Prefer: resolution=merge-duplicates`), so it also
  works when the row exists but this device forgot it. `PodcastPlayer` chains
  its saves one after another, each reading `PodcastSaveGate` after the
  previous finished; a stale write or a 401 pauses saving until the learner
  acts (play or resume, a fresh observation); an account change bumps the
  gate's epoch so a save chained from the previous account is refused;
  `PodcastSavedPositions` applies what this device last stored to a stale list
  row (stamps compared by identity, never by order; a stamp this device never
  saw came from another device and wins) and guards a save made after the
  player left an episode on the stamp stored for that episode. `RootScreen`
  stops the player on sign-out. `PodcastLabel` is the iOS helper: an episode
  is AI-narrated when `podcast_episodes.source = 'tts'` (selected by the
  episode and search queries), and the row subtitle is
  "5:05 · Resume · AI-narrated" with the middle dot.
- **Save any word (iOS TappableText/SaveWordSheet, web word-segmenter.ts).** `core.logic.WordSegmenter` is a port of
  `src/lib/word-segmenter.ts` (UTF-16 offsets into NFC text, the server's token rule, sentence boundaries that skip
  abbreviations and decimals, a 300-unit window anchored on the TAPPED occurrence that never cuts a surrogate pair), with
  the web's test cases. `SavedWordRules.validated` mirrors the server's `validateSavedWordInput`, so a request the server
  would refuse is never sent and a word the segmenter links is one the server accepts. `AiConversationClient.defineWord`
  posts to `/api/define-word` (the shared `ApiHttp`, so the 401 refresh and the 403 `ai-consent-required` hook apply) and
  maps 400/401/403/409/429/other to `SavedWordError` with the iOS copy; a 200 of the wrong shape is "unavailable", never a
  save. `SaveWordFlow` is the sheet's flow (iOS `SaveWordSheet.save()`): one save in flight, the account's consent
  read again unless known granted, a setting that cannot be read never treated as off, a denial or a server consent refusal
  shows the usual consent choice and carries on if allowed, a transport failure is offline. The flow is a plain class on the
  sheet's own composition scope (not an Activity-scoped ViewModel: the transcript sheet lives outside the NavHost, where a
  ViewModel key is shared by every sheet and the second one showed the first one's word), and every tap gets a fresh UUID
  (`SaveWordTaps`). `define-word` is a model call and asks for a 60 s timeout (`ApiHttp.post(timeoutMillis)`), like iOS.
  `TappableText` builds one `Text` from an `AnnotatedString` whose savable words are `LinkAnnotation.Clickable`s. For
  TalkBack the text is ONE element that reads as written (the links are not separate swipe stops), with a custom action
  "Save a word" that lists the words (the counterpart of iOS's rotor) beside "Report this response", which
  `ReportableAiMessage` hands to its content so both sit in one actions list. `longPressAnywhere` watches for the long
  press on the Initial pointer pass, so it works over a word that is a link (a link consumes its press, which hid the usual
  `detectTapGestures(onLongPress)`), and swallows the rest of that press. `SaveWordHost` gives a screen the handler
  (`LocalSaveWordHandler`) and the sheet, and the shared explanation views read it. Lessons and review offer it in the English
  course only (`SavedWordPolicy`); Hector, Practice and Campaign do not need that gate (their text is wholly in the course's
  language). A transcript saves under its episode's ROOT FOLDER's course (`PodcastLibrary.courseOf`; a root with no course
  is English; unreadable folders mean no saving). `ReviewItem.isSelfContained`
  is true for `weakness` and `saved_word`, so the review screen builds a saved word's card from the row.
- **Podcast playback and downloads (iOS PodcastPlayerMachine, PodcastPlaybackFailure,
  PodcastDownloadValidation, PodcastLibrary).** `core.podcast.PodcastPlayerMachine`
  is a pure state machine (idle, loading, playing, buffering, paused, finished,
  failed) that takes events and returns effects; `PodcastPlayer` feeds it the
  Media3 port's signals (`onPlayingChanged`, `onError`, `onStalled`, `onEnded`)
  and performs the effects. Only the player's own confirmation moves loading
  to playing, so `PodcastPlayerState.isPlaying` and the mini bar's control
  (spinner, pause, play, retry) never show a play that did not start. Load and
  stall timeouts (20 s) carry a generation, so a timer from an earlier start
  does nothing. After a remote item fails, `PodcastProbe` sends a HEAD request
  and `PodcastPlaybackClassifier` maps its status (400, 403, 404, 410 are
  "isn't available", 5xx is a server problem, no answer is the network) and the
  player's error code to a `PodcastPlaybackFailure` with the iOS copy; a
  downloaded file that fails is "couldn't be played"; with no connection a
  remote episode fails before the player is touched. The Media3 controller
  does not carry the rejected request's status across the session boundary,
  hence the probe. `PodcastDownloadValidation` keeps a transfer only for HTTP
  200 with an `audio/` content type and a body that matches the declared
  length or clears 2,000 bytes a second of the episode's duration, and
  classifies thrown errors by cause chain. `PodcastLibrary` filters folders by
  the active course and by "has a published episode beneath it";
  `PodcastClient.fetchPublishedIndex` pages the published ids, and after a
  successful read that returned folders `ListenViewModel` removes downloads of
  unpublished episodes (not the one playing). The index is read until an
  empty page, so a server that caps pages below the requested size cannot
  truncate the set downloads are pruned against; an unreadable index (500,
  401) removes nothing. Media3 wiring: `onIsPlayingChanged(true)` is the only
  "playing" signal; a transient audio-focus loss suppresses playback with
  `playWhenReady` still true and is not reported (the player resumes by
  itself); a real pause arrives through `onPlayWhenReadyChanged(false, reason)`
  as a `PauseCause` (pause button, permanent focus loss, headphones pulled),
  none of which resumes by itself; buffering while `playWhenReady` is a stall.
  At the end of the media `playWhenReady` stays true, so the player is paused
  before it is rewound. A transient focus loss (a call) suppresses playback, and
  while it lasts the wait for sound does not run: the player resumes by itself,
  and the timer starts again, from the full time, when the suppression ends. The
  player playing again after a failure (a notification's Play) clears the failure
  rather than sounding under the banner. `close()` stops the controller and clears
  its item, as sign-out does. The published index is read page by page and refused
  after 200 pages. Parity with iOS: search results are limited to the
  visible folders, and the offline listing is every download whatever its
  course.
- **Podcasts, notifications, push, widget (Plan 4).** `core.podcast` holds
  the ports of `podcast-tree.ts`, `podcast-search.ts`,
  `podcast-transcript.ts`, `clampPosition`, `PodcastCache` and
  `PodcastCacheBudget` with the iOS Kit test vectors, plus
  `PodcastSessionTracker` (the save-every-10-seconds and listened-seconds
  rules iOS keeps untested in `PodcastAudioPlayer`). `PodcastClient`
  mirrors `PodcastClient.swift` over `SupabaseHttp`; one deliberate
  difference: a first save still POSTs `user_id` (since 2026-10-08
  `podcast_playback.user_id` defaults to `auth.uid()`, so iOS omits it; the
  Android client has not been changed and sending it is harmless). `app.podcast`: `PodcastDownloadManager` (OkHttp,
  `filesDir/podcast-audio`, `.partial` staging, atomic rename, reconcile
  on start, Room v2 `podcast_downloads` with a hand-written migration),
  `PodcastPlaybackService` (one ExoPlayer in a `MediaSessionService`,
  audio focus and becoming-noisy handled by the player) and
  `PodcastPlayer` over a `PlayerPort` (the JVM-tested controller: queue,
  next episode, optimistic-concurrency saves with `StaleWrite` re-read and
  401 disabling saves, play events through the RPC, and a pause when
  `RecordingState` turns on that is never auto-resumed). `ListenScreen`
  and `PodcastMiniBar` (docked above the tab bar on every screen) port
  `ListenView.swift` and `PodcastMiniBar.swift`. `core.logic.NotificationLogic`
  ports `NotificationLogic.swift` and `nextWeeklyRecapDate` as
  `ReminderPlans` (null means cancel); `app.notifications` schedules them
  as unique WorkManager jobs per kind and asks `POST_NOTIFICATIONS` at the
  first lesson completion only. `app.push.PushRegistrar` uploads the FCM
  token only after that grant and while signed in (`device_tokens` with
  `platform = 'android'`), skips a re-upload of the same token, and deletes
  the row on sign-out; `AlphonsoMessagingService` posts the server's nudge
  and overtake messages. `app.widget.StreakWidget` (Glance) reads the
  `StreakWidgetSnapshot` JSON that `RoomSyncQueueStore.updateLastKnownProgress`
  publishes, the same funnel `WidgetProgressPublisher.swift` uses.
- **AI errors** (#302, 2026-10-16). `AiConversationError.Server` and
  `TutorConversationError.Server` carry the response's `error` code and
  `resetsAt` apart from `serverMessage` (the human `detail` only), and every
  conversation screen shows `core.net.AiErrorCopy.userMessage(e)`: the same
  wording as the iOS Kit's `TutorError.userMessage` and the web's
  `quotaExceededMessage`, never a machine code. `chat` retries once on
  `502 {error:"empty-reply"}`, like `src/lib/chat-request.ts`.
- **Release (Plan 5).** `.github/workflows/android-release.yml` is the
  counterpart of `ios-release.yml`: refuses without the four keystore
  secrets and a production RevenueCat key, decodes the upload keystore
  to a temp file (deleted on every exit), builds `bundleRelease` with
  `versionCode = run number`, dumps the produced `.aab`'s manifest with
  bundletool and fails on the wrong package, versionCode, a debuggable
  build, a missing `mediaPlayback` foreground type or a missing
  signature, then optionally uploads to a Play track. The signing config
  in `app/build.gradle.kts` exists only when `ANDROID_UPLOAD_KEYSTORE_PATH`
  names a file. `ScreenshotTest` captures the Play shot list on the
  emulator as the demo account minted by `scripts/mint-demo-session.ts`
  and skips itself without a session. Listing copy, data-safety answers
  (the App Store's eight categories on Play's taxonomy plus the FCM
  token) and review notes live in `android/LearnWithAlphonso/play/`;
  `DEVICE-CHECKLIST.md` gates the first upload on what CI cannot prove.
  `assetlinks.json` for invite links waits on the Play app-signing key's SHA-256 (the upload key's is already published).

## AI integrations

- **Chat:** OpenRouter (`openrouter.ai`, OpenAI-compatible) since 2026-11-02.
  NVIDIA's hosted API was a trial whose terms forbid production use.
  - **Models:** an ordered list, `LLM_CHAT_MODELS` (comma-separated, no
    redeploy), sent as OpenRouter's `models` array, which falls back to the
    next model on any error. The default is `anthropic/claude-haiku-5.5` on
    the owner's own Anthropic key (BYOK, workspace set to "Never use shared
    capacity"). It is defined in `src/lib/llm-chat-model.server.ts` and
    mirrored in `supabase/functions/_shared/llm-chat.ts`.
  - **Request:** both chokepoints always send `reasoning: { effort: "none" }`
    and `provider: { data_collection: "deny" }`, set after the caller's own
    fields.
  - **Speed history:** under NVIDIA, before #269 turned reasoning off, Save
    word took 17.4 s and a Practice reply 18.1 s (78.7 s uncapped). After it:
    1.2 s and 0.8 s. Haiku via OpenRouter measured 0.6 s (benchmark,
    2026-11-02).
  - **Save word retries:** its lookup (`saved-word.server.ts`) gets two
    attempts of 9 s each (#272), retried only after a timeout, a network
    error or a 5xx.
  - **Failure mapping:** `normalizeLlmResponse` turns 401/402/403 into a
    logged 503 and an error inside a 200 into a 502.
  - **Guards:** `src/lib/llm-no-reasoning.test.ts`,
    `src/lib/llm-chat.server.test.ts` and a Deno test. A legal-pages test
    requires every default provider to be named in the privacy policy.
  - **Tools:** `scripts/benchmark-llm.ts` measures latency and reasoning
    tokens.
  - **Routes:** `src/routes/api/chat.ts`, `hector-respond.ts`.
- **TTS/STT:** Deepgram directly (Aura-2 / Nova-3) —
  `src/routes/api/tts.ts`, `src/routes/api/stt.ts`. `/api/tts` resolves the
  voice with `resolveTtsVoice` (`src/lib/voice-catalog.ts`): the learner's
  allow-listed choice, else the character's per-course default (see "Voice
  choice"; podcasts keep their own per-course voices: en `thalia`, fr `agathe`,
  es `selena`). Every
  Deepgram URL carries `mip_opt_out=true` (the model-improvement opt-out the
  privacy policy promises), built by one tested helper. STT takes the
  course for Deepgram's `language` parameter. The temporary recording-timing
  debug output was removed (#275); the route still accepts a `debugTiming`
  form field from older iOS builds and ignores it.
- **Course-aware tutor (2026-10-08).** The active course (shared with Learn,
  remembered per account) drives Hector, Practice, Campaigns and speaking
  questions. Scenarios and campaigns are course-keyed (`en`/`fr`/`es`: 12
  scenarios and 13 campaigns each: `city-day` plus the story campaigns `first-week-job`,
  `doctors-visit`, `train-trip` and `new-flat` (`src/data/campaigns-more.ts`), `market-day`,
  `dinner-guest`, `lost-bag` and `refund-return` (`src/data/campaigns-batch2.ts`) and `study-abroad`,
  `gym-join`, `project-week` and `family-weekend` (`src/data/campaigns-batch3.ts`). `/api/chat`'s
  whitelist is `ALL_SYSTEM_PROMPTS` (156 prompts) and it requires a known
  persona (400 `unknown-system-prompt`). English prompts are byte-identical
  to the pre-course ones (`legacy-system-prompts.test.ts`), so old builds keep
  working. French and Spanish prompts tell the model not to assume the
  learner's gender. Every AI quota 429 is `{ error: "quota-exceeded",
  resetsAt, message }`; an empty completion is `502 { error: "empty-reply" }`.
  Latency is logged per stage as `[ai-timing]` with a `Server-Timing` header (chat, hector-respond, and since #717 stt, tts and call-recap).
- **Weakness detection:** `src/routes/api/analyze-weaknesses.ts`
  (native-only caller) sends a Hector/free
  conversation transcript to the AI model (OpenRouter) with a prompt constrained to a
  fixed 15-category taxonomy (`past-tense`, `articles`, `prepositions`,
  `subject-verb-agreement`, `plurals`, `question-formation`,
  `modal-verbs`, `word-order`, `pronouns`, `comparatives`,
  `conditionals`, `phrasal-verbs`, `negation`, `vocabulary-choice`,
  `spelling`), defensively parses the response (no structured-output
  mode assumed — strip code fences, `JSON.parse`, zod-validate, empty
  array on any failure), dedupes against the caller's existing
  not-yet-retired weakness items by category, and inserts survivors
  into `review_items`. It has unit tests (see `AGENTS.md`'s Testing
  section) and drops client-supplied `system` messages.
- **Generated practice:** `/api/generate-practice` makes two 8 s attempts
  instead of one 20 s call, removes duplicate choices (remapping the answer
  index, dropping a question left with fewer than 3 distinct choices) and
  falls back to a deterministic set built from the lesson's own questions.
  The response carries `source: "ai" | "fallback"`.
- All AI endpoints (weakness-detection reuses the `"chat"` quota bucket)
  are gated by `consumeQuota` (`src/lib/ai-quota.server.ts`): per-minute
  rate limit checked first, then the daily quota RPC.

### AI consent, safety and the chat model

- **Consent is enforced on the account, on the server.** The order
  everywhere is auth (401), consent (403 `ai-consent-required`), quota (429),
  so a refused request never spends quota. A failed consent read is 503
  `consent-check-failed`, which clients must not show as a consent problem.
  Gated: `/api/chat`, `/api/stt`, `/api/tts`, `/api/hector-respond`,
  `/api/grade-translation`, `/api/define-word`, `/api/analyze-weaknesses`,
  `/api/explain`, `/api/call-recap`. Not gated: `/api/generate-practice` (it
  sends only the lesson's own wording; still authenticated and metered:
  `requireConsent: false`). `requireAiConsent` and `authorizeAiRequest` are the
  helpers; there is no off switch (the old `ENFORCE_AI_CONSENT=false` is
  ignored, pinned in `ai-consent.server.test.ts`).
- **Zero AI calls without consent in lessons and review.** The graders take
  `{ ai: { allowed, checkQuota? } }`; omitting it means no AI, so a new caller
  that forgets consent fails safe (web server functions and both edge
  functions). Placement is graded on the device and never calls an AI grader.
- **One chokepoint per runtime** (web `llmChatCompletion`, edge twin)
  appends the safety preamble (stay on language learning, suitable for
  teenagers), reasoning off and the no-training provider rule. A registry
  test fails if anything else contains the provider URL.
- **Output filter.** Model text shown to learners (chat, Hector, define-word,
  practice, translation reasons, weakness questions) goes through
  `filterModelOutput`, an async RPC-backed check (`ai_output_blocked`, built
  on the moderation filter; service-role only since `20261012300000`) and is
  replaced by a short course-language fallback; Hector never speaks a blocked
  reply. Long replies are split into pieces of at most 8000 characters and
  every piece is checked, never truncated; the check fails closed. A short
  excerpt (up to 120 characters) of a blocked reply is written to the request
  log.
- **Report this response.** Every assistant reply (web tutor messages; iOS
  Hector, Practice and Campaign bubbles, except the scripted scene opener) has
  a report action that writes `content_reports` with `kind = ai_response`, the
  text in `context.message` (capped at 2500 code points and by the JSON size,
  because the table caps `context` at 8192 bytes; web and iOS share one budget
  pinned by the copy parity test), the course, the scenario or campaign and the
  reply's own scene index.

### Help chat server (support chat, milestone 1)

Tables `support_conversations`, `support_messages`, `support_notes` (`20261117100000_support_chat.sql`): RLS on, no policy, no client privilege, service role reads only; every write is a `support_*` SECURITY DEFINER function. Three routes under `src/routes/api/support/` (`conversation`, `message`, `handoff`) are thin; the logic is `src/lib/support-chat.server.ts` (order: auth and ban check, body check, store the learner message, then only if the conversation is still with the AI: keyword hand-off, the `ai` and `support_ai` switches, consent, quota kind `support`, facts, model, output guard). The learner id is always the verified session's. The AI is `src/lib/support-ai.server.ts` (prompt, keyword table in en/fr/es, JSON reply parser, link and address guard) with the learner's own small facts snapshot from `src/lib/support-facts.server.ts` and the owner-reviewed help file `src/data/help-centre.ts`; it has no tools and no write path. AI answers need `app_switches.support_ai`, which is ON (owner decision 2026-11-19; read from production 2026-11-22). Plan: `docs/archive/2026-11/2026-11-14-support-help-chat.md`.

### Help chat on the web (support chat, milestone 2)

The learner screen is `src/routes/_authenticated/help.tsx` (inside `LessonFrame`, no tab bar) rendering `src/components/help/HelpChat.tsx`; the state and the 20-second poll are `useHelpChat.ts` (the poll runs while the status is not `ai`), the three calls with their error kinds are `src/lib/support-client.ts`, the status-to-words mapping is `src/lib/support-view.ts`, and every string is `src/lib/support-copy.ts` (the iOS and Android twins use the same wording). Entry points: a "Help" section on Profile (`HelpEntry.tsx`) and a "Get help" link on the paywall load error, the restore-check error and the profile load error. A failed send keeps the learner's text and retries with the SAME `clientId` (the server returns the stored message instead of posting twice); an offline browser disables Send and keeps the draft. The 429 body now carries `which` (`daily` or `conversation`) so the screen can tell the two limits apart.

An AI answer may carry a link chip to an app screen. The model's JSON has an optional `link` that must be one of `SUPPORT_LINK_IDS` (`src/lib/support-links.ts`: subscription, ai-features, settings, league); anything else is dropped and the answer shows as text. There is no column for it (no migration), so the server stores the allow-listed id as a trailing `[[link:<id>]]` marker in the `ai` message body and `presentSupportMessages` turns it into a `link` field and removes it from the text before the learner or the model sees it. The marker counts for `ai` messages only: a learner or staff body containing it is shown as typed. Each client maps the id to its own screen from a fixed table; the web maps to /hector, /profile and /league. The staff inbox (milestone 3) must call `stripSupportLink` on AI bodies.

`src/lib/support-body-guard.test.ts` fails if any code that reads `support_messages.body` (to display, export or hand to a model) skips the parser in `support-links.ts`, so the marker cannot leak as text; the milestone 3 staff inbox is covered by it. Only `ai` rows are parsed, and the export strips the marker.

## Moderation, names and reports

Added 2026-10-08 (#248, #250, #253, #255). The database and app halves are
separate PRs because the generated types had to be regenerated between them.

- **Names.** `display_name_problem` and `team_name_problem` share one rule set
  (`20261008130000`): Unicode normalisation, default-ignorable characters and
  combining marks removed for comparison, bidi overrides refused,
  punctuation-split words caught, compound and contextual matching with
  allowlists for real names (`nazi` and `paki` stay whole-word blocked). Every
  writer stores the cleaned name; team names are 2 to 40 characters. The iOS
  and web clients save through `confirm_display_name` and show the reason a
  name was refused from one shared copy table
  (`social-reason.fixtures.json`, mirrored to iOS and Android; a test requires
  copy for every reason code the database can return).
- **Name policy (2026-10-10, #275).** `name_policy_blocked(text)` adds a second
  layer on top of the shared rule set, called only from `display_name_problem`
  (and so from `team_name_problem`, `create_team`, `confirm_display_name`, the
  profile trigger and the admin rename). It refuses self-harm phrases ("kill
  yourself", KYS), drug words (English and Spanish spellings), sexual terms
  and impersonation of staff or the app (Admin, Support, Moderator, a bare
  "Apple"). Words match as whole tokens, so Essex, Sussex, Sexton and
  Methodist pass; `porn` is a whole word only (plus pornstar and pornking), so
  Thai names such as Pornthip and Siriporn pass; accented Spanish forms fold
  to their plain spelling (`cocaína`). "Alphonso" and "Hector" are real given
  names and stay allowed alone or with a surname; they are blocked only when
  joined to a role word ("Hector Support", "Alphonso Admin"). The error code
  is the existing `blocked-content`, so no client copy changed. The shared AI
  output matcher (`contains_blocked_term`) is untouched on purpose: a chatbot
  reply that says "support" or "sex education" must not be withheld. Existing
  names are never renamed by the migration; a name that now fails is refused
  the next time it is written. Guard: `src/lib/name-policy-migrations.test.ts`
  holds blocked and allowed lists, including real-name false positives.
  Look-alike folding is the shared `moderation_fold` (11 leetspeak, 10 Cyrillic
  and 8 Greek letters); look-alikes outside that table are not caught.
- **Public-name step.** A new account sees "What should other learners call
  you?" once (iOS full-screen cover, web dialog), prefilled from the Apple or
  Google first name and checked live. A generated handle is shown as a grey
  hint in an empty field, never as text to append to (#270). Skip keeps or
  creates a `Learner-XXXX` handle and never publishes a full Google name. A
  failed or empty status check skips the prompt for that launch. The iOS cover
  is driven by an `OnboardingPresentation` item that carries the prompt's data,
  so it can never render an empty screen (the 2026-10-09 blank-screen bug,
  #267); `OnboardingSequence.advance` skips a step with nothing to show and
  everything resets on an account change.
- **Team and quest integrity** (`20261008130500`, `130600`): an owner who
  leaves hands the team to the earliest member or the team closes; URL-safe
  join codes; no zero-XP weekly winner; the quest week is derived server-side
  and one claim is allowed per quest per week. Blocked users leave each
  other's team member lists (`130200`); the owner sees members they blocked,
  marked `blocked` (`131000`).
- **Reports.** `content_reports` has `kind` and `context`. An insert fires one
  owner notification through pg_net (throttled, gated by a Vault secret, and
  never failing the insert) that calls `POST /api/internal/report-notify`,
  which compares a shared secret in constant time, returns 503 until its
  environment variables exist, and emails the owner through Resend. The admin
  app's reports page can reset a reported display name, rename or disband a
  reported team, or dismiss a report, always keyed by report id with the target
  read server-side. The legal pages promise action within 24 hours; there is
  one in-app contact address.
- **Matching and buddies** (`20261008130700`, `130900`): rate limits, the 13+
  confirmation record, and `matching_enabled = false` pauses matched pairs
  (friend pairs keep presets). Three statuses (`too_many_tries`,
  `match_limit`, `matching_paused`) are in the shared fixtures and every copy
  map. A block made anywhere removes the person from an open iOS League list
  at once (`BlockedUserSignal`, #270).
- **Profile privacy.** `profiles` is own-row readable only (`130800`); the
  data export includes the new per-user tables.
- **Name policy follow-ups.** `moderation_fold` maps nine more look-alike
  letters (Cyrillic capitals identical to Latin ones, script a, dotless i,
  script g, komi de; `20261016100000`, #292), so "ADMIN" with a Cyrillic M is
  refused while real Cyrillic names stay allowed (49 pinned in tests). Digit
  swaps were already folded (p0rn, k1ll yourself, 4dmin); the slang spellings
  `noods` and `pron` were added as whole words in `20261018100000` (#304).
  Every follow-up is tested by running the real migration files in PGlite,
  before and after, with a false-positive list.

## Vocab images

Added 2026-10-08 (#249). Every vocab image is self-hosted in the public
`vocab-images` Supabase bucket (`<lang>/<slug>.jpg`, resized to 700 px,
metadata stripped, `?v=<hash>` cache key; migration `20261008140000`). Only
picturable terms get an image (a closed-default classifier,
`scripts/vocab-imageability.json`); abstract words, phrases and anything
sensitive get a text-only card. **1,421 images are live** (English 471, French
476, Spanish 474; counted in the `vocab_images` table and in `src/data/vocab-images.ts` on 2026-11-22), each visually reviewed (every image showing a person, plus a
10% sample, twice) and signed off by the owner (`signoff.json` digest). The
first pass (#249) was 415 images (English 212, Spanish 176, French 27); a
second pass of 315 more (#268, 2026-10-09) shipped in build 50, passes 3 and 4
(#352, #353) are in build 55 (886 images), and passes 5 to 7 (#360 English, #370 and #379
French and Spanish photos) followed; the iOS and Android apps bundle `vocab-images.json`, so a
new image reaches them with the next build. The renderers (web `VocabImage`, iOS
`VocabImageView`, Kit `VocabImagePolicy`) accept only bucket URLs, show a
placeholder while loading and collapse the whole slot on failure. The iOS
state is keyed by the loaded URL and exposes `vocab-image-loaded` /
`vocab-image-loading` accessibility identifiers so UI tests can wait for real
images. Guards: `src/data/vocab-images.guard.test.ts` (host and path, alt and
credit denylist, review stamp, provenance, imageability, flagged terms, no
provider URL in the source or native exports, sign-off digest) and the
`vocab-image-links.yml` workflow (PRs touching the data, weekly; nothing
`needs` it, so it never gates a deploy). Pipeline and commands:
`LESSON_ASSETS.md`.

## Word cards

A lesson's vocabulary is derived from its questions (`deriveVocab`, ported to
`VocabDerivation.swift` and `VocabDerivation.kt`); questions carry no gloss, so the
meaning and example are authored on the pack line. English A1 to C1 (2,629 cards when written, not re-counted 2026-11-22,
all with a meaning and an example, 509 with a photo) got them in #366 and #369: optional
3rd and 4th `|` fields on pair/cloze pack lines, `meaning`/`example` on hand-written
questions, bundled to iOS and Android by the existing exports. A pack whose answer is a
definition sets `termFromLeft`, and a question may carry an optional `term` that names the
card word (an empty `term` makes no card), with no id, option or answer moved.
`src/data/vocab-meanings.test.ts` gates every level (see AGENTS.md). French and Spanish
cards (2,565 and 2,575) have no authored meaning, only a filled-cloze example where there is
one (1,117 and 975), and every client hides an empty line. A word with no photo shows a coloured
band with the word on it (iOS, #350). The web and iOS lesson shows the cards one at a time.

## Podcast quiz

#374 (backend), #375 (web UI), #376 (iOS UI: Kit `PodcastQuiz.swift`, `PodcastQuizSheet`, offered by `PodcastMiniBar` when playback finishes and from a `PodcastQuizRowButton` under episode rows), #381 (Android UI: core `PodcastQuiz`/`PodcastQuizSession`, `PodcastClient`, `PodcastQuizUi`), 2026-11-04; the quiz runs on web, iOS and Android.
`src/data/podcast-quizzes.ts` holds 145 authored multiple-choice questions (21 episodes are published and have a quiz in production, 2026-11-22)
and is the source of truth: `scripts/gen-podcast-quiz-migration.ts` regenerates the seed
migrations (`20261104100300`, later `20261121110000_podcast_quiz_seed_r47.sql`) and a test fails on drift, another grounds every answer in the
episode transcript. Episodes are keyed by (course, folder slug, episode slug) because ids differ
per database. `submit_podcast_quiz` does everything in one transaction: grades from the stored
key (clients send answers, never a score), pays 10 XP per correct answer (at most 70 an
episode, no pass mark), pays only the improvement over the stored best
(`podcast_quiz_awards`), takes the shared lesson hourly slot only when XP is paid, and updates
the streak, activity day, 7-day heart refill and 10-day freeze as a lesson does (the client's
`completedAt` is clamped into [now - 3 h, now]). Access follows the episode (unpublished means no
quiz). The Edge Function `complete-podcast-quiz` is the HTTP entry point for native clients; the web
uses a server function (`src/lib/podcast-quiz.functions.ts`). The web player offers the quiz inside
the player bar when playback ends (the store's `finished` flag), and `PodcastQuiz` shows the server's
score, never its own marking. Since #487 (build 62) a missed question also becomes a spaced-review item, written in the same transaction; since #497 the streak and activity day it books are the learner's local day (see "Build 62").

## Graded stories

Short leveled read-along texts, the reading analog of the Listen library (migrations `20261121100000_graded_stories.sql` and `20261122100000_branching_stories.sql`; the FR/ES Mona editions were seeded by `20261127120000` and are published, #691). Original design: `docs/archive/2026-11/2026-11-17-graded-stories-design.md` and `2026-11-18-interactive-branching-stories-design.md`.

- **Model.** `stories` (course en/fr/es, `level_id`, unique `(course, slug)`, `segments` jsonb of 1 to 60 sentences, `needs_review`, `published`, and a CHECK that a story cannot be published while it still needs review); `story_quiz_questions` (1 to 10 per story, 2 to 4 `choices`, `answer_index`; ids on the wire are `q<position>`); `story_progress` (primary key `(user_id, story_id)`: `segment_index`, `best_correct`, `check_total`, `completed_at`, plus `endings_found` and `reading_credited` from the branching migration). All three have RLS on and clients get SELECT only: a story and its questions are visible only while `published` (the questions' policy checks the story), progress is own-row. `save_story_progress` (authenticated, user from `auth.uid()`, index clamped, never un-completes) is the only client write; grading is service-role-only. Production on 2026-11-22: 14 en, 12 es and 12 fr branching stories plus 3 linear per course, all published.
- **Reader.** Web: `StoryReader.tsx` (sentence-by-sentence narration through `/api/tts`, current sentence highlighted, every word tappable into the save-word dialog) with `StoryCheck.tsx`; `BranchingStoryReader.tsx` for branching ones; routes `src/routes/_authenticated/stories.index.tsx` and `stories.$storyId.tsx`; server functions in `src/lib/stories.functions.ts`. iOS: Kit `Stories.swift` and `Branching.swift`; Android: core `podcast/Stories.kt`, `podcast/Branching.kt`, `net/StoriesClient.kt` and `ui/listen/BranchingStoryUi.kt`.
- **Linear check and the credit rule (`submit_story_check`).** The client sends answers, never a score. The function requires exactly one well-formed answer per stored question (missing, duplicate, foreign or malformed gives `invalid`), grades from `answer_index`, and keeps the best score. The `reading` skill credit (`add_skill_results`, the profile skills chart) is given once, on a learner's first attempt (`check_total IS NULL`), under an advisory lock per user and story; later attempts only raise `best_correct`. It returns `{status, correct, total, bestCorrect, missedQuestionIds, credited}`.
- **Write path.** Web: `completeStoryCheck` and `finishBranchingStory` (`requireSupabaseAuth`, then `supabaseAdmin.rpc` with `context.userId`). Native: the Edge Functions `complete-story-check` and `finish-branching-story`, which take the user from the token, refuse a banned account (`suspendedResponseIfBanned`) and call the same functions.
## Branching stories

Branching stories are `stories` rows whose `nodes` jsonb is set (same tables, readers and write path as above).

- **Branching shape.** `stories.nodes` jsonb is `{ "start": "<nodeId>", "map": { "<nodeId>": node } }` (CHECK `stories_nodes_shape`; `branching = (nodes IS NOT NULL)` is enforced by `stories_branching_consistent`; a branching story's top-level `segments` is `[]`). A node has `segments` (strings), an optional `art` key and exactly one of `choice` (`{ prompt, options: [{ label, goto, clue }] }`), `next` (a node id) or `ending` (`{ id, title, wrap, quality }` with quality `good`, `ok` or `lesser`).
- **Farm-proof finish (`finish_branching_story`).** The client sends only `_path`: the option index chosen at each choice node. The function re-walks the stored graph from `start`, following `next` links and consuming one path entry per choice; the ending it lands on, from the stored graph, is authoritative and the client's claimed ending is ignored. A path that is too short, too long, has a negative or out-of-range index, a non-number, or a graph that cycles past 100 steps returns `invalid`; an unpublished or non-branching story is `not-found`. It records the ending in `endings_found` and credits `reading` (1 of 1) once, only on the first `good` ending, gated by the one-way `reading_credited` flag under an advisory lock, so replaying any path cannot farm it. It returns `{status, endingId, quality, endingsFound, endingsTotal, credited}`.
- **Art.** Scene art lives in the public bucket `story-art` at the key `<course>/<slug>/<nodeId>.jpg`; a node's `art` holds that key and every platform resolves it to the bucket's public URL (web `artUrlOf` in `stories.functions.ts`, iOS `Branching.artBucket`, Android `Branching.artUrl`). A node without a file shows a themed placeholder; the cover on a library card is the start node's art.

## Say it right

Web `src/components/practice/`.

- **Say it right** (`SayItRight.tsx`, derived state in `src/lib/say-it-right.ts`, scoring in `src/lib/pronunciation.ts`; Kit `Pronunciation.swift`, core `logic/Pronunciation.kt`). #661 (2026-11-19) made it a 1:1 lesson with Alphonso: eight learned words (`ROUNDS`; the pool is the vocabulary of lessons the learner completed, `learnedWordPool`, at least `MIN_POOL` = 4 words), the learner holds the mic (a press shorter than `LATCH_MS` = 300 ms latches recording on, a second tap stops it; the ring fills over `MAX_RECORD_MS` = 6 s), audio goes through `/api/stt`, and Alphonso reacts in a pose by phase and verdict, with a warm line per band and one retry after a miss. The score is unchanged: `judgeAttempt` first requires the transcript to match the word (`matchesTarget`, whole-word, per-course normaliser), then bands the Deepgram utterance confidence: **great** at or above `HIGH_CONFIDENCE` = 0.85 (`pronunciation.ts:13`), **almost** at or above `LOW_CONFIDENCE` = 0.6 (`:15`) and below 0.85, **again** below 0.6 or on no match; a match with no confidence value counts as great. The same two numbers are in `Pronunciation.swift:15,17` and `Pronunciation.kt:25,28`. Stars (`sessionStars`) are by the share of first-try greats: 3 at 75 percent or more, 2 at 50 percent or more, otherwise 1. No hearts and no new quota kind. #664 (2026-11-19) added "hear yourself next to Alphonso" and "say it slower": `use-say-it-right-audio.ts` keeps the learner's last clip and Alphonso's model clip in memory only (never uploaded, freed when the word changes), draws both waveforms (`waveform.ts`), plays one clip at a time, and replays the model at `SLOW_RATE` = 0.75 on the client with no second `/api/tts` call; iOS `PronunciationClips.swift` and Android `audio/PronunciationClips.kt` do the same.
## Say the picture

- **Say the picture** (`SayThePicture.tsx`, `src/lib/say-the-picture.ts`). The word pool is `imageWordPool(course)`: every word of the course that has a picture, learned or not, derived live on each call from the lessons' own vocabulary (`deriveVocab` attaches the image at that moment), de-duplicated by lower-cased term, never cached, so a word that gains a photo is in the next session with no curation step. A session is `ROUNDS` = 8 pictures drawn from it (`drawRounds`) and needs at least `MIN_POOL` = 4 or it says there are not enough words with pictures. `saidThePicture` is forgiving: the word counts as the whole utterance or as whole words inside it ("a dog", "el abogado").

## Anti-farming and quotas

#367, 2026-11-04, machine speed only (owner decision: no minimum lesson time, no daily XP
cap). `consume_lesson_completion_slot(user, at, limit = 60)` refuses a 61st completion in a rolling
hour (counted at the clamped completion instant, serialised per user with an advisory lock);
`release_lesson_completion_slot` returns the slot when the save then fails. Production's busiest
real hour was 7. The podcast quiz shares the ceiling. Daily AI allowances in `consume_ai_quota`
(and `DAILY_LIMITS` in `src/lib/ai-quota.server.ts`, compared by a test): chat 60, stt 120 (was a
temporary 300), tts 80, translate 60, define 40, hector 150, explain 40, support 30, recap 30; per-minute limits are unchanged.

## Sign-in and onboarding (iOS)

#252, #253, #255 (2026-10-08). The sign-in screen has Apple's own
`SignInWithAppleButton(.continue)`, a Google button using Google's unmodified
"G" (`scripts/extract-google-g.ts`), then email, and a Terms/Privacy footer.
The emailed-code step offers "Use a different email", "Resend code" with a
60 s countdown, digits only with one-time-code autofill, auto-submit on the
sixth digit, and tells an invalid code from an expired one. The Apple user id
and given name are kept; launch, foreground and Apple's revocation
notification check the credential state (only for an account that signed in
with Apple on this device). `SessionLifecycle` runs ordered, non-throwing
handlers on sign-out and after account deletion (`AccountDataCleanup`: offline
queue, caches, goals, widget streak, RevenueCat logout, push token deleted with
the ending session's token, scheduled reminders, Apple data). A shared phone's
push token moves to the next account through `claim_device_token`
(`20261012400000`). The auth config guard (`scripts/check-auth-config.ts`,
run in `deploy-supabase`) also asserts that the OAuth redirect allowlist
contains the iOS callback with no catch-all and that the Google provider is
enabled. Apple revocation reports `not_configured` when a learner who signed
in with Apple is deleted while the Apple secrets are missing.

## Offline queue and lesson saves (iOS)

#261 (2026-10-08). `LessonCompletionService` classifies a failed save by cause:
offline, timeout, 5xx and 429 are queued and say the lesson is saved; a
rejected 4xx (including a lesson-version mismatch) is never queued and never
called offline; a signed-out save offers Sign in; a 401 refreshes once.
`SyncEngine` backs off per item (30 s doubling, capped at 6 h) and keeps
retrying transient failures forever; only permanent rejections go to a
dead-letter table (the Learn tab shows a notice with a support address).
Grades still stop at a transient failure to keep SM-2 order, an out-of-hearts
completion waits for a refill without spending an attempt, rows queued by a
different account are dropped, and rows written before this version are
adopted by the first account that syncs. The local store is versioned
(`SyncSchemaV1` is frozen from build 49, `SyncSchemaV2` from builds 50/51 adds
owner, session token, retry fields, a per-course due cache and the dead-letter
table, `SyncSchemaV3` adds the review-freshness snapshot to queued grades and
`lastReviewedAt` + `hasReviewSnapshot` to the due cache) and
opens through a logged three-step chain. Review resolves the whole due queue
against bundled content before showing anything (`ReviewQueueResolution`), the
due cache is per course, and the out-of-hearts sheet offers a live countdown,
"Use 50 XP for a heart" and "Review instead". #270 (2026-10-09) fixed the
Learn-tab cards (team mission, weekly challenges, placement banner) that never
loaded because their fetch started inside a `List` section that was empty
until the fetch finished, made the largest-text layouts scroll as one column,
made the lesson-finish headline follow the score, and made the podcast player
remember the last position it stored (`PodcastSavedPositions`, compared by
version-stamp identity, never by a client clock).

#284, #291 and #293 (2026-10-12, build 51). A review grade carries an attempt
id from the first try, so a lost response is replayed instead of graded twice,
and a retry wakeup fires when a queued item becomes due. A failure with no
connection waits 30 s and keeps its failure count instead of joining the
server-trouble backoff. The Learn tab reloads the level after onboarding or a
placement test, the widget's "Studied today" ended at the UTC day change (since #497 it ends at the device's local midnight), the
practice gate says "You're offline" when it is, the queued-lesson screen says
"Up to +N XP once it syncs", and a Learn-tab line counts work still waiting to
sync with a **Sync now** button when online.

## Voice engine and podcast player (iOS)

#258, #262 (2026-10-08). One shared voice engine (a Kit reducer plus one
controller) replaces the four hand-copied recorders: every appear and
disappear starts a new generation, the audio session is a single
`.playAndRecord` category with `.defaultToSpeaker` and `.allowBluetooth`, the
podcast is paused before recording and never auto-resumed (RootView registers
the pause hook with the player it keeps), and the session is handed back after
each turn. `TutorError` classifies quota, not-entitled, consent, network and
server failures. The podcast player is a Kit state machine
(`PodcastPlayerMachine`, `PodcastPlaybackFailure`) with thin app adapters:
"Playing" only once AVPlayer confirms, a missing, broken or offline episode
shows an explanation and Retry (a HEAD probe tells Supabase's 400-for-missing
apart), finishing marks the episode complete and rewinds, downloads must be
HTTP 200, `audio/*` and the declared length, sign-out stops playback, account
deletion removes downloads, and Listen follows the active course and removes
downloads of unpublished episodes. The authoring tool's `unpublish` (dry run
by default; by path, list or `--unlicensed`; optional `--remove-audio`)
reports the per-course count it leaves and warns when that is below 3.

## Paywall and entitlements (iOS)

#252 (2026-10-08). The paywall states the price at least as prominently as the
trial (text styles from the Kit, `PaywallTextStyle`), shows the StoreKit
`localizedTitle`, never hardcodes a price or period, always shows the
auto-renew disclosure and Terms/Privacy/EULA links, and has no dead end
(loading skeleton, a failed offering with "Try again", silent cancel, "Waiting
for approval" for Ask to Buy, an honest "nothing to restore"). Pro tracks
RevenueCat live: `EntitlementController` (Kit, tested on a mock provider)
consumes `customerInfoStream`, a generation counter drops any result that began
before a sign-out, and a failed login while RevenueCat holds another identity
fails closed. RevenueCat is pinned to `exactVersion: 5.92.0` (which fixes
`customerInfoStream` not re-sending an expiry), and `ci.yml`'s `ios-app-build`
and `ios-release.yml` run `scripts/check-revenuecat-resolution.sh`, which fails
unless Xcode resolved exactly the pin.

## Alphonso Pro on the web (Hector, RevenueCat Web Billing)

#339 (merged 2026-11-03). One Pro subscription, one RevenueCat entitlement
(`pro`), whatever store sold it: the website sells it by card through
RevenueCat Web Billing on Stripe, and an iPhone purchase unlocks web Hector
too. No card form and no Stripe key live in this repo: checkout is
RevenueCat's hosted Web Purchase Link.

- `/api/pro-status` reads the entitlement (RevenueCat v1 subscribers API,
  `REVENUECAT_SECRET_API_KEY`) and returns `pro`, `store`, `trialEligible` and
  the manage URL. `/api/hector-respond` checks the entitlement again on every
  turn and spends the separate `hector` daily quota (150/day,
  `consume_ai_quota`, migration 20261102120000); free Practice keeps `chat`
  (60/day).
- `/api/pro-offering` reads the price and trial from the v2 products API
  (`expand=items.indicative_price`, `REVENUECAT_V2_SECRET_KEY`,
  `REVENUECAT_PROJECT_ID`, `REVENUECAT_WEB_PRODUCT_ID`) and builds the
  learner's checkout link (the link plus `/<user id>` and
  `metadata[paywall_source]`). One trial per person: a learner who ever had a
  subscription gets `REVENUECAT_WEB_PURCHASE_LINK_NO_TRIAL`. The answer is
  `{ plans }`: an optional yearly plan first (`REVENUECAT_WEB_YEARLY_PRODUCT_ID`,
  `REVENUECAT_WEB_YEARLY_PURCHASE_LINK`, `..._NO_TRIAL`; all three or it is left
  out), then monthly. No monthly settings is 503 `reason: "not-configured"`
  (the paywall says Coming soon). Already Pro is 409
  (no double purchase). RevenueCat's indicative price is for one country
  (`indicative_price.country`, US); checkout bills everyone else in their own
  currency, so the number is shown only when Vercel's `x-vercel-ip-country`
  matches, and otherwise the paywall says the plan is priced in the learner's
  currency at checkout.
- `/pro-return` is where checkout redirects; it polls for up to 30 s and
  stores a per-account "just paid" note (sessionStorage, one hour) so that
  account sees "activating", never the paywall again.
- Deleting an account cancels any web subscription first (v2 cancel), then
  erases the RevenueCat customer; a failed cancel queues the id in
  `revenuecat_erasure_pending` and erases nothing, and the scheduled retry
  cancels, then erases.
- **State 2026-11-03:** verified end to end in RevenueCat's Stripe sandbox on
  the PR preview (purchase, Pro unlock, deletion cancels and erases). At that
  date production was deliberately unconfigured. The variables are listed in
  `docs/ENV-SETUP.md`; whether production now holds live Stripe and RevenueCat
  values is not readable without an authenticated call (unverified: 2026-11-22).

## Binary polish and release guards (iOS)

#264 (2026-10-09). The privacy manifest declares the UserDefaults reasons the
code uses (own defaults and the App Group), has no file-timestamp entry and
adds Other Data Types; a source guard ties both manifests to the Swift code in
both directions. Home-screen name "Alphonso", an exact microphone string,
es-MX device speech, no literal double dash in app copy (a guard scans every
Swift string), a VoiceOver label on every icon-only control, 44 pt minimum
buttons, live dark mode through a gate that cuts off any feedback loop,
Acknowledgements in Settings, a full-bleed 1024 app icon (`scripts/app-icon`)
and portrait pinned in code. `ios-ui-compat.yml` runs iPad-compatibility and
largest-text checks with screenshots and is dispatch-only (it mints a session
on the demo account; a guard pins that it has no automatic trigger).
Debug-only UI-test launch arguments are pinned inside `#if DEBUG`, and
`ios-release.yml` fails an upload if the shipped binary contains one, if the
build number is not above App Store Connect's latest, if the app and widget
versions differ, or if the exported .ipa's name, microphone string, manifest
reasons, icon name or licence files are wrong. The checked-in project is
version 1.0, build 79 (`CURRENT_PROJECT_VERSION` in `ios/LearnWithAlphonso/project.yml:343,482`, set twice; build 79 is #902, TestFlight only and not submitted; Version 1.0 in App Store Connect still has build 50 attached).

## Release and QA tooling

Added 2026-10-09 (#265, #266). All manually dispatched, read-only unless an
explicit apply flag is passed, and every App Store Connect write finds the
version in any editable state (not only `PREPARE_FOR_SUBMISSION`) through one
pure tested module.

- `scripts/asc-release-ops.ts` / `asc-release-ops.yml`: list builds, expire old
  builds (only when a newer VALID build exists), attach an exact build,
  TestFlight beta review info, content rights, release type, and a read-only
  `submission-check`.
- `scripts/update-app-store-metadata.ts` (`check` and `apply`; one reviewed
  source for subtitle, promotional text, keywords, description and URLs, with
  length, disclosure, link and forbidden-copy checks),
  `update-app-review-info.ts` (review notes built from one tested module, under
  4,000 characters in the worst case; `check` is read-only),
  `update-age-rating.ts` (`check` exits non-zero on any problem; it reads the
  declaration through the app info, `GET /appInfos/{id}/ageRatingDeclaration`,
  because App Store Connect no longer allows a direct read, and an
  `ageRatingOverrideV2` of `NONE` means no override, so the computed rating
  is used instead),
  `upload-app-store-screenshots.ts` and `upload-review-screenshot.ts`
  (replace, never append), `check-app-store-screenshots.ts`.
- `capture-app-store-screenshots.yml` runs the UI `ScreenshotTests`
  (01-learn, 02-lesson, 03-practice-fr, 05-listen, 06-listen-episode,
  07-review, 09-profile; the lesson shot first swipes the lazy list up, at most 8 times, until
  the row exists). The Hector shot is not automated because a Simulator
  has no microphone input, and League, leaderboard and Friends are never
  captured so no other learner's public name appears in marketing assets.
- `scripts/seed-demo-account.ts` resumes the published podcast episode looked
  up by slug, places the account in all three courses, resets AI consent and
  pre-pairs it with a demo learner as a matched pair (no matching-pool row).
- `build-simulator-app.yml` builds a Release iphonesimulator `.app` artifact
  for cloud simulators; `maestro-e2e.yml` runs the Maestro flows.
- `scripts/verify-ai-consent.ts` proves consent enforcement against
  production with a throwaway account; `scripts/check-legal-live.ts` checks
  the public legal pages with one plain GET each (the phrase list in
  `src/lib/legal-required-phrases.ts` drives it, the server-render test and
  `e2e/legal-ssr.spec.ts`); `scripts/check-ios-build-number.ts` is the build
  number guard.

## Saves, scheduled maintenance and operations (server)

Added 2026-10-12 (#283-#290, #295-#298). `docs/operations.md` is the runbook.

- **One transaction per save.** `apply_lesson_completion` writes progress,
  course XP, the completion, daily XP, missed-question review items and feed
  events together or not at all, and rejects a stale snapshot so the caller
  recomputes (the web server function retries up to three more times).
  `apply_review_grade` grades, retires and records the resolution event in one
  transaction and stores the result per attempt id (`review_grade_attempts`),
  so a replay returns the original answer. Both are `SECURITY DEFINER`,
  service-role only, and called by the web server functions and the Edge
  Functions.
- **Achievements** are skipped when their read fails (never rewritten from an
  empty read), a failed write is logged, and the promotion count is the larger
  of the stored counter and the saved promotion events (#289).
- **Off switches and deadlines.** `app_switches` rows `ai` and `tutor` (30 s
  cache; a failed read counts as on). With `ai` off every AI route answers
  `503 ai-unavailable` and grading falls back to the curated answers. Model
  calls get a 30 s default deadline; chat, STT and TTS answer a retryable
  `504` on timeout; chat replies are capped at 1,024 tokens.
- **Scheduled maintenance.** `pg_cron` runs `run_maintenance_sweep()` every 15
  minutes: it prunes grade receipts older than 30 days and calls
  `POST /api/internal/maintenance` (shared secret), which retries parked Apple
  revocations (`apple_revocation_pending`, no link to the deleted account,
  owner emailed after 7 days), retries RevenueCat subscriber erasure
  (`revenuecat_erasure_pending`, owner emailed after 30 days), emails a digest
  for undelivered moderation reports (`content_report_delivery`) and one
  reminder for reports open after 20 hours. All four tables have RLS on, no
  policies and no client privileges.
- **Privacy in logs and fonts.** Account ids and model output are kept out of
  the weakness-detection, account-deletion and Apple paths (#287, #298), so
  server diagnostics are not linked to an account; the iOS privacy manifest
  declares them as Performance Data and Other Diagnostic Data, not linked
  (#297). Crash and error reports go to Sentry from release builds only (iOS
  adds Crash Data to the manifest, same not-linked answers); see
  `docs/sentry-crash-reporting.md`. The web fonts are bundled from `@fontsource` and served from the
  site, so no visitor request goes to a font CDN (#288, guarded by
  `e2e/fonts.spec.ts`).
- **Data export** reads every page, includes the account email on the native
  route, and fails loudly on a read error, a changed row count or a row read
  twice (#284).
- **Uptime and `main`.** `.github/workflows/uptime.yml` makes six public
  requests every 15 minutes; a failed run is the alert (#290). `main` is
  protected by a ruleset that requires ten checks (lint-and-typecheck,
  web-build, admin-build, e2e, deno-tests, ios-swift-tests, ios-app-build, "Supabase types match the migrations",
  "Instrumentation tests (API 34 emulator)", "JVM tests and lint"; ruleset 24907530, read 2026-11-22); the
  types-regeneration workflow pushes with a deploy key the ruleset exempts
  (#296).

## Full-screen call (Practice and Hector)

#416 (web), #418 (iOS), #419 (Android), #425, #426, #429 (2026-11-05 and 2026-11-06). Practice speaking and Hector's Pro conversation render as a full-screen call: call bar with timer, the character at about 128% of the screen width, a live caption, a voice tile for the learner, controls (chat sheet, hold to talk, hang up) and a bottom sheet holding the transcript. The character is a small kit of layered WebP images (a neutral face plus mouth shapes, brows and expressions); lip sync is planned from the reply text over the audio duration, and a reply carries a verdict (right or corrected) that drives reactions. Each scenario maps to one room picture, plus a default study room in light and dark (dark mode dims it); a guard test pins the mapping. The room picture is a background and must never size the layout (#429). Kits: Alphonso and Hector, realistic style (#426).

## Server-side limits added 2026-11-06

Hearts (#420): the server can own the heart count (migration 20261105101000); it shipped in shadow mode and has been enforced by default since #494 (2026-11-13; `SERVER_HEARTS=shadow` or `off` opts out). Subscriptions (#422): a separate subscription identifier, stored beside the account. Voice input (#417): a budget measured in audio seconds, reserved first and settled after the transcription, tolerant of the deploy order. Reports (#412): kept 90 days after account deletion. Minimum build gate (#421) and a native bot check (#423) are configured later by environment values.

## Voice choice

#433 (2026-11-06). Alphonso and Hector each have a per-language voice, chosen in Settings and free for everyone. The server holds an allow-list of Deepgram Aura-2 voices per language (English 32, Spanish 15, French 2) with defaults (English saturn/hermes, Spanish javier/alvaro, French hector/hector). The choice lives in the auth user's metadata (`user_metadata.voices`) and is validated on the server, so no migration was needed. Previews are static clips under `public/voices/` that the apps stream. Web caches the voice per account (keyed so it cannot leak between accounts). On Android `CharacterKit.layerFiles()` is the single list of kit layer files.

## Visual round 6: design system, rooms and the new screens

#437 (foundations), #445 and #451 (lesson flow), #453 and #458 (first run), #454 and #462 (paywall), #459 and #463 (Profile), #461 and #464 (Practice hub), #466 (sign-in), 2026-11-06 and 2026-11-07.

- **Token pipeline.** `design/tokens.json` is the only source: Royal (default, light and night) and Meadow (light only: there is no Meadow night) palettes (47 semantic colours each), type scale, space, radii, pressable edge, elevation and motion. `bun scripts/export-design-system.ts` writes every mirror: web `src/styles/ds-tokens.generated.css` (`--c-*` variables, `bg-ds-*` utilities, `.ds-type-*` classes) and `src/design/*.generated.ts`, Swift `AlphonsoDS.generated.swift`, Kotlin `AlphonsoTokens`. Guards: `design-system-sync.test.ts` (web, Swift, Kotlin and icons all match the JSON), `design-tokens.test.ts` (54 contrast checks: 18 pairs in Royal light, Royal night and Meadow light), `design-fonts.test.ts`, Android `AlphonsoTokensSyncTest`, and a raw-value baseline (`design/baselines/*.json`) that only goes down. Fonts (Bricolage Grotesque, Figtree) are bundled on every platform; 22 drawn icons live in `design/icons/*.svg`.
- **Rooms.** Each unit maps to a painted room (`src/data/unit-rooms.ts`, mirrored in the Kit and Android and checked by tests). The lesson, first run, sign-in, paywall, Practice hub and call screens put Alphonso or Hector in a room instead of on a flat colour. A room picture is a background and never sizes the layout.
- **Lesson flow.** Question, verdict sheet, start and finish all live in the unit's room. The per-answer XP chip follows the server's replay rule (`answerXpChip`, `computeLessonReplayXp`), so it never promises XP a replay will not pay. Lesson length comes from `src/data/lesson-timing.json`, copied into the native bundles by the exporters.
- **First run and learner profile.** `/welcome` (before sign-in, answers in localStorage under `lwa.firstRun.v1`), then `/hello` (after sign-in) and `/complete-profile` (for a learner who skipped it). The answers are stored in the auth user's `user_metadata.learner_profile` (no table): name, course, native language, country, goal, level, daily minutes, age range, interests and how the learner heard about us, written only through `saveLearnerProfile` with strict allow-lists. The age is a range only (13-17 and up; there is no under-13 value). Under 13 is a device block (`lwa.under13.v1`): answers wiped, nothing sent. The profile picture is `profiles.avatar_seed` (`animal:<id>` of 16 presets, or initials); the country is copied to `profiles.country` only while the flag switch is on. Native apps follow the same rules (Kit `LearnerProfile`, Android `core/firstrun`).
- **Profile.** `getProfileOverview` reads 12 sources in parallel through the learner's RLS client (cached a minute per course); pure rules in `src/lib/profile-overview.ts` build the page. The Kit and Android core have the same rules, and read the same tables in one batched read.
- **Paywall.** The price, trial and plans come only from the store offer (StoreKit, the RevenueCat package, or `/api/pro-offering`); with none configured it says "Coming soon". The web accepts an optional yearly plan through `REVENUECAT_WEB_YEARLY_PRODUCT_ID`, `REVENUECAT_WEB_YEARLY_PURCHASE_LINK` and `REVENUECAT_WEB_YEARLY_PURCHASE_LINK_NO_TRIAL` (all three or none).

## Practice hub, stars and speaking minutes

- **Stars are server-side.** Migration `20261107032021_practice_stars.sql`: `practice_calls` holds one row per call, the server's tally of judged replies (right, short, English), written only by `record_practice_reply`, which `/api/chat` calls after the model's verdict for the scenario or scene named by the whitelisted system prompt. `practice_stars` holds the best stars (1 to 3), plays and last played per user, course and item; the hub's "Continue" is derived from it. `POST /api/practice { callId }` computes the stars with `STAR_RULE` (`src/lib/practice-stars.ts`: finished, at least 80% right, all right with 4+ words and no English) and calls `finish_practice_call`, which refuses a call that is not the caller's, already finished, or changed since it was read, and keeps the best with `greatest()`. Clients can only SELECT their own rows; the functions are SECURITY DEFINER with an empty `search_path` and executable by `service_role` only; rows cascade on account deletion and are in the data export.
- **Hub.** `src/lib/practice-hub.ts` picks Today's pick (a scenario at the learner's level that practises the top open weak spot in `weakness_events`) and Continue (the most recently played campaign at its first scene without stars). iOS and Android port it (Kit `PracticeHub`, core `logic/PracticeHub.kt`) and never compute or write stars.
- **Minutes spoken.** `speech_days (user_id, day, speech_seconds)` (migration `20261106100000_speech_days.sql`), written by `add_speech_seconds` (SECURITY DEFINER, service role only, 0 to 3600 seconds per call, one `INSERT ... ON CONFLICT DO UPDATE`). `/api/stt` records the settled audio length of a successful, non-empty transcription against the day (UTC when written; the learner's local day since #497); nothing else is stored. `getSpeechHistory` reads it for the Profile. It is a separate table because an `activity_days` row means "earned XP that day" and team quests, lesson completion and the weekly-XP trigger all depend on that.

## Sound effects, opening lines and Hector's greeting

- **Sound effects (#456).** Nine CC0 effects (about 64 KB, identical on all platforms) behind a Settings switch (on by default, per device). One small player per platform: web `src/lib/sfx.ts`, Kit `SoundEffectGate` with `SoundEffectsPlayer`, Android core `SoundEffectGate` with a SoundPool player. The switch is read at play time; an effect is skipped while any voice is playing and never interrupts one; iOS only changes the audio session while it is still the untouched ambient default; Android requests no audio focus and stays silent unless the ringer is normal.
- **Alphonso's opening line (#455).** A scene's opener is spoken through the same `/api/tts` as a reply, once per text, voice and course per session (`src/lib/opener-speech-cache.ts`, Kit `OpenerSpeechCache`, the Android equivalent), after the call-start sound has finished. On iOS the voice session has an `openerRequested` event so nothing can start the microphone while it loads.
- **Hector's greeting (#457).** Built locally from four templates per course (`src/lib/hector-greeting.ts`, Kit `HectorGreeting.swift`, core `HectorGreeting.kt`); the name is used only when its first word looks like a first name (never a generated `Learner-XXXX` handle), the weak spot only as our own label by taxonomy key. It is Hector's first turn, sent as history with the learner's first turn, and cannot be reported.

## Content review

`docs/CONTENT-PLAYBOOK.md` is required reading for any content change. `scripts/content-review/run.ts` and `src/lib/content-review/` run a one-time review of every learner-facing item (free flags, two independent model reviewers, a judge that writes constrained patches, a spend ledger with a hard cap in code); checked fixes land in `src/data/review-fixes/<course>.json` and are applied when the bundles are built (#430, #440 to #449, #460, #465). A `snapshot` and `check` step on changed items is mandatory for later content PRs. **Lesson mix (#692 tooling in `src/lib/lesson-mix/`, #700 content):** listening, speaking and translation extras (ids `lx1`, `sx1`, `tx1`) live in `src/data/lesson-extras/{en,fr,es}.json`: 3,598 extras across 1,500 lessons (counted from the files 2026-11-22; production has 13,429 questions). #701 accepts the previous lesson version during a changeover, and #688 enforces on the server that a lesson can only be started once unlocked. The deploy job seeds the curriculum on every `main` deploy.

## Build 61: Profile data, Listen (now Library), Learn and Profile layout (#469 to #477)

- **Profile data (#472, migration `20261107120000_profile_data.sql`).** `learning_days (user_id, day, lesson_seconds, practice_seconds)`: lesson time is session start to save, capped at 15 minutes; practice time is first to last reply of a call from the server's own timestamps, recorded once at finish. `mastered_words (user_id, language, item_key, ...)`: `apply_review_grade` inserts a marker before it deletes a retired saved word (counting starts at the migration; earlier words cannot be recovered). `learner_time_zones`: validated against `pg_timezone_names` and by `Intl` in the `setTimeZone` server function; **stored and used for display only, streaks and days stay UTC**. `skill_days (user_id, day, skill, right_answers, total_answers)`. `get_my_league_standing(course)` returns rank and size among learners with the same league tier on this course by this week's `weekly_xp_totals` (ISO week, UTC) plus the week's start and end; it reads only `auth.uid()`. Write functions are SECURITY DEFINER, `search_path=''`, EXECUTE for the service role only, with clamps (0 to 3600 seconds per kind per call; at most 5 skill entries, right <= total <= 200). Recording never throws and is skipped quietly before the migration is deployed. Writers: the `complete-lesson` Edge Function and web `completeLessonRemote`, `/api/chat`, `/api/practice`. `getProfileOverview` returns `learning`, `masteredWords`, `league`, `timeZone`, `skills`; the Kit and Android core decode and score them.
- **Question type to skill (one table, `src/lib/profile-data.ts`, ported to the Kit and Android core).** listening = listening, speak = speaking, mc = vocabulary, fill and reorder = grammar, translate = reading; practice replies judged correct or corrected count as speaking. `skillScores` is a 28-day score, `null` for an untrained skill.
- **Skills radar and week rings (#475).** `src/lib/skills-radar.ts` (Kit `SkillsRadar`, core `SkillsRadar`) draws the radar only with at least 3 skills of at least 5 answers each; otherwise the designed empty state says how many more answers are needed, and nothing is filled in. Week rings measure the daily goal in learning minutes against the daily time chosen in the first run; without a chosen goal they keep the XP rule. The Profile words tile was first "words mastered", from the markers (retired saved words only, 0 for everyone); since #537 it is "words learned", the distinct lower-cased vocabulary of the current course's completed lessons on web, iOS and Android, and `masteredWords` is still fetched but not shown. When there are no answers at all the Skills empty state reads "Skills start counting from your next lesson". The league card shows rank and week end.
- **Learn and Profile layout (#473).** `src/lib/learn-fold.ts` pins the current unit at the top and folds finished units and rooms (Kit and core `LearnFold`); `src/lib/profile-tabs.ts` splits Profile into Overview, Progress and Social (Kit and core `ProfileTabs`). Settings live at the bottom of Overview.
- **Listen (#469 fix, #474, migration `20261107130000_listen_progress.sql`).** A rooms shelf (continue card, course switch, level chips from the folder path, a painted room per folder with count and percent), a folder view (finished, in progress, new), a mini player and a full-screen player (back 15, forward 30, speed 0.75 to 1.5x on web, transcript panel). Pure logic: `src/lib/listen-library.ts`, Kit and core `ListenShelf`. Playback writes progress to `podcast_playback` (resume, unchanged) and to `listen_progress` through `save_listen_progress`; there is no backfill. Not built: transcript follow-along and tap-to-seek (transcripts have no line timestamps), a sleep timer, swipe-to-dismiss, a month chip on native. `/listen` renders an `Outlet` for its child routes (`listen.route.test.tsx`).
- **Web Hector memory (#470).** `/api/hector-respond` reads the learner's own open `weakness_events` on the server (after the Pro entitlement and AI consent checks), keeps only `WEAKNESS_TAXONOMY` labels and prepends one priming user turn, worded like iOS's `TutorMemoryContext`. No client field can supply it; a free or non-consenting learner reads and sends nothing.
- **`/api/chat` old-prompt map (#471).** 45 scene and scenario prompts changed, so `src/data/legacy-prompt-aliases.json` (frozen old to new) lets `/api/chat` accept the old text from older app builds and answer with the current prompt (`canonicalSystemPrompt`). `ALL_SYSTEM_PROMPTS` stays exactly the current set that the bundles send. 17 scene prompts composed from shared constants are changed through the overlay `src/data/campaign-scene-prompt-fixes.json`. Guards: `legacy-prompt-aliases.test.ts`, `legacy-system-prompts.test.ts`. The held-back roleplay, premise and podcast-quiz fixes live in `docs/content-review/manual-fixes.json`; podcast quizzes are seeded by the idempotent file `20261104100300_podcast_quiz_seed.sql` (an applied migration is not re-run, so it was run once by hand).
- **Round-6 colour on the default theme (#477, #469).** Canopy on iOS and Android and the web `--color-*` legacy names now read the round-6 tokens; the `moss` and `mossDeep` names remain as aliases (Meadow kept its own palette; Manuscript and Studio Ink existed then and are gone: `design/tokens.json` now has only `royal` and `meadow`). The first run that ends on Hector skips the placement cover (`OnboardingSequence.done`, `OnboardingFlow.deferPlacementForHector`). Friends skips the "13 or older" gate when an age band is known. The Sound effects switch also turns haptics off (#469). iOS QA fixes (#476): picture overlays no longer size or hit-test their parents; accessibility sizes stack instead of breaking words.

## Build 62: explain, learning path, staff console, analytics, local days (#480 to #498)

Build 62 went to TestFlight on 2026-11-13 (a historical status: the checked-in build is now 73, on TestFlight and not submitted). Merged since build 61: #480 to #498; each item below names its PR.

- **Explain in my language (#488, migration `20261112100000`).** `POST /api/explain` runs, in this order: auth, the owner's AI switch, AI consent, the free checks and the cache lookup, the quota, the model. The body carries only the item (a wrong answer, a word, or a chat message); the native language is read from `user_metadata.learner_profile.nativeLanguage`, never from the request; the prompt is built on the server and learner text enters it only as JSON data. A cache hit spends nothing; from Hector (`surface: "hector"`) the request needs Pro and spends Hector's own 150 a day instead of the `explain` 40. Modes (Tap to explain, the default / Always show / Target language only) live in `learner_profile.explainMode`. Clients: an "Explain in <language>" chip on the wrong-answer verdict and word cards, "Say that in <language>" under Practice and Hector tutor bubbles, a shared AI label, per-block right-to-left (fa, ar, he, ur, ps) with quoted course-language phrases kept left to right. The chip is hidden when the mode is off, the native language is unset, or it equals the course.
- **Learning path (#490, #493, no migration).** One pure engine, `planPath` (`src/lib/path-plan.ts`), run on the server by `/api/learning-path`; its input comes from the database (`learning_days`, `listen_progress`, `practice_calls` and `practice_stars`, campaigns, the goal planner, the Skills data, the first-run answers) and its output is the only thing the three clients render. The contract is `src/lib/learning-path.fixtures.json`, regenerated by a web test and decoded byte for byte by the Swift and Kotlin tests. Minutes are not guessed: lessons use `lesson-timing.json` through `estimateLessonMinutes`, podcasts the episode's real `duration_seconds` plus the quiz, done days `learning_days`, done talks the call's first to last reply (capped at 15 minutes). `TALK_MINUTES`, `CAMPAIGN_SCENE_MINUTES` and `QUIZ_MINUTES` in `src/data/path-config.ts` are estimates awaiting calibration. The learner's choices (`pathOff`, `pathTrimUntil`, `pathRestDay` as 0 to 6 or `"none"`) live in `learner_profile`, set through `PUT /api/learning-path`; the path JSON carries `restDay` (0 to 6, or -1 for none). iOS stop routing is `PathStopRouting` in the Kit: a lesson opens the lesson, a talk or scene opens that pre-call sheet in Practice, a podcast stop opens the Library tab (the library, not the episode); a video stop opens that video's player in the Library (#499); a finished stop or a stale id opens nothing. `video` is a path stop type since #499 (`PATH_TYPES`, `PATH_TYPE_INFO`, candidates matched on `videos.tags` against the learner's goal and interests, done from `video_watches.completed_at`).
- **Streaks and days use the learner's local day (#497, migration `20261114100000`).** `learner_time_zones` (from #472) is now the day boundary for streaks and days, UTC whenever there is no zone or the database does not know it (never an error). One rule everywhere a day is booked or read: SQL `learner_local_date(user, instant)`, TypeScript `localDay(ms, zone)` in `src/lib/local-day.ts` with a byte-identical-body Deno copy for the Edge Functions (a test guards it). It covers `complete-lesson` and `completeLessonRemote` (streak, activity day, review due day of misses, the offline completion day), `submit_podcast_quiz`, `add_learning_seconds`, `add_skill_results`, `add_speech_seconds`, the path engine, the Profile (today and the heat map) and speech history; on iOS and Android "studied today" (streak reminder, widget snapshot and its midnight redraw) uses the device's local day. **Not changed on purpose:** the weekly league, weekly quests, seasons and team missions (one shared boundary is the point of a competition), review due dates, the AI daily quotas (`consume_ai_quota` keys on `current_date`), podcast play-event months, and the goal planner's days-left arithmetic. **The transition:** a streak with `day_basis = 'utc'` counts a two-date gap as the next day without spending a freeze (the same rule in `progress-math.ts`, both copies, as `bridgeUtcDay`), then is written `'local'`, so nobody's streak drops on the switch day; a gap of three or more dates still resets.
- **Hearts enforced on the server (#494, no migration).** `serverHeartsMode` (web `hearts-gate.server.ts` and the Edge Functions' `_shared/hearts.ts`, kept identical) now defaults to `on`; only the literals `shadow` and `off` opt out. After a completion is saved, `settle_lesson_hearts` charges only the misses the app did not already report through `lose_heart`; it never fails a saved lesson, runs once per session and skips Pro. Shipped builds keep calling `lose_heart` for every miss, so nothing changes for them. Pro is decided by RevenueCat through `REVENUECAT_SECRET_API_KEY`, which must also be in Supabase secrets, or nobody is Pro in the Edge Functions.
- **The Hector daily limit comes from the server (#482, #493).** All three platforms read today's `ai_usage` hector row (the learner's own, RLS-readable, UTC day) before greeting; at the limit they show the existing "out for today" copy and fetch no speech. The limit itself is `limits.hectorDaily` in the public `GET /api/app-config` response (from `DAILY_LIMITS.hector`), so no client holds the number. Fails open: the server stays the real guard.
- **Podcast quiz mistakes go to spaced review (#487, migration `20261112140000`).** A `podcast_quiz` source on `review_items` (a self-contained row: prompt, choices, answer index) and a `CREATE OR REPLACE` of `submit_podcast_quiz` that upserts one row per missed question in the same transaction as the score, after every refusal path. Key `podcast:<episode id without dashes><question id>`, `lesson_id = 'podcast'`, language = the episode's course, explanation `Correct answer: <choice>`, due today. Both callers (the web server function and `complete-podcast-quiz`) use the RPC, so no client write path and no new grant were needed. `weakness` and `saved_word` were not reused: they feed other surfaces.
- **Listen follow-along, sleep timer, swipe to close (#483).** Per-sentence start times for 16 episodes (21 are published in production on 2026-11-22; the other five show the plain transcript) are a data file (`src/data/podcast-timings.json`, the iOS bundle and the Android asset), not a column, produced by faster-whisper as a clock over the stored transcripts. They are used only when the line text, whitespace aside, still equals the episode's transcript and starts never go backwards (`timedLinesFor`, `PodcastTimings.lines`); otherwise the plain transcript shows. A Vitest guard fails if the three copies differ. Sleep timer: off, 15, 30, 45 minutes, end of episode (`src/lib/sleep-timer.ts` and the ports). #493 swapped the player's minimise glyph for the design-system chevron.
- **Optional analytics (#489).** PostHog (US cloud) behind one wrapper per platform (`src/lib/analytics.ts`, Kit `AnalyticsTracker`, core `AnalyticsTracker`). Nothing loads, is created or is sent until the learner opts in; opting out resets the anonymous id and stops sending at once; under-13 devices never send, even with a stored opt-in. `identify` is never called; no autocapture, screen or lifecycle capture, replay, surveys or flags. Events: `app_open`, `onboarding_step`, `sign_in_completed`, `lesson_started`, `lesson_completed` (score band), `practice_call_started` and `completed` (scenario, stars), `podcast_played` and `completed`, `hector_opened`, `paywall_viewed`, `purchase_started`, `explain_requested` (source = the kind of item, sent only when the item really goes to the AI service, after consent) and `path_built` (course, the first time a goal is saved for a course; changing a goal later is not counted), at real call sites on web, iOS and Android. Each event allows listed properties only and a value survives only if it is a short identifier or a small number. `analytics-parity.test.ts` holds the three lists equal. iOS `PrivacyInfo.xcprivacy` gives Device ID the Analytics purpose (Product Interaction already had it); the Play data-safety file is updated. Details: `docs/privacy-and-data.md`.
- **Staff console, phase 1 (#496, migrations `20261113100000` and `20261113100100`; design `docs/archive/2026-11/2026-11-13-admin-console-and-support-design.md`, plan `docs/archive/2026-11/2026-11-13-admin-console-phase1.md`).** `requireStaff(scope?)` replaced `requireAdmin` (no scope means any active staff member); scopes are the named list in `src/lib/staff-scopes.ts` and the owner has all of them whatever is stored; the console only hides what a role cannot do, each server function checks its own scope, and `staff-registry.test.ts` fails if a staff function skips `requireStaff`. `adminWhoAmI` returns `{ userId, role, scopes }`; existing podcast functions need `podcasts.manage` and reports `reports.manage`. Recording: `recordStaffAction` and `validateReason` (a reason is required), `recordUserView` writes `user.view` before any facts are returned. Gifting Pro goes to RevenueCat first and then one database call records the grant and the audit row (a refusal records `pro.grant.failed`; if recording fails after RevenueCat succeeded, the gift is withdrawn); iOS and Android show "Pro (gift)". Block means hidden (a restricted learner's rows are left out of what others read) and refused (they cannot act); `social-surfaces.ts` lists every RPC and policy with evidence and a data-driven test executes each against the migration history in PGlite. Ban: `requireSupabaseAuth` refuses a banned token with `account_suspended`, and the five learner Edge Functions do the same through `_shared/account-status.ts` (one small RPC per authenticated request, failing open and logged if the database cannot be asked); ban also revokes sessions and sets the Auth ban, and returns `partial` steps instead of throwing when the Auth call fails after the restriction is written. Delete: a failed web-subscription cancel or Apple revocation does not stop it (recorded as `user.delete.failed`); only a failed Auth delete stops. Staff management is owner-only and never on one's own row. Search is a SQL function (emails are in `auth.users`) rate limited to 30 a minute per staff member, counted in the database (`consume_staff_rate_limit`, `20261125120000`) so every server instance shares the window. A second factor is required by default (only `ADMIN_REQUIRE_AAL2=false` opts out). **The console was later rebuilt screen by screen (11 screens, #684 to #703; every admin route sits under `console-no-hardcoded-data.test.ts`, `LEGACY_ROUTES` is empty; components in `src/components/console/`), and every sensitive action needs a reason. Phase 2 (in-app Help, AI support agent, support inbox) is built (see the support entries); phase 3, the numbers dashboard, is built:** `staffGetNumbers` (one server function, `requireStaff()` then `collectNumbers` in `numbers-core.ts`) returns only the groups the caller's scopes allow (`numbers.read`: own database via the service-role-only SQL function `admin_numbers_own(p_days)`, Sentry, PostHog; `numbers.revenue`: RevenueCat, AI cost estimate, App Store, Google Play), never fetching a group the caller may not see; window 7, 30 or 90 only; a missing key is `not_connected`, a failing or slow (8 s) provider is `error` for that group only; counts only, no personal data (the test asserts the response keys). Provider code is `numbers-sources.server.ts`.
- **Types regenerate after a deploy (#484).** `regenerate-supabase-types.yml` also runs on `workflow_run` of CI for pushes to `main`; a first step reads the CI run's "Deploy Supabase migrations + Edge Functions" job and skips everything unless it succeeded (the run as a whole is red until types catch up, so its conclusion cannot be the gate). It skips its own commit, never runs for pull-request CI, keeps the checkout without credentials, pushes only with the deploy key and holds a read-only token. `lesson-completion-concurrency.test.ts` (in the `e2e-signed-in` job against a real local Postgres) completes 20 lessons in parallel with no lost XP and sends one snapshot ten times to apply it once.
- **Android "Instrumentation tests" job (#482).** The smoke test waited for "Continue with Google" but a fresh install opens on the name question, so it failed on every run; it now waits for the first question, and the job summary lists failing tests by name.
- **Content (#481, #485, #486, #492, #495).** English is American English (`american-english.test.ts`, empty allow-list), no explanation is a bare "is correct here" in any course, and the English bank had 3,726 questions (3,096 on 2026-11-04; production holds 13,429 questions in 1,830 lessons across the three courses on 2026-11-22). French and Spanish conjugation drills and word cards are authored at every level (cards: `src/data/review-fixes/{fr,es}.json` card entries, `cardProblems(lang)` with the English circularity checks off for fr and es, an elided "j'écoute" counts as "écoute", a leading article is not part of the word an example must contain; B1 examples may run 12 words). About 190 French and Spanish cards have an English term, so their example is plain English; the real fix is an authored `term`, not done. Four more story campaigns, three scenes each, in all three languages (`study-abroad`, `gym-join`, `project-week`, `family-weekend`; 156 prompts in all), tagged in `path-tags.ts`. The owner reseeded the database after #485 (questions 9,831; `vocab_images` 1,288). A native speaker has not read the new French and Spanish text.
- **Web Hector exit (#480).** Every full-screen Hector state on the web has a way back to Learn (a Close button on the paywall, a "Back to Learn" link on the loading, subscription-check and activating screens and in the text chat header).
- **Library tab and Watch shelf (#499, migration `20261115100000_videos_watch_shelf.sql`, merged 2026-11-13; in build 63).** The Listen tab is renamed Library on all three platforms; the route stays `/listen` and the `listen_*` tables and Swift/Kotlin names are unchanged. Data: `videos` (catalogue; RLS shows clients published rows only; service role writes; a CHECK refuses a published row with no `captions_path`), `video_watches` (PK `(user_id, video_id)`, `progress_seconds`, `completed_at`; `ON DELETE CASCADE` on both foreign keys; clients have SELECT and DELETE only) and `save_video_progress(video, seconds)` (SECURITY DEFINER, published videos only, clamps to the duration, completed once within the last max(3 s, 5 %), never un-completes). Media: the public `videos` bucket (mp4, poster, WebVTT; 50 MB; no `storage.objects` policy, like `podcast-audio`; unpublishing hides the row but the file stays fetchable by URL). Authoring: `scripts/video-tool.ts add | publish | unpublish` (rules in `src/lib/video-authoring.ts`, dry run without `--confirm`, owner service-role key; `publish` lists the course folder and matches exact object paths). Clients: the Watch shelf is hidden when the course has no videos and sits above the empty, offline and failed states; the player sheet has captions on by default, scrubber, speed and, when it ends, one tap to the matching practice item (`practice_kind` and `practice_id`: lesson, talk or campaign). Players: web `<video>` with a text track (`VideoPlayerSheet.tsx`); iOS `AVPlayer` with the Kit's `WebVTT` parser drawing the cues, because AVPlayer does not load a sidecar .vtt for a progressive mp4 (`VideoPlayerSheet.swift`); Android Media3 with core `WebVtt` (`WatchShelfUi.kt`). Playing a video pauses the podcast player. Progress is saved through `save_video_progress`. Analytics: `video_started` and `video_completed` (once per play-through), properties `video_id` and `course` only, sent only with the learner's analytics consent. Not run on a device. The pipeline that makes the videos is `docs/VIDEO-PLAYBOOK.md`.

## Build 64 batch: device-check fixes, social flows, polish (#504 to #506)

- **Device-check fixes (#504).** A `.task` or `.onAppear` hung on a `Group { if ... }` with no else never fires while the group draws nothing: that is why the iOS Watch shelf (`WatchShelfHost`) never loaded and the "Tap a word to save it" hint (`SaveWordHintLine`) never showed. Loaders now sit on an always-present zero-size anchor. `src/lib/ios-device-check-guards.test.ts` forbids that pattern, forbids `confirmationDialog` (accent-tinted text unreadable on iOS 26 glass; all eight dialogs use `alphonsoChoiceDialog`, `AlphonsoChoiceDialog.swift`) and pins the scene order (`.screenScene(...)` before `.background(ds.surface)`, since a later `.background` sits behind an earlier one; web and Android Learn stay flat by design). MY PATH starts with a goal card on all three platforms, one rule in three ports: `pathGoalCard` (`src/lib/path-goal-card.ts`), `PathGoalCard` (Kit) and `PathGoalCard.kt` (`:core`), built from the server's numbers (target level and date, lessons a week, status) with a "Set a goal" invitation when there is no goal.
- **Social flows (#505).** Web: the signed-out guard keeps the requested page as `next` (invite links open sign-up). iOS: Universal Links for `/invite/*` only (`/.well-known/apple-app-site-association`, `src/lib/apple-app-site-association.ts`; entitlement `applinks:learnwithalphonso.com` plus the old `applinks:learn.alphonsoecosystem.app` in Debug, Release and `project.yml`; the live association file lists `/invite/*`), an accept sheet (`FriendInviteAccept.swift`) that looks the code up through `get_friend_invite_preview`. Android: paste a link or a code (`InviteLink.codeFromEntry`). Associated Domains is enabled on the App ID and in the profile (2026-11-14, see below); `public/.well-known/assetlinks.json` holds one SHA-256 fingerprint; the Play app-signing one is still owed until the Play app exists (unverified: no Play app yet, Android release is blocked on `REVENUECAT_ANDROID_PUBLIC_KEY`). Buddy and duels verified; learner-to-learner calls do not exist.
- **Polish (#506).** Web Hector keeps the tab bar; league flags for consenting learners only (a present `profiles.country` is the consent signal; `country-flag.ts` and the Kit and core `flagEmoji`); web header brand mark and league badge beside the stats.
- **Fixed in the progress-rules PR (migration `20261116100000`):** hearts refill one per 30 minutes below 5 (the seven stuck learners are restored to 5 by the migration); the path counts a finished call as done only when it earned at least one star (`callCountsAsDone` in `src/lib/practice-stars.ts`; the server builds the path, so web, iOS and Android all follow it).
- **Provisioning profile workflow (#508, #510, 2026-11-14).** `regenerate-ios-profile.yml` takes an `ensure_capabilities` input (settings-free capabilities, today `ASSOCIATED_DOMAINS`), enables them on the App ID through the App Store Connect API, mints the profile on the existing distribution certificate and verifies the entitlement is in it. Run 43570547651 enabled Associated Domains (profile UUID `02d1ae14-17d6-4881-8f58-0fa20bcb5af1`; the owner updated the two `apple-signing` secrets). The capabilities relationship rejects `limit`; the `apple-signing` environment deploys only from `main`.
- **Themes deploy lesson (#516).** The first deploy of the themes migration failed because the old `profiles.theme` CHECK rejected `royal` while retired values were being rewritten; nothing was applied. Constraint first, rewrite second, new constraint last, and rehearse the exact statements in a rolled-back transaction before merging. Production: royal 5, meadow 5, none 16.
- **Hands-free on the web (#560, a5719ce9).** `src/lib/hands-free-loop.ts` is a 1:1 port of the iOS `HandsFreeLoop` (same state machine and tuning; end of turn 2.5 s in Practice, 1.2 s for Hector), tested in `hands-free-loop.test.ts`. The switch lives in the call's conversation sheet, is off at every call start, is carried across campaign scenes, and is free in Practice and Pro for Hector. It runs only in a foreground tab: a hidden tab or a lost microphone pauses and drops the open recording. `getUserMedia` asks for `echoCancellation`; the campaign page now uses the shared `use-speech-capture`. The 8 s and 30 s limits have a wall-clock fallback, capture is cancelled in every phase on stop, and the `AudioContext` is created in the tap and closed. Not tried with a real microphone; Hands-free now exists on iOS, web and Android. Since #716 the web switch also appears as a chip on the call screens (Call Hector, Practice and campaign calls); after the one-time safety note is confirmed Hector starts ON on that device, and an explicit off is kept (the preference stores `"0"` for off, `src/lib/hands-free-preference.ts:24-32`). A missing preference key means off; confirming the safety note writes on (`use-hands-free.ts:262-269,313`). Hands-free stays shut until the reply was heard or skipped.
- **Hands-free Practice calls (iOS, #538, 1ae2aa64; never run on a device).** One shared `HandsFreeSwitch` in the conversation sheet of `PracticeCallView`, used by scenario talks (`ConversationView`) and campaign scenes (`CampaignView`). `HandsFreeLoop.Tuning` presets: `.practice` ends a turn after 2.5 s of quiet, `.hector` keeps 1.2 s; `VoiceSessionController(handsFreeTuning:)` takes the preset. No Pro gate (server caps apply); off at each call start, carried across the scenes of one campaign run, off when it finishes. The first-use note is shared with Hector under the key `handsFree.safetyNoteSeen.v2` ("Best with earbuds or a quiet room."). The loop is half-duplex with no echo cancellation. Guard: `src/lib/ios-practice-hands-free-guards.test.ts`. Hands-free has since shipped on web (#560) and Android (#561), see below.
- **Hands-free on Android (#561, a968c9a7; Hector and the Practice calls; round 13, not run on a real microphone).** `core/.../logic/HandsFreeLoop.kt` is `HandsFreeLoop.swift` number for number (Tuning `HECTOR` 1.2 s of quiet, `PRACTICE` 2.5 s; floor over 0.3 s capped at -35 dBFS, speech = floor + 14 dB and at least -42 dBFS held 0.2 s, 8 s no-speech and 30 s max-turn cancel and pause, 20 turns without a touch pause), with `HandsFreeController` performing its effects on the existing `ConversationTurnEngine` (begin = press, end = release, cancel = `engine.cancel()`) and `HandsFreeInterruption` (audio focus loss pauses, a duck does not). `ui/practice/call/HandsFreeBinding.kt` is the one place a view model (`BaseConversationViewModel`, so scenarios and campaigns, and `HectorViewModel`) meets it: the loop is fed the engine phase combined with the conversation phase, so the mic opens only after the reply has finished playing (half-duplex, no barge-in); a blank transcript (`TurnEvent.Empty`) or a failure pauses, a capture under the minimum (`TurnEvent.TooShort`, split out of `Empty` for this) just listens again. The switch and the once-per-device note (`handsFree.safetyNoteSeen.v2`, same copy as iOS except it says "while the screen is on" instead of "also with the screen locked") are in the call's conversation sheet (`HandsFreeCallUi.kt`); on the call the hold button becomes a labelled Pause or Resume button and a status pill shows the line. Screen-on only: `FLAG_KEEP_SCREEN_ON` while it is on, off when the app stops, paused on audio focus loss or earbuds removed (`ACTION_AUDIO_BECOMING_NOISY`); no foreground service, no locked-screen use. At #561 it was off at every call start; the switch is now remembered per device as `handsFree.preferred.v1` (see the tap-to-talk section below), and carried across the scenes of one campaign run. Practice has no Pro gate; Hector keeps the tab's. Guards: `HandsFreeLoopTest` (the iOS tests 1:1), `HandsFreeWiringTest`, `src/lib/android-hands-free-guards.test.ts`.
- **Admin numbers dashboard (#567, c9be201a; staff console phase 3).** `admin/routes/numbers.tsx` (screen in `src/components/console/numbers/`) shows a 7, 30 or 90 day window with Refresh; every group is Connected, Not connected or Could not load, never 0. Groups: our database (migration `20261118100000`, `admin_numbers_own(integer)`, service role only, counts only), Sentry and PostHog under `numbers.read`; RevenueCat, the AI cost estimate, App Store and Google Play under the new `numbers.revenue` scope (owner only by default), enforced on the server so a group the caller may not see is never fetched. Results are cached 5 minutes per `group:window`; App Store has a 25 s budget and a 6 h cache; Sentry slugs are resolved to ids. Keys are in `docs/operations.md`. Not tested against real providers.
- **Admin numbers growth read (migration `20261127130000`).** `admin_numbers_growth(integer)` (service role only, aggregates only) supplies the previous window, stories, perfect %, by-course, reactivated and the per-day series; `admin_numbers_own` is re-created with the same keys but a 1-day window now means today since UTC midnight (not a rolling 24 hours), so today's series point is partial and marked so. Derived tiles (lessons per active learner) compare against a derived previous value, never a raw previous count.
- **Offline streak credit and review grading (#582, b953a0a7).** `sendReview` carries the schedule snapshot the grade was made against, and the server ignores a `superseded` result silently, so two tabs cannot lapse a card twice. A queued offline completion credits the day it was finished (at most 48 hours back) only if it is a first completion done a plausible time after the session began; replays never credit a past day, and the hourly anti-farming slot counts when the server receives the completion. Known gap: a lesson both started and finished offline credits the sync day.
- **Support notices and retention (#557, 10cdbebc).** A trigger on `support_messages` queues a row in `support_notify_queue` (RLS on, no anon or authenticated access) for a staff reply, one per conversation per 30 minutes; the queue row is written before the call out, so a down `pg_net` leaves it for the sweep (retry after 10 minutes, give up after 24 hours). `/api/internal/support-notify` (shared secret) sends the email through Resend (30 an hour, support only) and the push through the `send-push` Edge Function. The text is "You have a reply in Help" under "<first name> · Support team" or "Support team": never Miya, never message text, and an AI reply never notifies. `support_purge_old()` deletes solved conversations 12 months after `solved_at`; `staff_audit_log` is untouched. The owner digest counts each handed-over ticket once, at most every 15 minutes. iOS opens Help from a notification delegate; Android opens help/reply for type `support`. The privacy page describing the Help chat, the notices and the 12-month retention is done (#564). Open points (unverified on 2026-11-22: Vercel values and mailbox not read): `SUPPORT_NOTIFY_FROM` must be set, no real email or push has been received end to end, the email cap is not shared with other email paths, and a pending notice can hold later ones for up to 24 hours.
- **iOS redesign batch 3 (#539) and Help chat on iOS (#541).** The mini bar shows art, title with time left and play, while Next and Transcript live in the full player; the iOS raw-value baseline is 13 (was 54); the `onChoice` token has a contrast test. The iOS Help chat is Support milestone 4: human-only while `support_ai` is off, 2000 UTF-16 units, unsent text kept on device, immediate poll on return, stale-poll guard; push-tap routing waits for milestone 6. Neither was run on a simulator.
- **Android redesign batch 3 (#543, e9436afd).** Same shape as iOS: the mini bar shows art, title with minutes left and a gold play button, and Next, Transcript and Stop live in the expanded player. Library shell and its empty, failed and offline states use `DsEmptyState`; the Watch shelf, lesson Speak card with a fallback QuestionCard, This week, Why this mix and the road, the Practice and campaign chat chrome (multiline reply) and the Voices picker (inside system bars) are on the new look. The `onChoice` token is shared and pinned by `OnChoiceTest`; each row gives TalkBack one readout. Device checks of #534: unlock sheet fits at 360 dp, report dialog fits at font 2.0; AI consent buttons at font 2.0 and the TalkBack double readout are unconfirmed. The Android Help chat (#544, e9f80ef0, Support milestone 5) mirrors iOS: Settings Help row, human-only while `support_ai` is off, the `[[link]]` marker only on AI rows, polling under `repeatOnLifecycle` with refresh on resume, a send that survives leaving the screen, a kept draft; push-tap routing waits for milestone 6.
- **Web redesign batch 3 (#540, d5419a8d).** The shared `DsEmptyState` (hero variant) is the one empty and error card for League, Review, Season, Teams and the AI consent gate; the header chips and tab bar are on tokens; the landing page's "1,800+" lessons claim is pinned by a test (1,830 lessons: en 609, fr 611, es 610); the web design baseline is 44 (was 63).
- **Owner decisions of 2026-11-14 that shape the code** (full list in CHANGELOG, "Owner decisions"): only Royal (light and night) and Meadow exist, and Meadow stays light even when the device is in dark mode (the shipped Meadow night look was a bug, fixed in #547: the palette is removed at the source and the generators throw on any Meadow night); the support persona is Miya, the AI helper in the Help chat only, with staff shown as "first name · Support team"; the widget follows Meadow and the wide widget shows Alphonso and "Best" (built in #553: the shared snapshot carries `theme`, old snapshots read as Royal, it is published at launch, on every publish and on a theme change; not yet seen on a device); a 0-star Practice result says "Try again" in gold, and a campaign's next scene comes from the Practice hub v3 result screen ("Try for 3" / "Next scene"), not the in-call Continue button.
- **Design history first.** An audit found redesign batch duplicates (Build my path is Round 8 A0, the Library folder is round 6.1, the Practice call and Hector were designed in earlier rounds). Rule: check the design history before drawing a mock, and every design ships on web, iOS and Android. Redesign batch 1 (#514, 443b27c8; Settings #519) and batch 2 are merged on iOS (#520, #525, #527, #528, #530) and web (#522, #526); Android is merged too (#529, #531, #534), so the redesign is on all three platforms; build 65 (#535, ce0a5cfc) carries the iOS part. None has simulator or emulator shots (Limrun is out of credits); the owner checks on a device. Android is unverified for TalkBack double-announcing the quiz verdict, the unlock sheet at 360 dp and dialog scrolling at large font. Notes: the Practice call tokens `callGlass`, `callMint`, `callRecord`, `callDock` and `callEnd` are in `design/tokens.json` and the generated Swift and TypeScript; the 25 badge medallions are `public/badges` on web and image sets `Badge-<achievement id>` on iOS; the iOS poses are listed in `src/data/alphonso-figure-poses.json`; the weekly recap, pending-sync notice, update gate and offline finish exist on native only. Art is in the owner's SocialMedia workstation, `alphonso-art` folder. The Help chat mocks were approved as drawn; the web Help chat is #524 and the staff inbox is milestone 3 (#532, migration `20261117100200`, deployed; see Support inbox). Data caveats: the skills chart has no data for learners whose lessons all predate 2026-11-07 (`skill_days` has no backfill; #537 gives the chart an honest empty state). The words tile counts words from completed lessons ("words learned", #537), no longer retired saved words.

## Admin console: the reason is checked in SQL

Every sensitive staff action carries a reason, and the database enforces it, not only the TypeScript (`validateReason` in the server function is the first check, not the only one). The `staff_*` functions (migrations `20261113100000_staff_console.sql`, `20261117100200`, `20261127100000` to `20261127180000`) are SECURITY DEFINER with `search_path = ''`, EXECUTE granted to `service_role` only, and take the verified actor and role as arguments (`p_actor`, `p_role`). Each one rejects a reason that is null or outside 3 to 500 characters (`ERRCODE 22023`; the support, staff, settings, reports and podcast screens use `staff_support_*`, `staff_add_member`, `staff_set_setting`, `staff_report_reason` and `staff_podcast_reason`) and then does the change and writes its `staff_audit_log` row through `staff_record` in the same transaction, so a change cannot exist without its audit row. `staff_audit_log` is append-only (`staff_audit_log_append_only`). Exceptions are stated in the function: a support person moving their own ticket needs no reason, moving someone else's does (`staff_support_assign`); `staff_assert_may_restrict` refuses restricting an owner and lets only an owner restrict another staff member. The 11 console screens are listed under "Podcast admin deployment" above.

## Supabase custom domain and the pinned storage key (#702, 2026-11-22)

Web, admin and the native apps talk to Supabase through **https://api.learnwithalphonso.com** (the Custom Domain add-on); the learner site is https://learnwithalphonso.com and the admin https://admin.learnwithalphonso.com. The web URL is still env-driven (`SUPABASE_URL` / `VITE_SUPABASE_URL`, baked at build for `VITE_*`); iOS `AppConfig.supabaseURL` and Android `SUPABASE_URL` are hardcoded to the custom domain, and the apps' API base is `https://learnwithalphonso.com`. The legacy project host `https://qhcjpfbxfcltjbiuknyt.supabase.co` stays allowed in the CSP (`LEGACY_SUPABASE_ORIGIN` in `src/lib/security-policy.ts`) because stored public storage URLs (`vocab_images.url`, 1,421 rows) and older builds still name it; the vocab-image policies on all three platforms accept both hosts. Deep-link and referral parsers accept both site hosts and reject lookalikes.

**The browser session key is pinned.** supabase-js derives its default localStorage key from the first label of the URL host (`sb-<label>-auth-token`), so moving to `api.learnwithalphonso.com` would have changed it to `sb-api-auth-token` and signed out every learner. `src/integrations/supabase/auth-storage-key.ts` therefore exports `AUTH_STORAGE_KEY = "sb-qhcjpfbxfcltjbiuknyt-auth-token"` (the key the old host produced), passed as `auth.storageKey` in `src/integrations/supabase/client.ts:58` for web and admin. `auth-storage-key.test.ts` pins the literal, proves the installed supabase-js derives it from the old host and the trap from the new one, and fails if any session-persisting client in `src/` or `admin/` lacks the pin. Never change the string without a migration that copies the stored session. Native apps do not use supabase-js: iOS keeps the session in the Keychain (service `com.obsidianmedia.learnwithalphonso.session`, account `supabase-session`) and Android in EncryptedSharedPreferences (`alphonso.session`, key `session`, PKCE key `pendingPkce`), none derived from the URL, and the same test guards those names. The pin only protects a learner who stays on the same origin; moving from the old web host to the new one is a one-time sign-in because localStorage is per origin.

## Web desktop layout, Hector voice and answer checking (#709 to #717, 2026-11-23 to 2026-11-25)

- **Desktop layout (#715, 3ecaa1f3; owner picked "Option A: sidebar app").** Under 768px the phone layout is unchanged (a 430px column, bottom tab bar). `src/lib/use-viewport-tier.ts` defines the tiers: 768 to 1023 an icon rail and one wide column with the stats as a strip; 1024 to 1279 an icon rail, the main column and a 280px panel; 1280 and up a labelled rail, a 720px main column and a 336px panel, centred (capped near 1400px). `AppShell.tsx` renders the rail; the right panel is lazy-loaded and mounts only on desktop (`src/components/shell/DesktopPanel.tsx`, `PanelCards.tsx`, `ShellStats.tsx`). What each route shows is one table, `src/components/shell/panel-config.ts` (`STANDARD_PANEL` for Learn, Library (plus Now playing) and Practice; League without the league card; Hector brings its own panel; Profile has the standard panel, `PROFILE_PANEL`, owner decision "yes"). Focus mode (`LessonFrame`, `LessonScreen`) is a centred column of about 640px with no rails from 768px. Legal pages, first run, auth, welcome, complete-profile and the paywall got width fixes. Web only; covered by `AppShell.desktop.test.tsx` and `use-viewport-tier.test.tsx`; no real desktop-browser pass is recorded.
- **Hector always speaks (#716, 4e940972).** One persistent `HTMLAudioElement` (`src/lib/voice-playback.ts`), unlocked by a silent clip on the first tap, is reused for the greeting and every reply (Hector, Practice, campaigns, call recap, model speech, story narration, Say it right); `onended`, `onerror`, `onpause` and `onstalled` all settle, so `speaking` cannot stick. A refused `play()` falls back to the device voice (speechSynthesis) and a visible "Tap to hear Hector" button (`src/lib/voice-reply.ts`), and emits the web-only `voice_playback_failed` event (kept outside the shared three-platform event list). `/api/hector-respond` answers 200 with text and correction and `audio_base64: ""` when the speech failed, timed out or was oversized, and the quota is not wasted. iOS Safari: one shared `AudioContext` (`src/lib/shared-audio-context.ts`), suspended before a reply plays; `MediaRecorder` falls back to `audio/mp4`; mic errors are reported by cause (`src/lib/mic-errors.ts`); a mic revoked or a page hidden mid hold-to-talk ends the press with a message.
- **Faster replies (#717, 236cb8f1).** `/api/stt`, `/api/tts` and `/api/call-recap` log `[ai-timing]` and send `Server-Timing` like hector-respond. `/api/hector-respond` parses the body while the entitlement lookup is in flight and loads Hector's memory while the quota unit is spent (decisions stay in order; quota is not overlapped with entitlement). A request with `split_tts: true` (web only) gets text, correction and `tts_token` immediately with `audio_base64: ""`; the browser then fetches sentence-sized parts from `POST /api/tts?turn=<token>&part=<n>` (`splitReplyForSpeech`, `src/lib/speech-chunks.ts`). The token is an HMAC-SHA256 over `hector-turn:v1|userId|sha256(text)|expiry` keyed by `LESSON_SESSION_SECRET` (2 minutes; `src/lib/hector-turn-token.server.ts`); a turn request skips the quota charge, never touches the shared speech cache, and each (token, part) may be used twice, counted in `hector_turn_token_uses` (third use 429). Native does not send the flag and gets inline audio. No before/after latency numbers exist yet.
- **Stricter checking of written answers (#709, 02aa9e9a; #714, 6a2c881f).** The AI second opinion in `src/lib/translation-grader.server.ts` (and its byte-identical Deno twin `supabase/functions/_shared/translation-grader.ts`; `translation-grader-parity.test.ts` fails if the marked block drifts) no longer decides with "be generous about wording". The model lists every `elements` the task needs and which are `missing`; `decideVerdict` computes `correct` in code (nothing missing, nothing extra, no grammar errors) and the model's own boolean can only make the verdict stricter. The real course language is passed in (the level is not: the prompt takes nothing else from the call site, `translation-grader.server.ts:543`). A spelling slip is a typo only when it has 5+ letters, is not itself a different real word and is reachable from an accepted word by one inserted or deleted letter, a neighbour swap or one consonant confusion (two slips for 8+ letter words); vowel substitutions never count. Spelling remarks are trusted only for an answer that is otherwise exactly an accepted one. `scripts/translation-grader-regression.json` and `scripts/check-translation-grader.ts` replay it against a real model. Known residual: a distance-1 pair of real words (world/word, though/through, cavos/cabos) still passes if the model itself labels it a spelling slip; closing it needs a per-language word list (open item). Unchanged: the 20 s timeout (`translation-grader.server.ts:565`, `_shared/translation-grader.ts:588`) and every null-on-failure path (null still means no opinion, never wrong).
- **Pro plans on the web paywall (#713, e0a274f4).** `/api/pro-offering` accepts `REVENUECAT_PROJECT_ID` with or without the `proj` prefix (`src/lib/revenuecat-project-id.ts`), finds the products by RevenueCat product id or store identifier, follows `next_page` of the v2 product list and logs a reason code per failing step; the 503 body carries `reason`.
- **Build 72 feedback and design picks (#710, #711; build 73 is #712).** iOS Library receives every course's published podcast folders (the EN/FR/ES switch works); the podcast mini bar has a Close button; the player machine disarms an interruption's resume on any non-resumable pause (the "podcast starts by itself" root cause was NOT reproduced, so this is a safeguard); Say the picture excludes the `action` category and the shared deny list `shared/say-the-picture-deny.json` (the export bakes `category` and `picturable` into `vocab-images.json`; pool sizes en 462 to 328, fr 478 to 404, es 473 to 386 are as reported by the PR, not recomputed here). #711: a launch screen in the brand colour and icon on web, iOS and Android; Library All gets a Podcasts rail (Continue, Podcasts, Watch, Stories) and a compact "EN" language chip; linear story covers read `<course>/<slug>/cover.jpg` from the public `story-art` bucket when that object exists (`src/lib/story-cover-probe.ts`), else the gradient; Say the picture and Say it right have new practice art; the Quick practice re-ask carries a "Practice, not scored" tag.

## Learning path v2, goal variants and Rehearsals (#752 to #763, 2026-11-26)

- **Learning path v2 (#752, #753).** `planPath` (`src/lib/path-plan.ts`) gives every learner a suggested path and, when the learner has weak spots, a weak-spots item plus one refresher lesson; data is gathered in `src/lib/learning-path.server.ts`. Weak spots read review items due (per course), `tutor_memory` mistakes (per course) and `weakness_events`. Known gap: the `weakness_events` read is English-only in the builder although the table has had a `course` column since migration `20261128210000`.
- **Goal-flavoured questions (#754, #757 to #761; migration `20261129090000`).** A question may carry `goalVariants` from `src/data/goal-variants/{en,fr,es}.json` (A1 and A2, 60 questions per course). Ids, types, counts and order never change; each answer carries `variantGoal`; grading accepts the base question or that one version (`_shared/answer-correctness.ts`, the Swift Kit, the Android core, fixture `tests/fixtures/grading-parity.json`). The Edge Functions read `questions.goal_variants`, filled by the deploy job's seed step.
- **Rehearsals (#755, #756, #762, #763; migrations `20261129100000`, `20261129110000`; off).** Rules in `src/lib/rehearsal-rules.ts`, plan and prompt in `rehearsal-prompt.ts` and `rehearsal-brief.ts`, API `/api/rehearsal` (create, adjust, cancel, delete, outcome), the path item in `rehearsal-path.ts`, run memory in `rehearsal-run-memory.ts` and the SQL function `finish_rehearsal_recap`. The whole feature is behind `REHEARSALS_ENABLED` (`src/lib/rehearsals-flag.ts`), also exposed to native as `features.rehearsals`. Data handling is in docs/privacy-and-data.md.

## Rehearsals v3 and the notification foundation (#791 to #811, 2026-11-29)

- **Several active rehearsals (#794 server, #796 iPhone, #801 web, #799 Android; migration `20261204100000`).** A learner may hold several ACTIVE rehearsals in one course: Pro up to `MAX_ACTIVE_PRO` (3), everyone else 1 (`MAX_ACTIVE_FREE`), both in `src/lib/rehearsal-rules.ts`; `canCreateRehearsal(pro, freeUsed, activeCount)` decides and `maxActiveFor` gives the cap passed to the database. The unique index `rehearsals_one_active_idx` is gone (replaced by the plain `rehearsals_active_idx`); `create_rehearsal` now takes `_max_active integer DEFAULT 1`, takes a per-learner advisory lock and counts the learner's active rows in the course, so two simultaneous creates cannot both pass. Over the cap it raises `rehearsal_active_limit` with SQLSTATE 23505, which `/api/rehearsal` maps to 409 (`limit_reached` for Pro at its cap, otherwise `active_exists`). The free rule is unchanged (the `rehearsal_free_used` marker is taken in the same transaction and rolls back with a refused create); a 402 now carries `reason` (`free_used` or `pro_needed`). `GET /api/rehearsal` returns `actives` (already in display order; clients never re-sort) and `maxActivePro`, and still returns the first active's single-rehearsal fields for older builds. The three clients list every active rehearsal. The local reminder plan is `src/lib/rehearsal-reminder-plan.ts`, the reference for the Swift and Kotlin planners (shared fixtures `tests/fixtures/rehearsal-reminder-*.json`). The feature is still behind `REHEARSALS_ENABLED`.
- **Notification preferences and planner (#795; migration `20261204110000`).** `notification_prefs` (one row per learner who changed a setting; no row means the defaults: streak, practice, recap and friends on; rehearsal and hearts off; study reminder at 18:00, 08:00 to 21:00 in 15-minute steps), `notification_log` (one row per server push actually sent: type and local day, no text; server only) and `notification_local_plan` (how many local notifications the phone says it planned for today and tomorrow). The apps use `get_my_notification_prefs`, `set_my_notification_prefs(_patch)` and `report_local_plan(_days)`; the daily `pg_cron` job `notification-log-prune` (03:41) deletes rows older than 14 days. The policy is `src/lib/notification-policy.ts` (`POLICY`: quiet hours 21:30 to 08:00 local, at most 2 notifications a local day) and `src/lib/notification-prefs.ts`; the Swift Kit copy runs the same fixtures (`tests/fixtures/notification-*.json`).
- **Notification settings (#797 web, #798 iPhone).** The web Profile settings has a Notifications section (`NotificationsSetting.tsx`: a switch per kind, the study time, a note that quiet hours are 9:30 pm to 8 am; it says the website sends no reminders). On iPhone `NotificationScheduler` plans one local daily set from the preferences, the OS permission and the learner's progress, and reports its count through `report_local_plan`. Android (#802) has the same: Settings > Notifications (`ui/settings/NotificationsSection.kt`, without the rehearsal row) and `app.notifications.ReminderHooks`, which gathers the inputs and has a scheduler make the pending `np-` notifications (WorkManager) match core's `NotificationPolicy.plan` exactly; the four fixed-id reminders of earlier builds are cancelled once. Android's planner passes no rehearsals yet (`rehearsals = emptyList()` in `Reminders.kt`), so no Android rehearsal reminder is planned.
- **One gate for server pushes (#803; migration `20261204120000`; SHIPPED OFF).** Every server push passes `supabase/functions/_shared/notification-push.ts` (used by `send-push`, the support notifier and `complete-lesson`'s overtake push). The switch is a database row, `notification_gate_settings.enabled` (default false; `set_notification_gate_enabled(boolean)`, service role). While it is off, `send-push` behaves as before and the gift and duel triggers enqueue nothing. When on, `notification_admit` (SQL twin of `admit()` in `notification-policy.ts`, same fixture `tests/fixtures/notification-gate-cases.json`) decides send, defer or drop; `notification_reserve` / `notification_release` log a send in one locked transaction; `notification_outbox` holds pushes that wait (gift, duel, nudge, product; copy keys and small ids only, no text or names); the 5-minute `pg_cron` job `notification-outbox-drain` hands due rows to `send-push` (expiry and clean-up run even while the switch is off). A broken gate fails closed except for support replies (`product`).
- **One rule for the rehearsal reminder (#809).** `src/lib/notification-policy.ts` no longer re-implements the rehearsal rules: `plan()` calls `planRehearsalReminders` in `src/lib/rehearsal-reminder-plan.ts`, and the Swift and Kotlin ports follow the shared fixtures (`tests/fixtures/rehearsal-reminder-cases.json`, `notification-policy-cases.json`, `rehearsal-reminder-copy.json`; a test runs every planner case through `plan()` on all three platforms). The rules: at most one rehearsal reminder a day, about the NEAREST dated event that still has something to remind about (chosen by date each day, so the next event takes over the day after the first one's day; an event with every stage done only wins on its own day, for the warm-up); a window of 7 local days (today to today + 6) and no earlier than 7 days before the event; not on the learner's rest day, except the event day itself; not today once the learner practised for it today; nothing after the event. It competes for the day's one study slot (rank 1 for an event today or tomorrow, 3 for 2 to 7 days away; streak is rank 2, practice 4), under the shared cap of 2 a day and quiet hours 21:30 to 08:00. The French rehearsal copy now carries its own possessive per kind.
- **Ask in context (#805 iPhone, #810 Android; since #859 only a fallback for "Not now" on the first-launch screen).** Cards ask for a kind of notification where it makes sense, beside the older lesson-complete streak card: hearts (in the out-of-hearts sheet or screen) and friends (on the Friends screen, once the learner has made a first friend action: add, nudge or gift; on iPhone a third card, for rehearsals, came with #811). The decision is `NotificationCardPolicy.decide` (Swift Kit and Kotlin core). It hides the card while anything is unknown (permission, preferences, or whether the learner is Pro), for a Pro learner on the hearts card, when the kind's switch is already on and the permission is granted, after 2 "Not now" taps, and for 3 days after the last one. When the system has said no it offers "Open Settings" instead of asking again. History is kept per account (`lwa.notification-card.<userId>.<kind>.*`), so a second account on a shared phone never inherits a "Not now". Accepting sets the switch (kept even if the system dialog is refused), shows the system dialog only if the permission is still undetermined at that moment, and plans again. On Android a refused dialog counts as one "Not now" (`NotificationCardFlow`); a dialog that could not be shown does not. The screens never ask by themselves.
- **iPhone rehearsal reminder (#811).** The iPhone feeds the shared planner (`RehearsalReminder.swift` in the Kit): `RehearsalReminderFeed` turns the loaded rehearsals into the policy's inputs in the server's order (the policy, not the feed, picks the nearest by date), the words come from the reviewed table `rehearsal-reminder-copy.json` (a byte copy of `tests/fixtures/rehearsal-reminder-copy.json`; event kind only, never the learner's text), and a tap on the reminder opens that rehearsal's plan by id, or the Rehearse list if it is no longer active (`RehearsalReminderTap`; the Learn tab handles it once Rehearsals are known to be on). Unknown is not none: `RehearsalReminderHold.decide` keeps the reminders already pending while the feature check or the rehearsals have not loaded (or a read failed), for at most 24 hours since everything was last known, and cancels them at once when Rehearsals are switched off. The switch is a "Rehearsal reminders" row in iPhone Settings (default off) and a third in-context card ("Remind me", `NotificationCardKind.rehearsal`) on a rehearsal's plan screen once the event date is today or ahead; the Rehearse list and launch never ask. Android has hearts and friends cards only and no rehearsal reminder yet (`Reminders.kt` still plans with `rehearsals = emptyList()`).
- **Push taps (#806 iPhone; Android pending in #812).** On iPhone `AppDelegate` hands a tapped server push to the Kit's `pushTapRoute`, which follows `NotificationPolicy.tapDestination` and `tests/fixtures/notification-tap-cases.json`; `PushTapRouter` holds the route until a learner is signed in and no first-run cover is up, and drops it after 60 seconds or when the account changes; since #811 it also routes a rehearsal reminder's tap (`rehearsal:<id>`, `rehearsals`). Details are in docs/ios-notes.md. Android still opens the app only for a support reply (#812 is open).
- **Trial reminder sweep (#791).** A 401 from RevenueCat stops the sweep with status `auth-failed` and one count-only ops event, marking nobody. Any other failure of one learner's read (including 403, 404, 422, a malformed body) marks that learner checked so the same failures are not re-read every sweep; a 429 stops unmarked, three 5xx in a row stop and mark those learners, and no send starts past the 18 s budget. Still off unless `TRIAL_REMINDER_ENABLED` is exactly `true`.

## Journeys, rehearsals v4 (#820 to #845, 2026-11-30)

A journey is a hand-written list of 4 to 8 steps (rehearsals, plus lesson steps) planned against one real date, for example "Moving to Québec" or "New job in Spain". It ships OFF behind two switches (see "Switches" below and docs/ENV-SETUP.md). Data handling is in docs/privacy-and-data.md, grants in docs/database-privileges.md, the owner steps before switching it on in docs/operations.md.

- **Templates are code, not rows (#824; `src/data/journeys/`, format and rules in `src/lib/journey-templates.ts`).** A learner's journey holds only a template id, so a content fix is a deploy. `quebec-move.ts` (course `fr`, variety `fr-CA`) and `spain-job.ts` (course `es`, variety `es-ES`) are the registry (`journeys.ts`); `test-journey.ts` is a test placeholder outside it. `validateTemplate` runs over every template in the tests: step keys are stable for ever (a retired step is marked `retired`, never reused), no string over 200 characters, and `status: "approved"` needs a recorded review. Both journeys are `approved` with an AI panel review recorded (#853: `review: { kind: "ai-panel", report: "docs/content-review/journeys-notification-ai-panel.md", date: "2026-11-30" }`), so they are "AI-reviewed", never native-reviewed. `servedTemplates` gives a learner only approved templates with a recognised review and gives a preview account the drafts too. English has none.
- **Review and variety (#827, #829).** A review is a named native reviewer with a date, or an AI panel report (`review: { kind: "ai-panel", report, date }`, the report a markdown file under `docs/`, checked by `aiPanelReportProblems`). The label is "AI-reviewed" for the panel, never "native-reviewed" (`journeyReviewLabel`). `scripts/content-panel/run.ts --journeys` runs the panel in the journey's own variety (`src/lib/content-review/variety.ts`). `src/lib/journey-advice-guard.ts` rejects any template string that states a rule or fact (FR, ES and EN patterns), so a step practises asking and saying and never advises. The workflow is in docs/CONTENT-PLAYBOOK.md.
- **Switches (`src/lib/journeys-flag.ts`).** `journeysEnabledFor(db, userId)` is true only when rehearsals are on for the account (`rehearsalsEnabledFor`: `REHEARSALS_ENABLED` and no `rehearsals_off` row for the account; a failed read is off) AND (`JOURNEYS_ENABLED` is exactly `true` OR the account is listed in `JOURNEYS_PREVIEW_USER_IDS`). `/api/app-config` reports it as `features.journeys` (false for an anonymous caller; private and no-store when signed in). Drafts reach preview accounts only, so with the global switch on and both journeys still drafts a learner sees nothing.
- **Tables and functions (#822, #834; migrations `20261205100000_journeys.sql`, `20261205110000_journey_shares.sql`).** `journeys` (one row per started journey; the partial unique index `journeys_one_active_idx` allows ONE active journey per learner across courses; `anchor_date` null means "not sure yet"; at most 8 `skipped_steps`), `journey_free_used` (the "first step free, ever" marker, no foreign key to a journey or rehearsal, so deleting a journey never gives the free step back; separate from `rehearsal_free_used`) and `journey_shares` (below). `rehearsals` gains `journey_id` and `journey_step`, both null or both set (a CHECK), with at most one ACTIVE row per step (`rehearsals_journey_step_active_idx`). Server-only functions: `create_journey`, `start_journey_step`, `set_journey_date`, `skip_journey_step`, `end_journey`, `delete_journey`.
- **The cap predicate and the close exemption (#822).** A journey step is an ordinary rehearsal that sits OUTSIDE the cap of 3: `create_rehearsal` keeps its 9-argument signature and its count gains `AND r.journey_id IS NULL` (`countsAgainstCap` in `rehearsals.server.ts` is the TypeScript twin; the two must agree). `start_journey_step` takes the same per-learner advisory lock but never checks the cap; it refuses a second journey rehearsal that has fewer than three stages done (`unfinished_step`). `close_stale_rehearsals` never closes a journey row until its three non-hard-mode stages are done; after that the ordinary 7-day (dated) and 30-day (undated) rules apply. A journey step is never the "first active" rehearsal: `actives` lists ordinary rows first, then journey rows, and the learning path's pinned rehearsal ignores journey rows.
- **Rules and the plan (#821, #823; `src/lib/journey-rules.ts`, `journey-plan.ts`).** `canStartJourneyStep(pro, freeStepUsed, position)`: Pro always; a free learner only step 1, once ever (`journey_free_used`); an unknown Pro state is a retry, never free. Order rule: only the first non-retired step that is neither done nor skipped can start (`step_not_next` otherwise; a skip moves it along). A step's status is derived from its rehearsals (`deriveStepStatus`: done when any row has all three stages done or a closed row has a real outcome), never stored. The real date must be today to 540 days ahead. The plan is a pure function of the learner's own today, the date and the steps: practice starts 7 days before a step's event date, steps with too little time are compressed 2 days apart from today, and `due` is guidance, never a lock. The server computes it on every read and the apps display it. Shared fixtures for Swift and Kotlin: `tests/fixtures/journey-{api,copy,plan-cases,step-cases,share-cases}.json`.
- **API (#826; `src/routes/api/journey.ts`, `src/lib/journeys.server.ts`).** `GET /api/journey?course=` returns `JourneyState` (`enabled`, `pro` true, false or null, `otherCourseJourney`, `available`, `journey`); a read that cannot be answered is 503 `retry` with no `journey` key (unknown is never "none"). `POST /api/journey { action }`: `start`, `set_date`, `start_step`, `skip`, `unskip`, `end`, `delete`, `share_create`, `share_revoke`. `start`, `set_date`, `start_step` and `share_create` need journeys on for the account (404 `not_enabled`); the other five always work, so a learner can always tidy or delete their own data. 402 carries `reason` `journey_pro` or `journey_free_used`; 409 is `journey_exists`, `step_not_next`, `step_already_open` or `unfinished_step`. A draft is startable only by a preview account, `start_step` included. No AI call is made here (a step's brief is hand-written), so there is no consent or quota gate beyond the session check. A step's rehearsal course comes from the journey row, never from the request.
- **Rehearsal routes (#825; `src/routes/api/rehearsal.ts`).** A journey step comes back with a `journey` object (id, step key, position, total, title, `defaultVoice`); an ordinary row's JSON is byte-for-byte what v3 served. Adjusting a step answers 409 `journey_owned`; a date-only adjust and the "moved" outcome answer 409 `journey_dated` (the date belongs to the journey, and the apps open its date sheet). A request without `?v=4` (a build that does not know journeys) is never handed journey rows in `actives`.
- **Voices (#828).** The catalogue has no Québec French voice, so a Québec journey uses the learner's normal French voice and no copy claims a Québec accent. A Spain journey sets `voiceHint.accent`, which the Rehearse list resolves to `defaultVoice`; it is used for Alphonso only, and only when the learner has chosen no voice (`journeyVoice` in `journey-voice-pick.ts`, ported to Swift and Kotlin). Hector's Pro voice is never picked for anyone.
- **Shared summary (#834; `src/lib/journey-share.ts`, `journey-share.server.ts`).** `share_create` makes a 32-byte base64url token, stores only its SHA-256 and returns `{ url: <origin>/j/<token>, expiresAt }`, the only response that ever holds the token. One live link per journey (a new one replaces the old), 30 days fixed, a label of 0 to 24 characters (checked against the blocked-term list, fail closed) and three toggles (stages, phrases, dates; dates default off). `readSharedJourney` calls `read_journey_share(hash)`, which returns counts and flags only and the same null for a malformed, unknown, expired, revoked or ended-journey token; the view is built field by field from those counts plus the template's own text, never from anything the learner said. `readSharedJourney` itself does not consult the switches; the page does (below). The web has the share controls (#846: `ShareSheet.tsx`, opened from `JourneyHome`, calls `share_create` and `share_revoke` through `journey-api.ts`; the link is shown once, in that sheet's state only). The public page `GET /j/<token>` (`src/routes/j.$token.tsx`, `src/lib/journey-public.server.ts`) is a server-only handler with no React shell: a finished HTML document with `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`, no cookie and a CSP that allows no script, font or image; `/j/` is in `NEVER_CRAWLED` (`src/lib/seo.ts`) and the app link files list only `/invite` and `/r`, so the app never claims it. It answers only while `journeysInUse()` is true (`REHEARSALS_ENABLED` is `true` AND (`JOURNEYS_ENABLED` is `true` OR `JOURNEYS_PREVIEW_USER_IDS` lists anyone)); otherwise it gives the same 404 as any dead link without touching the database, so turning journeys off also takes every link down. It is a global check, not per account (the page has no account). A malformed token is turned away before the database; a database that cannot answer is 503 with `Retry-After`; a per-instance limiter (`public-read-limit.ts`, 60 requests a minute per address, held in memory) is only a brake, and the shared limit is the owner's firewall rule. All three platforms have a share sheet: web (`ShareSheet.tsx`), iPhone (#850: `JourneyShare.swift` in the Kit, `JourneyShareSheet.swift`, opened from `JourneyViews.swift`) and Android (#852: `JourneyShareSheet.kt`, opened from `JourneySheets.kt`). `GET /api/journey` returns `journey.sharePhrases` (the phrases the page would list with phrases on, computed by `sharePhrasesOf` with the same `buildShareView` the public page uses, so the apps' preview cannot drift; the app applies the learner's phrases switch itself; an older server without the field means no phrases). The link is shown once and kept nowhere: on iPhone Copy writes it to the pasteboard `localOnly` with a 2-minute expiry; on Android the sheet window is secure (no screenshot, blank recents card) while the address shows, the clip is marked sensitive and is cleared after two minutes and when the sheet closes.
- **Export and deletion (#844).** `journeys` and `journey_free_used` are in the account export, `journey_shares` without its token hash. Every table cascades from `auth.users`, and `delete_journey` removes the journey's rehearsals, runs, `rehearsal:<id>` outcome lines and shares. Pinned by `src/lib/journeys-account-deletion.test.ts`.
- **Usage counts (`src/lib/journey-usage.server.ts`).** Counts-only `ops_events` rows (an event name and one closed-list label; no account id, token, step key or text): `journey_started`, `journey_ended`, `journey_date`, `journey_step_started`, `journey_step_finished` (#849: counted by `/api/call-recap` for the run that completes a step's third non-hard-mode stage, via `journey-step-usage.server.ts`; hard-mode and repeated runs count nothing), `journey_paywall` and `journey_share` (`created`, `revoked`, `viewed`). There is no `expired_viewed`: the public read answers every dead link identically, so an expired one cannot be told apart (removed in #849), and a test requires every declared event to have an emitter.
- **Clients.** Web (#831, #835, #837, #845): `journey-api.ts` and `use-journey.ts` (the browser client), the `/journey` route (`JourneyScreen`, `JourneyHome`, pick, date sheet, step preview), the "Your journey" card on Learn (`JourneyCard`; "Not now" is remembered per account and course, 14 days, twice at most) and journey steps inside Rehearsals (banner, change date, a journey section on the Rehearse list, the journey paywall), loaded lazily through `journey-lazy.tsx` so a learner with journeys off downloads none of it. Phones: iPhone models (#830), screens (#839: `JourneyScreens.swift` in the Kit holds every decision, `JourneyViews.swift` lays them out; also reached from the journey block on the Rehearse list in `RehearsalViews.swift`) and the Learn card, situations strip and "Helps with" chip (#838: `JourneyLearn.swift` in the Kit, `JourneyLearnViews.swift`; a tap sets `journeyRoute` in `LessonBrowserView.swift`, which opens the journey screens in a sheet). Android models (#832), the Learn card (#842, `JourneyLearn.kt`, wired into `LearnScreen.kt`) and the journey screens (#843: `ui/journey/`, the `Routes.JOURNEY` destination in `RootScreen.kt`, which the Learn card and the rehearsal screens open). Every client fetches and draws nothing unless `features.journeys` is true, and treats an unknown Pro state as neither free nor Pro.

## UI/UX batch, night mode and the first-launch ask (#857 to #902, 2026-11-30 to 2026-12-03)

Sources are the PR bodies, checked against the code at 090e954d. Swift and Compose changes compile in CI only; no real-device or Limrun pass is recorded for the native night looks.

- **Night mode on every screen (#879, #881, #889, #899, #900; owner: "lesson should follow the theme and go dark also", then "yes" for first run, then "everything follows the theme, night included").** The `.ds-light` pin (web), `.lessonLightScope()` (iOS) and `LessonLightScope` (Android) are gone from the lesson, first run, the path, Practice, the pre-call sheet, the Hector upsell and the signed-out web pages (sign-in, sign-up, reset password). Meadow has no night, so a Meadow learner sees the same screens as before. `NightSurfaces.test.tsx` has a repo-wide guard that no component or route uses `ds-light` (comments stripped, allowlist empty); the `.ds-light` CSS rule itself stays in the generated tokens, pinned by `design-system-sync.test.ts`, with no screen using it. The room painting is dimmed in night (CSS filter on web via `--lesson-room-filter`, `colorMultiply` plus saturation on iOS, `NIGHT_ROOM_MATRIX` on Android) and the figure gets a faint rim light (`--lesson-rim`; a blurred halo on Android 12 and up). The desktop Hector paywall room (#891) stays the light cream library by owner choice (option A).
- **Two outline roles, `line` and `edge` (#881; `design/tokens.json`, generated into `src/styles/ds-tokens.generated.css` as `--c-edge` and `src/design/tokens.generated.ts`; Tailwind `border-ds-edge`, `ds.edge` on iOS and Android).** `edge` is the 2px outline of answers, word tiles, sentence slots, step cards, practice and path cards and sheets. It equals `line` in Royal light and Meadow, and is `#6672AC` in Royal night (3.6:1 on the card; `line` there is 1.4:1). `line` stays for progress tracks, dots and row dividers. `ds-contrast.test.ts` checks the contrast pairs for Royal night, including that `line` alone would fail. The same PR lightened Royal night `inkFaint` (`#6B7096` to `#8286AB`, it failed 4.5:1), which affects every night screen that uses `ink-faint`; placeholders in answer fields use `ink-soft`. Known leftover: the header comment in `ds-tokens.generated.css` (from `src/lib/design-system-export.ts`) still says "Lessons stay light in night mode", which is no longer true.
- **Pro is a three-state read everywhere (#866, #883, #892, #893).** Pro, free, and not read yet. While it is unread the Hector tab shows "Checking your Pro status", the Practice and Profile upsells and locks wait, "Welcome to Pro" follows a known-free to Pro change only, and hearts are neither shown, charged nor walled. Web: `src/lib/lesson-hearts.ts` (`hudHeartsFor`, `chargesHeart`): a heart is charged only for `state === "free"`; the pill shows the count for free, the infinity sign for Pro and nothing (an `aria-hidden` placeholder) while loading or on error. Android `EntitlementStore.refresh` keeps the last known value when a read fails (it used to write `isPro = false`). While unread, the apps retry with a growing pause (2 s, 4 s, capped at 30 s) and at once when the network returns; a retry repeats the RevenueCat login (`retryIfUnknown()`), never a bare read, because a failed login leaves an anonymous identity that would answer "free" for a paying learner. A retry never starts beside a login in flight, and a login queued before a sign-out is dropped. iOS with no RevenueCat key resolves to known-free. Guard: `src/lib/pro-status-loading-guards.test.ts` and the native source guards.
- **Settings: Manage subscription and Restore purchases (#867).** iPhone and Android Settings have Restore Purchases for everyone and Manage Subscription for a known Pro learner (iPhone follows the Kit route: the website subscription's page, otherwise Apple's sheet; Android opens Play subscriptions). An empty restore says "No purchases to restore" on both. Web has no such row in Settings; a web or iPhone subscription is managed from the Hector menu and paywall. Guard: `settings-subscription-guards.test.ts`.
- **Tap to talk and hands-free on every voice screen (#868, #890, #894, #896; owner: "yes and also we should add hands free option too").** Every talk button is hold to talk OR tap to start and tap to stop: a press released within 0.3 s latches the recording, the next tap or a real hold's release sends it, an OS-cancelled press always ends the turn, and a forgotten tap recording sends itself after 60 s (`TALK_MAX_RECORD_MS`). Words and rules: `src/lib/talk-input.ts`, Kit `TalkInput.swift` and `TalkLatch.swift`, core `TalkInput.kt` and `TalkLatch.kt`, kept identical by `talk-input-parity.test.ts`. Calls (Practice, campaigns, Hector, Rehearsal) already had hands-free, stored per device as `handsFree.preferred.v1`. The one-shot screens (Say it right, Say the picture, the lesson speaking card, the phrasebook) share ONE separate setting, `handsFree.oneShot.v1`, shown as a switch on each screen and behind the same once-per-device safety note: off by default, half-duplex (the word is said first, the mic opens when it ends), a turn ends 1.2 s after you stop, then the next word arrives by itself after 2 seconds (`AUTO_ADVANCE_MS`; Reduce Motion waits for Next; no countdown while the web tab is hidden), the phrasebook loops back to the first phrase and says so, the lesson card never auto-checks, nothing is marked wrong and no heart is charged on silence or a refused mic. Web shows the switch only where the browser can do hands-free. Code: `use-one-shot-hands-free.ts`, `OneShotHandsFree.tsx`, Kit `OneShotHandsFree.swift`, core `OneShotHandsFree.kt`; words in `tests/fixtures/one-shot-hands-free-copy.json` with `one-shot-hands-free-parity.test.ts`.
- **First-launch notification ask (#859; owner: "we should do allow notification in a way that when user start the app for the first time it should ask them not when they open a specific feature").** This deliberately reverses #349's in-context-only ask. iPhone and Android show a one-time explanation screen as the last onboarding step ("Want a nudge when it matters?": streak reminder, rehearsal and journey dates, friend nudges; Allow or Not now). Logic: Kit `FirstLaunchNotificationAsk.swift`, core `FirstLaunchNotificationAsk.kt`, screens `FirstLaunchNotificationView.swift` and `ui/onboarding/FirstLaunchNotificationScreen.kt`. It is shown at most once per account, never to someone already granted, denied, answered, or who said "Not now" to an older card. Allow asks the system only while undetermined (Android 13 and up; none on 12 and below), registers for push and turns the streak, rehearsal and friends switches on; Not now is recorded and never shown again (Settings > Notifications then offers Allow or Open Settings). The three in-context cards (hearts, friends, rehearsal) remain only as a quiet fallback for "Not now". Since #869 the buttons are pinned under the scroll and Not now is never disabled. The web asks for nothing (it sends no reminders).
- **Streak freezes explained, and "saved" (#861; migration `20261206100000_streak_freeze_saved.sql`).** The shield is a labelled button opening a sheet with the count and the facts (spent on a two-day gap, earned at every multiple of 10, two missed days reset, gifts; no cap on earned freezes, 3 applies to receiving a gift): `StreakFreezeSheet.tsx` and the native equivalents. `user_progress.freeze_saved_on` (the learner's local day) is set by a BEFORE UPDATE trigger, covering `apply_lesson_completion` and `submit_podcast_quiz`, and drives a once-per-save card on Learn (`FreezeSavedCard.tsx`, `freeze-saved.functions.ts`; dismissal is per device and day). With no freeze the sheet says how far the next multiple of 10 is. Words: `tests/fixtures/streak-freeze-copy.json`.
- **Journeys follow-ups.** The English journey "Job interview in English" (#858, #860; `src/data/journeys/job-interview-en.ts`, course `en`, variety `en-GB`, five steps, first free) is approved on an AI-panel review (`docs/content-review/job-interview-en-ai-panel.md`, 6 items, 0 defects), so English-course learners see it; `validateTemplate` accepts `en` with `en-GB`, the advice scan runs an English-only mode, and the FR/ES content panel ignores English templates. The shared Learn card headline is now "Got a big conversation coming up? Plan it." with a visible "Plan a journey" button. The share sheet is copy-only on every platform (#882 iPhone, #887 web, Android already): no "Send link" button, the address is shown once, not selectable, hidden when the app is not in front and (iPhone) while the screen is recorded, and the copy expires after 2 minutes on iPhone and is cleared on close on Android; browsers cannot expire the clipboard. `share_send` was removed from the shared copy; Stop sharing asks first on iPhone (`share_stop_confirm`, #870, #896). #857 fixed a Stop sharing button that stayed disabled after Create (the busy flag was held across a refresh that could hang): buttons are freed as soon as the server answers, the web call is bounded to 15 s.
- **Lessons and placement (#878, #880, #881).** Closing a lesson (X, and Android Back) asks "Leave this lesson?" once an answer is in; leaving placement with the X no longer counts as "placement taken" on iPhone, and asks "Leave the placement test?"; words from `tests/fixtures/lesson-leave-copy.json`. The out-of-hearts sheet has "Not now" and cannot be swiped away. Typed-answer fields turn autocorrect and auto-capital off (iPhone), and TalkBack reads the typed value (Android). The web verdict sheet no longer fades its last line.
- **Web layout and accessibility (#873 to #877, #886, #891).** 44px tap targets on the sign-in links, Practice chips and footer links; Learn shows no "0 / 0" before progress loads and offers "Couldn't refresh your progress" after 10 s; error states have headings; the desktop rail is a labelled `<aside aria-label="Sidebar">`, Settings opens Profile at `#settings`, and one focus ring (2px, choice colour, in the base layer through `:where()`) serves every control. From 1024px the Hector paywall is two panes inside the sidebar app: the story is the main column and the buying half is the shell's right panel (`WebPaywallDesktop`, shares `usePaywallOffering` and `PaywallBuying` with `WebPaywall`; prices still come from `/api/pro-offering`).
- **Native polish (#863 to #865, #869, #870, #872, #884, #895, #896).** iPhone: Try again and pull to refresh on League, Friends and Review; toasts announced to VoiceOver; the launch screen waits (6 s cap) for the first-run cover; gold design-system buttons on Journeys, Rehearsals and the paywall; "1 heart" for VoiceOver. Android: keyboard and navigation-bar insets handled once at the root NavHost, a window background that follows the theme (Meadow stays light), wrapping labels, named switches. One ellipsis style, "…" (a single character), in UI copy on all three platforms, pinned by `src/lib/one-ellipsis.test.ts` (content data, tokenisers and WebVTT excepted, #884).
- **Podcast two-voice dialogues and quizzes (#862, #888, #897, #898, #901).** `scripts/podcast-tool.ts add --dialogue --voices MAYA=aura-2-...,LEO=aura-2-...` makes a two-host episode: one Deepgram request per turn through `deepgramSpeakUrl` (so `mip_opt_out=true` is unchanged), a 0.65 s silent gap between turns (`src/lib/podcast-turn-gap.ts`), helpers in `src/lib/podcast-tts.ts`; `voice_model` is the voices joined with `+` (no migration; the column is free text). 36 Maya and Leo episodes were re-voiced this way. Podcast quizzes are seeded by migrations `20261207100000` (r48) to `20261211100000` (r52); as of 2026-12-04 production holds 108 published episodes (83 en, 12 fr, 13 es) with 754 quiz questions (read-only SELECT).
- **Releases.** Build 77 (#793), 78 (#819, notifications and rehearsal reminders) and 79 (#902) went to TestFlight only; `CURRENT_PROJECT_VERSION` is 79 in both places of `ios/LearnWithAlphonso/project.yml`. App Store version 1.0 still has build 50 attached.

## Known rough edges

(A full audit is kept locally, gitignored, not in this repo — see the
note in README.md's Documentation section for why.)

- **`net` (pg_net) is open to every role, and a migration cannot close it**
  (found 2026-10-16). Supabase's defaults let `anon` and `authenticated`
  execute `net.http_post` / `http_get` and read and write `net._http_response`;
  the grants belong to `supabase_admin`, so a `REVOKE` run as `postgres` (every
  migration) is a silent no-op (checked in a rolled-back transaction). Not
  reachable today: the API exposes only `public` and `graphql_public`, and the
  three callers (`notify_content_report`, `notify_nudge_push`,
  `run_maintenance_sweep`) are `SECURITY DEFINER` owned by `postgres`. Keep
  `net` out of the exposed schemas and never call it from a `SECURITY
  INVOKER` function. The advisor's "extension in public" note is cosmetic:
  pg_net puts no objects in `public`, and moving it means dropping and
  recreating it in production.
- **Android's `LearnViewModelTest` was flaky** ("selecting a level saves it to
  the server without blocking"): it uses `MainDispatcherRule` with real-time
  polling and failed now and then in CI; a re-run passed (unverified 2026-11-22: CI history not re-read).
- **Android hearts gate and AI error copy (#302, #303) had not run on a
  device or emulator** when written (unverified 2026-11-22); see `android/LearnWithAlphonso/DEVICE-CHECKLIST.md`.

- **A custom SwiftUI color palette that doesn't set `.preferredColorScheme`
  will look broken on a device in system Dark Mode, even if every color
  is a fixed/explicit value.** Found for real on TestFlight (2026-09-22):
  the iOS design system's Meadow palette (`AlphonsoColor`, all fixed
  hex values, not adaptive) shipped without a `.preferredColorScheme`
  override. On a device in Dark Mode, every _system_-styled element this
  app didn't explicitly restyle (`.navigationTitle` text,
  `ContentUnavailableView`'s icon/title, segmented-Picker chrome) still
  resolves its color against the _device's_ Dark Mode setting via
  SwiftUI's dynamic/semantic colors (`.primary`, etc.) — so those
  elements rendered light-colored text, while this app's fixed-light
  background colors stayed put, making titles and empty states
  unreadable. Fixed by applying `.preferredColorScheme(theme.colorScheme)`
  at the app root (`RootView`) — this pins every dynamic system color to
  resolve against the _chosen theme's_ light-or-dark-ness instead of the
  device's setting. Generalizes beyond Meadow: Studio Ink is
  legitimately a dark theme (see "Design system" above), and this same
  mechanism is what makes its dynamic system colors resolve correctly
  too, not a special case.
- **SwiftUI `Section { content } header: { header }` silently misparses
  if the content closure is missing its own closing brace** — found
  twice while restyling every screen for the design-system pass
  (2026-09-22). When a `Section`'s sole content is a bare
  `ForEach(...) { ... }` with no wrapping `if`/`else`, it's easy to
  write only one closing brace before `header:` instead of two (one for
  `ForEach`, one for `Section`'s own content closure) — Swift then
  parses `header:` as a second trailing closure on `ForEach` itself
  ("extra trailing closure passed in call"), not on `Section`. This
  compiles as an ordinary Swift file — `swift -frontend -parse` (the
  only syntax check available without local Xcode/macOS) doesn't catch
  it, since it's a semantic overload-resolution error, not a syntax
  error; only a real `ios-app-build` CI run surfaces it. Safest fix when
  a `Section`'s content is a bare `ForEach`: assign the `ForEach` to a
  `let` constant first and reference it by name inside `Section`'s
  content closure (see `DuelsView.swift`'s `pendingSection`/
  `pastDuelsSection`) — that leaves no nested unclosed brace for
  `header:` to misattach to, rather than relying on getting the
  indentation/brace-count exactly right by eye.
- **Found 2026-09-21, mid-fix: this Supabase project's auth emails were
  never usable for real (non-team) users, and iOS's OTP sign-in never
  actually showed a code.** Two compounding issues, found while
  investigating "the app asks for a 6-digit code but the email I get is
  a login link (which doesn't load)": (1) the project was still on
  Supabase's built-in mailer (confirmed
  via `mail_type:"magic_link"` in the auth logs) — per Supabase's own
  docs, that mailer **refuses to deliver to any address outside the
  project's own organization team**, so no real end user (web or iOS —
  same Supabase Auth instance, same mailer, for both) could receive any
  auth email at all until custom SMTP is configured; (2) iOS's OTP flow
  (`SupabaseAuthClient.requestEmailOTP`, `POST /auth/v1/otp`) shares
  Supabase's single "Magic Link" template with every OTP request, and
  that template ships showing only a clickable link, never the raw
  `{{ .Token }}` code the iOS UI asks the user to type in — so even a
  successfully-delivered email was the wrong shape for iOS's flow. Since
  2026-10-10 (#275) the email body is the single exported `CODE_EMAIL`
  (`scripts/auth-email-template.ts`): the code only, no link. A link built
  from the confirmation URL opened Safari on an iPhone and could spend the
  code the learner was about to type; both Supabase templates (first-time
  and returning addresses) carry the same body.
  `scripts/configure-custom-smtp.ts` (Resend) and `scripts/
update-auth-email-template.ts` fix these via the Supabase Management
  API directly (no CLI/MCP wrapper exists for either setting), runnable
  via the `configure-auth-emails.yml` workflow. That scope gap
  (iOS was OTP-only while the web used password + Google OAuth) was closed
  later: iOS now offers Apple, Google and the emailed code (see "Sign-in and
  onboarding (iOS)" below). The mail path is now custom SMTP through Resend: the script and the `RESEND_API_KEY` and `SMTP_SENDER_EMAIL` secrets exist (read 2026-11-22); whether a real address receives mail today is not re-tested here (unverified).
- `src/integrations/supabase/{client.ts,client.server.ts,auth-middleware.ts}`
  carry "auto-generated, do not edit" banners from the Lovable Supabase
  connection tool and duplicate a `createSupabaseFetch` helper 3 ways;
  consolidating them risks a future regeneration reverting the change (see
  `src/integrations/supabase/fetch.ts`'s comment for the one file that was
  safe to consolidate).
- `bun run dev` did not boot in the Windows sandbox this was
  developed in (unverified 2026-11-22: not re-run), so nothing UI-level has been visually verified there —
  `bun run build` does work now, though (the Windows path-separator bug
  was in `@lovable.dev/mcp-js`'s Vite plugin, removed along with the MCP
  feature this repo used to expose at `/mcp`).
- **Fixed 2026-09-20: Supabase migrations and Edge Functions now auto-deploy
  on push to `main`** via the `deploy-supabase` job in
  `.github/workflows/ci.yml` — previously every file in
  `supabase/migrations/` needed a manual `supabase db push`, and every
  `supabase/functions/` change needed its own manual `supabase functions
deploy`, both easy to forget (this bit a real session that added several
  migrations in one sitting). The CI job needs `SUPABASE_ACCESS_TOKEN`,
  `SUPABASE_DB_PASSWORD`, and `LESSON_SESSION_SECRET` set as repo secrets
  (see the job's own comment) — if those lapse or the job is disabled, the
  manual `supabase db push`/`supabase functions deploy` path (or the
  dashboard SQL editor / Supabase MCP `apply_migration`) is still the
  fallback, and the same "feature works in code but 500s in prod" symptom
  is the tell that it has lapsed.
- **`scripts/export-ios-content.ts` was manual; CI-enforced since
  2026-09-24.** Both it and `scripts/seed-curriculum-db.ts` used to be
  "someone has to remember to run this" — the exact class of gap
  `deploy-supabase` was created to close for migrations/functions above —
  and it bit for real during V3 package 4a: package 2's expanded
  achievement catalog (18 -> 24) shipped to web and prod's
  curriculum-data tables, but nobody re-ran `export-ios-content.ts`, so
  the iOS-bundled `achievements.json` (and a Kit test asserting its
  count) silently stayed at 18 until it was caught while regenerating for
  pkg 4a's new question formats.
  `seed-curriculum-db.ts` got a CI step first (`deploy-supabase` job,
  no-ops without `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`; both secrets exist, so the "Seed curriculum data" step runs on every `main` deploy and nobody seeds by hand). This entry
  used to argue that `export-ios-content.ts` _couldn't_ have one, because
  its output is committed JSON rather than a DB write — **that reasoning
  was wrong**, and the fix is the standard generated-artifact pattern:
  `ci.yml`'s "Bundled iOS content is up to date" step regenerates and
  fails on any diff. A forgotten re-export now breaks the PR instead of
  silently shipping stale content. The fix when it fails is always to run
  the script and commit the result, never to hand-edit the JSON.
  The script's own documented invocation was also wrong until the same
  date — it said `node_modules/.bin/tsx …`, but `tsx` is not and never
  has been a dependency here. Use `bun scripts/export-ios-content.ts`.
- **A new Edge Function directory needs its own `deno.json` import map**,
  and until 2026-09-24 nothing caught a missing one until the real
  deploy — found 2026-09-22 shipping `get-season-status`. `deno check`
  and `deno test` both pass without it (they resolve `npm:`/bare
  specifiers differently), but `supabase functions deploy` (the Supabase
  CLI's own bundler, used by the `deploy-supabase` job) fails with
  `Relative import path "@supabase/supabase-js" not prefixed with / or
./ or ../`. The fix is a `deno.json` with
  `{"imports": {"@supabase/supabase-js": "npm:@supabase/supabase-js@2"}}`,
  matching every sibling function directory — copy one of theirs when
  creating a new Edge Function.
  **CI-enforced since 2026-09-24**: the deno-tests job checks that every
  `supabase/functions/*/` directory except `_shared` has a `deno.json`.
  This mattered more than it looks: `deploy-supabase` runs on `main`
  _after_ merge, so a missing import map used to break `main` rather than
  the PR that introduced it.
- **`eslint .` used to lint every other branch's code** (fixed 2026-09-24,
  PR #85). the nested local worktree directories hold full checkouts of other branches
  physically inside this repo, and the root ESLint config never
  ignored them, so `bun run lint` walked into all 15 of them: 3,632
  reported problems, of which 3,630 came from other branches and 2 were
  real. Fixed by adding the worktree directories to the `ignores` list in
  `eslint.config.js` rather than by deleting worktrees, so a future one
  can't reintroduce it.
  **The more important half of this**: CI never saw that noise (it lints
  a clean checkout), but it _was_ failing on one of the two real
  findings — a `prettier/prettier` break in
  `scripts/upload-review-screenshot.ts`, introduced in `566b71c`. That
  quietly red-X'd `lint-and-typecheck` on **every open PR** until PR #84
  happened to carry the fix. Worth remembering as a diagnostic pattern:
  when several unrelated PRs fail the same check, suspect `main` before
  suspecting the PRs. The remaining live-tree finding is a long-standing
  harmless `react-refresh/only-export-components` warning in
  `CookieConsent.tsx`, deliberately left alone.
- **`src/integrations/supabase/types.ts` freshness (updated 2026-10-09).**
  It is now regenerated by the `regenerate-supabase-types.yml` workflow (run
  it after a deploy that adds a table or function; it commits a types-only
  change to `main`), and `types-fresh` in `ci.yml` is advisory and does not
  gate the deploy. The entry below is the original 2026-09-23 finding, kept
  for history.
- **`src/integrations/supabase/types.ts` was stale** — found 2026-09-23.
  Seven tables added by the gamification/push batches
  (`challenge_completions`, `device_tokens`, `duel_queue`,
  `season_cohort_members`, `season_placements`, `team_members`, `teams`)
  were never regenerated into it, so `supabase.from()`'s literal-union
  parameter rejects real, existing table names and any typed query
  against them fails to compile. Worked around locally in
  `account.functions.ts` with a widened `from` helper; the real fix is
  regenerating the file against the live project, which needs the
  Supabase CLI and credentials this sandbox doesn't have. Until then,
  assume the generated types under-describe the schema rather than
  trusting them as complete.
- `account.functions.ts`'s GDPR table lists drifted a **fourth** time and
  are now enforced by a test (2026-09-23). The earlier three bugs (wrong
  table name, wrong filter column for `profiles`, two missing tables) were
  each silent because neither handler checks query errors; the fourth was
  the whole gamification + push batch — 9 user-scoped tables added by PRs
  #59/#64–67 that `exportMyData` never exported, so every "download my
  data" file had been incomplete since those landed. Account _deletion_
  was unaffected: all 9 are `ON DELETE CASCADE` from `auth.users`, so
  `deleteUser()` always cleaned them up.
  The list is now split in two, because the two handlers genuinely need
  different sets: `USER_ID_EXPORT_TABLES` (every table with a `user_id`
  column) plus `OTHER_OWNED_EXPORT_TABLES` (`nudges`/`duels`, user-owned
  but keyed by `sender_id`/`challenger_id`/etc., so a `user_id` scan can
  never reach them) for export, and `USER_DELETE_TABLES` for deletion —
  deliberately only the tables `authenticated` actually holds a DELETE
  grant on, since the gamification tables revoked direct writes
  (`20260920050000_revoke_direct_gamification_writes.sql`) and widening it
  would only add silently-failing requests. `account.functions.test.ts`
  now parses `supabase/migrations/` and fails the build when a new
  user-scoped table isn't covered, so this can't silently rot a fifth
  time. Its scan assumes no migration adds `user_id` via `ALTER TABLE`
  and none drops a table — both true when written, re-check if it ever
  starts under-reporting.
- App Store upload validation (error 90474) rejected an archive whose
  `UISupportedInterfaceOrientations` declared fewer than all four
  orientations. **Correction (2026-09-29):** that app was NOT actually
  iPhone-only at the time -- the project-level `TARGETED_DEVICE_FAMILY=1`
  was being overridden to `1,2` (see "iPhone only" under Native iOS app),
  and 90474 is an iPad-multitasking rule. Build 49 is genuinely iPhone
  only; the four-orientation base key is kept, with
  `UISupportedInterfaceOrientations~iphone` = portrait doing the real work.
- **Demo sign-in helper (`src/routes/api/review-demo-code.ts`).** The app
  has only code-by-email sign-in, so a store reviewer needs a way to get a
  code: this route shows a fresh 6-digit code for the one configured demo
  account. It is off (404) unless its environment key is set in Vercel; the
  key is compared as SHA-256 digests in constant time; it can only ever mint a
  code for that demo account; and its URL is kept out of this public repo.
  `scripts/update-app-review-info.ts` walks the reviewer's exact steps (Send
  code -> page -> Verify -> session) and refuses to write review notes unless
  they succeed. Switch the page off after approval by removing the Vercel env
  var.
- **Moot as of the 2026-09-27 Hector decouple, kept for history.** Cloud
  Voice's Supabase project (`ywavjlmjbxuslbxactsx`, Hector's old
  separate account system) auto-paused once during this project's
  lifetime (Supabase free-tier inactivity pausing) — part of the
  motivation for decoupling it. Hector now runs entirely on the main
  backend/account, so this project and its pausing behavior no longer
  affect Hector at all; do not chase this as a cause if Hector breaks
  today.
- **Offline-first (iOS): the two former rough edges are handled server-side.**
  Concurrent-device review grading: a queued grade carries the due date and
  `last_reviewed_at` the learner saw (`expectedDueOn`, `expectedLastReviewedAt`);
  `grade-review` answers `superseded: true` when the live row has moved on, and
  `apply_review_grade` re-checks the same snapshot under a row lock (`conflict`).
  Only a client that omits the snapshot (old builds) still applies on top of
  stale SM-2 state. Streak continuity across an offline gap: `complete-lesson`
  accepts `completedAt` and credits the day it falls on (the learner's local day since #497; UTC before), clamped into
  [server-issued session start, now] (`offline-completion-date.ts`), and a
  dated replay never moves `last_active_date` backwards (pinned in
  `handler.test.ts`). Still unsolved by design: a backdated lesson cannot repair
  a streak that was already reset by a later online day. Client side (queue
  must send the snapshot fields and `completedAt`) is tracked in the iOS and
  Android code, not here.
- **Vercel's GitHub integration lost this repo across the org transfer,
  then was reconnected and fully confirmed the same day (2026-09-20)**
  — (personal account → `obsidian-media`, transfer done to fix a GitHub
  Actions billing block). Between the transfer and the reconnect, every
  merge to `main` since PR #49 (leaderboards base) went undeployed
  until a manual `vercel deploy --prod` catch-up. **Fully confirmed
  working, both ways, same day**: the Vercel project's git link shows
  `org: "obsidian-media", repo: "LearnWithAlphonso"`
  (`mcp__plugin_vercel_vercel__get_git_deployment_context`); a real
  git-sourced deployment built and went `READY`; and — the real
  end-to-end test — a plain `git push` to `main` (no manual trigger)
  produced a new deployment with `source: "git"` on its own within
  ~90 seconds, proving the webhook itself fires correctly, not just
  that Vercel _can_ pull from the repo when asked. Auto-deploy-on-push
  is genuinely restored. `.vercelignore` (added the same day, still
  relevant for any future manual CLI deploy as a fallback) scopes what
  gets uploaded — without it, a deploy from this local machine picks
  up unrelated nested worktree content from other parallel
  sessions (hit a real mid-upload failure
  this way, a file vanished from a live worktree during upload).
- **Test coverage was near-zero before 2026-09-20's PR #46.** As of
  2026-12-04 (090e954d) there are about 1,048 web test files (1,015 under `src/` plus about 33 Deno tests under `supabase/`; plus 13 Playwright specs in `e2e/`), 2,645 Swift `func test` declarations (2,634 in the Kit plus 11 UI tests) and
  1,819 core plus 587 app Android `@Test` declarations (68 more instrumented); all counted from declarations, none run; run `bun run
test:coverage` for current percentages (see `AGENTS.md`'s Testing section).
  The old note that `HeartsModal.tsx`, `__root.tsx` and
  `analyze-weaknesses.ts` are thin was corrected on 2026-09-24 and no longer
  holds.
- **Nudge-a-friend started as the weaker V2 approach** (a `nudges` table polled on foreground, `20260920020000_nudges.sql`).
  Real push has since been built: `device_tokens` (`20260921030000_remote_push_notifications.sql`, Android in
  `20260930170000_device_tokens_android.sql`), `notify_nudge_push` and its rate limit (`20260930070000_nudge_push_rate_limit.sql`).
  The "overtaken" toast on leaderboards was not re-checked (unverified).
- **`pickDistractors`/`packQuestions` (content-pack question generation)
  is duplicated in both `src/data/lesson-bank.ts` (English) and
  `src/data/bank-engine.ts` (the shared engine French/Spanish import) —
  English predates the shared engine and was never consolidated onto
  it.** Found live 2026-09-22 while fixing a real bug in this logic
  (case-sensitive distractor deduping let a cloze pack reusing the same
  word for two differently-capitalized lines surface both casings as
  separate, visually-duplicate multiple-choice options — see
  `src/data/curriculum-consistency.test.ts`, added the same day as a
  standing automated scan against this whole class of content bug). The
  fix had to be applied identically in both files; a future fix to this
  logic that only touches one copy will silently miss the other.
  Consolidating English onto `bank-engine.ts` wasn't done as part of
  that fix — it changes core content-generation code that all users'
  review-item ids are keyed against (`lessonId:questionId`), so it needs
  its own careful pass confirming lesson/unit id output is byte-for-byte
  identical before/after, not a rider on an unrelated bug fix. **No longer verbatim since
  #391 (2026-11-05):** that PR changed the shared engine for French and Spanish (same-class
  wrong options first, containment and synonym bans, a walk step coprime with the pack size,
  authored fill-in options), while English `lesson-bank.ts` still walks with a flat step of 7.
- **Three content-overlap checks, one per pair of sets, and none of them sees
  what the others do.** `curriculum-consistency.test.ts` compares lesson questions
  with each other (within a course); `placement-lesson-overlap.test.ts` compares
  the placement pool against the lesson banks; `placement-validity.test.ts`
  compares placement questions with each other. Before the middle one existed, 25
  of English's 60 placement questions were also lesson questions -- including all
  ten listening questions, whose sentences came straight out of the listening
  packs -- with both other suites green. When adding a content check, work out
  which pair of sets it covers, and whether a pair is left uncovered.
- **Placement content is safe to rewrite; lesson content is not.** Placement ids
  are not review-item keys (those are `lessonId:questionId`) and are not in the id
  baseline, so a placement question can be re-authored freely. Editing a pack line
  changes the content behind an id real users hold spaced-repetition state
  against. Where an overlap has to be resolved, the placement side gives way.
- **Placement distractors and the adaptive skip (found on a Limrun run, 2026-11-05; both since fixed, checked 2026-11-22).**
  `distractor-gate.test.ts` now also sweeps the placement pool (the A1 item `p3c` in `src/data/placement.ts` no longer offers
  "Nighting"), and `resolveBand` withdraws the synthetic credit of a skipped band when the band after it fails, so the learner is
  placed at the skipped band (`placement.test.ts`, "withdraws the credit"). Whether the iOS and Android scoring does the same
  was not checked (unverified).
- **French and Spanish A1/A2 lesson quality is a first pass, not a clean bill (#391,
  2026-11-05).** An independent re-measure still found problems in 7% of French and 10% of
  Spanish questions (down from 40% and 35%). What remains: conjugation drills where the
  bracket names the verb and only one option is a form of it (`fra2p6` reflexives, several
  Spanish packs: `Tú ___ (trabajar)`: hablas / trabajas / haces / lees); fill-in explanations
  that all read "x is correct here" (word cards are derived from that exact string, so
  rewriting it is its own change); B1 and above and the generated `frga`/`esga` packs; and a
  few single items the review named (`fra2p14q17` accepts `leur` as well as `notre`; `fra1p15q20`
  and `esa2p10q14` give the answer away by a trailing "please" or "thanks"). `romance-options.test.ts`
  checks with the same `optionClass` / `bannedBecause` / `homophoneOnly` tables the engine uses,
  so a wrong table entry passes silently. The question-variety gate likewise misses a
  frontable "here" (`a2p16q34`, pre-existing).
- **The iOS "3D Alphonso (preview)" tile (#393) has been removed** (screen, page, gate and Practice tile). `src/lib/ios-3d-preview-guards.test.ts` now fails if any of it returns.
- **In distractor ranking, a MISSING part-of-speech tag is a promotion, not an
  abstention.** `src/lib/distractor-affinity.ts`'s `rank()` resolves an untagged
  candidate to the answer's own class, so it sorts as a perfect distractor. The
  default is deliberate (demoting unknowns was measured: 150 of 2,675 questions
  have fewer than three known same-class candidates and would draw the same
  handful every time), but it inverts the intuition that withholding a tag is the
  cautious choice. A change that _removed_ 12 tags degraded 43 questions across 11
  packs while its own headline metric improved, because the bank-wide ratio in
  `english-distractor-quality.test.ts` skips untagged candidates. That test now
  also pins the untagged-candidate count for exactly this reason.
- **Tags have two sources and neither is a tagger on a bare word.** `ANSWER_POS`
  (course-wide) comes from each answer read inside its own cloze sentence, with
  any word its sentences disagree about dropped -- a rule that doubles as an
  accuracy filter, since a word this tagger reads inconsistently is one it is
  probably reading wrongly somewhere. `PACK_ANSWER_POS` (per pack) holds hand
  labels for pools that genuinely mix classes, and is consulted first; it is kept
  out of the course-wide map so a label cannot be discarded by that drop rule.
  Only mixed pools are labelled, because ranking is relative within a pool, so a
  class shared by every candidate expresses no preference — which is why reading
  each pair pack's prompt template as a declaration of its answers' class was
  inert across 22 packs and was withdrawn. Rejected and measured: bare-word
  tagging (calls `square`, `circle`, `cube` verbs; shipped once at 44.8% Verb),
  synthetic sentence frames (impose a class rather than read one), and scoping the
  whole map per pack (loses the accuracy filter — tagged `coins` a Verb from "Can
  I pay in ___ instead of cash?").
- **`bun run vitest run` (the full ~90-file suite, one isolated worker
  per file) can hang indefinitely with zero output in this project's
  Windows development sandbox, after a long agent session has
  accumulated enough lingering `bun.exe`/`node.exe` processes.** Hit
  repeatedly 2026-09-22 (multiple 10-20+ minute hangs across two
  separate sessions, each confirmed via `tasklist | grep -i bun` showing
  8-9+ stale processes at the time). Not a code defect — a _scoped_ run
  (`bun run vitest run <specific files/dirs>`) against the exact same
  code consistently completes in seconds. If the full suite hangs,
  don't assume a real regression: scope to the changed files first, and
  treat a genuinely-needed full-suite confirmation as something to run
  in a fresh session/shell rather than deep into a long one.
- **Campaign/converse (Hector) speech used to be transcribed as English
  (fixed 2026-10-08, #258).** Conversation scenarios now carry the course, and
  `/api/stt` passes it to Deepgram's `language` parameter, so French and
  Spanish conversations are transcribed in their own language. Builds from
  before the change still omit `course` and get English (Android sends it, pinned in `HectorAndBillingTest`).


### Miya in the Help chat (round 13)

The speaker words come from one place per platform: `speakerLabel` / `staffLabel` in `src/lib/support-view.ts` (Swift `SupportChatRules`, Kotlin `SupportView`), so a person's row can never take Miya's label (a staff first name of "Miya" is dropped too). `showsHandoffPose` decides where her hand-off pose goes: above the server's hand-off line, only when an AI message came earlier. The staff first name reaches the learner as `staffName` on `support` messages only: `presentView` (`support-chat.server.ts`) asks the store for the author's `profiles.display_name` (`staffDisplayNames`, service role, by message id) and reduces it with `staffFirstName` (`support-staff-name.ts`: the first word, NFC-normalised, letters and combining marks only, 30 at most; an email-like or numbered display name gives null). The name is also dropped when it equals the staff member's email local part, or the email is missing; that comparison happens on the server and the email is never sent to the learner. The learner view function `support_learner_view` is unchanged, so no author id leaves the database and no migration was needed. Art: web `public/mascots/miya-*.webp`, iOS image sets `Miya-*`, Android `assets/support/miya-*.webp`.

### Support inbox (support chat, milestone 3)

Staff answer from `/support` in the admin console. Server functions are in `src/lib/staff-support.functions.ts` (reads `staffListTickets`, `staffGetTicket` under `support.read`; writes `staffReplyTicket`, `staffSetTicketStatus`, `staffAddTicketNote` under `support.reply`; `staffAssignTicket` and `staffHandToOwner` under `support.assign`; `staffClearUrgent` under `staff.manage`), registered in `console-registry.ts` and `staff-audit.server.ts`. The database side is `20261117100200_support_staff_actions.sql`: `staff_support_inbox` (list, counts, paging; no learner name or email) and four write functions that each write their `staff_audit_log` row (`support.reply`, `support.assign`, `support.status`, `support.note`) in the same transaction, with ids and the status change only, never message text. Opening a ticket records a `user.view` row for the learner BEFORE the data is returned. Ticket bodies are read in `src/lib/staff-support.server.ts` through `stripSupportLink` (`support-body-guard.test.ts` covers it). Screens: `src/components/console/support/SupportScreen.tsx` and `TicketPane.tsx` (they replaced the old `TicketList` and `TicketView` in the console rebuild), mounted by `admin/routes/support.tsx` and `admin/routes/support_.$id.tsx`.
