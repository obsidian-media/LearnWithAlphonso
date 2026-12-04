# Learn with Alphonso

A full-stack mobile-first English, French, and Spanish learning app (the web also has a desktop layout with a sidebar from 768px, #715) with gamification, AI-powered conversation practice, and a spaced repetition review system — web app plus native iOS and Android apps sharing the same backend/account.

> Decoupled from Lovable hosting/tooling (TASK-078) as far as this repo's
> code is concerned: AI calls go straight to OpenRouter/Deepgram (not a Lovable
> gateway), and deploy targets Vercel.
>
> Repo lives at `github.com/obsidian-media/LearnWithAlphonso` (transferred
> from a personal account to the `obsidian-media` org to fix a GitHub
> Actions billing block; the codebase's internal project name is still
> `english-buddy-app-33` in a few config/directory references — cosmetic
> only, not worth a mass rename). Vercel's own GitHub integration was
> not carried over by that transfer, then reconnected the same day
> (2026-09-20) — see "Deployment" below for the current setup.

## Tech Stack

| Layer               | Technology                                                           |
| ------------------- | -------------------------------------------------------------------- |
| **Framework**       | TanStack Start (SSR) + React 19 + Vite 8                             |
| **Styling**         | Tailwind CSS v4 + hand-written components + Framer Motion            |
| **State**           | Zustand (client) + TanStack Query (server)                           |
| **Backend**         | Supabase (PostgreSQL + Auth + RLS + RPCs)                            |
| **AI**              | OpenRouter chat with an ordered model fallback list (default `anthropic/claude-haiku-5.5` on the owner's own Anthropic key, reasoning turned off on every call) + Deepgram Aura-2/Nova-3 (TTS/STT), all called directly |
| **Routing**         | TanStack Router (file-based)                                         |
| **Testing**         | Vitest (unit) + Playwright + axe-core (E2E/accessibility)            |
| **Package manager** | bun (`bun.lock` is authoritative; no `package-lock.json`)            |

See `ARCHITECTURE.md` for the full request flow, database schema, and design notes.

## Features

- **Listen**, now the **Library** tab (web, Phase 1a — 2026-09-24): a browsable folder tree of short audio
  episodes with a persistent mini-player that survives navigation and resumes
  where you left off, across devices. Episodes are published by the account
  owner with `scripts/podcast-tool.ts` (or the admin app) — either an MP3 you
  recorded or a script spoken by a Deepgram Aura-2 voice (the audio is
  AI-narrated, and the app says so) — so the library grows without a deploy or
  an App Store release. **Licensed-only publishing is enforced**: every episode
  records its `voice_provider` and `voice_model`, only `deepgram` or `human`
  audio can be published, and a database CHECK enforces that for every write
  path. As of 2026-12-04 the library holds 108 published episodes (83 English,
  12 French, 13 Spanish), all narrated by Deepgram Aura-2 (36 of them are
  two-voice Maya and Leo dialogues, made with `podcast-tool.ts add --dialogue`, #897); the unlicensed audio that used to be there was
  unpublished and deleted. The schema and the `podcast-audio` bucket are live (migrations
  auto-apply on merge). Play events are written only through
  `record_podcast_play_event`, not by a direct insert — that table is the
  evidence base Phase 2 will build on. Transcripts shipped in Phase 2a;
  **comprehension questions (Phase 2b, built differently from its spec) are a
  podcast quiz**: authored multiple-choice questions for every published
  episode (754 questions across all 108, seeded in rounds up to r52), 10 XP per correct answer, best-score replay, graded on
  the server in one transaction (`submit_podcast_quiz`, Edge Function
  `complete-podcast-quiz`), sharing the lesson hourly ceiling, day and streak
  rules. The web player offers it when an episode ends; iOS and Android have the same quiz
  (#376, #381). Questions you miss go to your spaced review (#487, build 62). On iOS, episodes can be **downloaded for offline listening**
  (Phase 3): downloads are explicit, nothing is ever deleted without you
  asking, and offline the downloaded set is listed flat rather than as the
  folder tree. The iOS player saves your position from the very first listen,
  explains a missing or offline episode with a Retry button instead of a
  silent Pause icon, follows the active course and hides folders with nothing
  published. See
  `docs/archive/2026-09/2026-09-24-podcast-library-phase1-design.md`.
- **Admin app** — live at `admin.learnwithalphonso.com` (the older
  `admin.alphonsoecosystem.app` still serves too); sign in with Google or
  email/password, then an authenticator code (required on every session unless
  `ADMIN_REQUIRE_AAL2` is exactly `false`). Run locally with
  `bun run dev:admin` (port 8081). A separately-deployed
  staff console (see "Staff console" below); its podcast screens manage the
  podcast library: folders, episode metadata,
  audio upload, publish/unlist, and transcripts. Access is an explicit
  allowlist (`admin_users`) that only the server can read; the first
  admin is added by hand in the Supabase SQL editor, because every
  self-bootstrapping admin mechanism is a bypass waiting to happen. It
  shares every validation rule with `scripts/podcast-tool.ts` rather than
  reimplementing them, so the CLI and the UI cannot drift. See
  `docs/archive/2026-09/2026-09-25-podcast-phase4-admin-design.md`.
- **5 CEFR levels** per course, A1 (Beginner) → C1 (Advanced)
- **Three courses**: English, French, and Spanish, via a shared `getCourse()` content bundle
- **Spaced repetition**: SM-2 algorithm for long-term retention of missed items, with a due-count badge on the learn page
- **Placement test**: adaptive test of up to 15 questions to set starting level. In English it
  assesses multiple choice, listening and written translation — the same formats
  the course uses, so nobody is placed by an exam that tests something else.
  Speaking is deliberately excluded: it would require microphone permission during
  onboarding, and a denial would leave the question unanswerable
- **AI conversation**: voice-enabled chat with 12 scenarios plus 13 story campaigns (three or four scenes each), in English, French and Spanish (the active course picks the persona, the prompt and the native Aura-2 voice: Thalia, Agathe, Selena). Replies come back in about a second since the chat model's reasoning was turned off on every call (2026-10-09)
- **Web Hector voice and desktop layout** (#715 to #717): Hector's replies are always spoken on the web (one persistent audio element, a "Tap to hear Hector" button and the device voice as fallbacks), the hands-free switch is a chip on the call screens, replies arrive text-first with the speech streamed in sentence-sized parts (`/api/tts?turn=`), and the web app has a sidebar layout on tablets and desktops (icon rail from 768px, right-hand panel from 1024px; phones unchanged). A real-iPhone check of the voice work is pending.
- **Learning path v2 and goal-flavoured questions** (#752 to #761): every learner gets a suggested path (nothing is saved until accepted), a Today card and a "Fix before it sticks" refresher for weak spots (per course, including French and Spanish); in all three courses, levels A1 and A2, 60 questions each carry a variant for a travel, work or school goal ("For your <goal> goal"), same lesson, same answers.
- **Rehearsals and Journeys** (#755 to #860; **built but OFF** behind server switches): a Rehearsal is a three-stage practice for one real event (an interview, a meeting, an appointment), with your phrases, a pause note, Hector as partner and a hard mode; a Pro learner can hold three at once. A Journey is a hand-written list of 4 to 8 steps planned against one real date (Moving to Québec, New job in Spain, Job interview in English), with a shared summary by link (copy only). Switches: `REHEARSALS_ENABLED`, `JOURNEYS_ENABLED`, `JOURNEYS_PREVIEW_USER_IDS` (`docs/ENV-SETUP.md`). Not visible to learners until the owner turns them on.
- **Notifications** (#795 to #859): per-kind settings on web, iPhone and Android, one planned daily set on the phone, and a one-time "Want a nudge when it matters?" screen on first launch (iPhone and Android). The server-push gate (`notification_gate_settings`) ships OFF. Push was confirmed on a real iPhone by the owner on 2026-12-03.
- **Voice input** (#868, #890, #894): every talk button is hold to talk or tap to start and tap to stop; hands-free works on every call screen and, with one shared setting, on the one-shot exercises (Say it right, Say the picture, the lesson speaking card, the phrasebook), which move to the next word by themselves after 2 seconds.
- **Night mode everywhere** (#879, #881, #889, #899, #900): lessons, first run, the path, Practice, the call sheet, the Hector upsell and the signed-out web pages follow the theme (Royal light, Royal night, Meadow; no Meadow night).
- **Pro status checks** (#866, #883, #892, #893): Pro is read as three states (Pro, free, not read yet); while it is unread nothing is locked, charged or walled, and a failed check retries by itself. Settings has Manage subscription and Restore purchases on iPhone and Android (#867).
- **Written-answer checking** (#709, #714): the AI second opinion on translation and free-form answers lists every element the task needs and the verdict is computed in code, with a tight allowance for real typos only (`src/lib/translation-grader.server.ts` and its Deno twin).
- **AI consent and safety**: every AI endpoint that sends learner input is gated by an account-level consent (generated practice, which sends only lesson text, is not) (`profiles.ai_consent_at`, enforced by the server on every AI endpoint; the consent screen and the Settings switch exist on web, iOS and Android, and withdrawal is immediate). Without consent a written translation is graded against the curated answers only and speaking falls back to typing; lessons and review are never walled. Model text shown to learners is checked by the moderation filter, and every assistant reply has a "Report this response" action (the report stores the reply text and where it appeared)
- **Study together**: opt-in buddies (a friend, or a matched learner aged 13+ in the same course within one CEFR step), a shared weekly goal and a streak, and **preset messages only** (8 fixed encouragements, never free text). Block and Report are on every card
- **Public name and moderation**: a one-time "What should other learners call you?" step after first sign-in (Skip keeps a `Learner-XXXX` handle); display and team names pass one server-side filter, every refusal is explained in words, blocked users disappear from each other's team lists, leaderboards and matching, and a new report emails the owner within seconds
- **Save any word** (web, iOS and Android: Hector, Practice and Campaign replies, lesson explanations and podcast transcripts, which save under the episode's own course; in French and Spanish lessons only text the question proves is course-language is tappable): tap a word in an assistant reply to save it with its sentence. One AI call writes the meaning, shown at once, and the word returns later in the review queue as a multiple-choice card. Limited to 40 new words a day and 500 per course
- **Word cards**: each lesson's "words to learn" deck shows one card at a time with a photo when one exists (1,421 reviewed, self-hosted photos: English 471, French 476, Spanish 474), sound, and an authored meaning and example on every card in all three courses (English about 2,600 cards; French and Spanish A1 to C1 since #486 and #492), held by `vocab-meanings.test.ts`. About 190 French and Spanish cards have an English term (idiom, prefix and suffix cards), so their example is plain English; a native-speaker read of the French and Spanish cards has not happened.
- **Anti-farming**: `complete-lesson` refuses more than 60 lesson completions per user in any rolling hour (no minimum lesson time, no daily XP cap), and the voice (speech-to-text) allowance is 120 requests a day.
- **Crash reporting**: Sentry on web, iOS and Android, production builds only, with no user identity, no IP storage and no session replay.
- **Gamification**: XP, streaks, streak freezes, hearts (regenerate over time, or earn back via a perfect lesson / a streak milestone / clearing the review queue / spending XP; the server refuses to start a lesson at 0 hearts and the apps offer "Review instead"; since build 62 the server also charges the misses an app did not report, `SERVER_HEARTS` on by default, and Alphonso Pro has unlimited hearts), streaks and daily activity counted on the learner's own local day (build 62), leagues (five tiers, shown to learners as Sprout, Sapling, Grove, Treetop and Summit; the database keys are unchanged), achievements, friend duels + open/stranger duel matchmaking, weekly challenges, persistent teams (weekly-XP competition plus a shared weekly team mission), and a season ladder (weekly promotion/demotion cohorts, separate from the permanent league)
- **Friends**: invite-link based, with a friends leaderboard scope; a `friend_activity_events` feed (lesson completions, streak milestones, league promotions) and nudge-a-friend, both native-only (iOS and Android, not on web; see "Native iOS app" below)
- **Leaderboards**: global, friends, and country rankings; overtake detection and a weekly recap, both native-only (iOS and Android)
- **Themes**: 2 user-selectable themes on every platform (Royal, the default, with a light and a night look, and Meadow, which is light only — `/profile`), synced to the account and persisted locally
- **The round-6 look** (web, iOS and Android; (unverified: whether the native apps have been run on a physical device)): one design-token source (`design/tokens.json`, Royal and Meadow palettes, light and night, bundled Bricolage Grotesque and Figtree fonts) behind every screen. Lessons play in the unit's painted room with Alphonso reacting; a new learner gets an 8-question first run (name, course, language, country, goal, level, daily time, age range, interests), a taste of two real questions and a plan before sign-in, then picks one of 16 animal profile pictures (presets only). The Profile page shows streak, XP, words, a week ring, minutes spoken, a 3-month heat map, records, weak spots and a shareable image. Age is stored as a range, and a learner who chooses Under 13 is stopped on the device with nothing sent.
- **Practice hub with stars**: scenarios and story campaigns in their rooms, a "Today's pick" that practises your top weak spot, "Continue", and 1 to 3 stars per call that the server awards (finished; 80% right; all right, 4+ words each, no English). Alphonso speaks his opening line, and Hector greets you by name when a call opens.
- **Sound effects**: nine short CC0 sounds (right, wrong, complete, taps, call start and end) with a Settings switch; they never play over a voice.
- **Listen, redesigned** (build 61): a rooms shelf with a "continue listening" card, a painted room per folder with how far through it you are, a folder view (finished, in progress, new), a mini player and a full-screen player (back 15, forward 30, transcript; speed on web). Your place in each episode is saved to your account (`listen_progress`). Build 62 adds transcript follow-along (the current line is highlighted and tap-to-seek, for all 16 episodes), a sleep timer (15, 30, 45 minutes or the end of the episode) and swipe to close. **Library and the Watch shelf** (#499, merged 2026-11-13; in build 63 once it is cut): the Listen tab is now **Library** on web, iOS and Android (the route stays `/listen`, so deep links and stored ids are unchanged). It holds the podcasts and a **Watch** shelf of short vertical Alphonso tutor videos for the learner's course. A video opens in a captioned player (captions on by default, scrubber, speed), remembers where you stopped, and ends with one tap to a matching lesson, Talk or campaign; videos are also a stop kind on Your learning path. The owner uploads and publishes videos with `scripts/video-tool.ts` (`add`, `publish`, `unpublish`); `docs/VIDEO-PLAYBOOK.md` describes how the videos are made and how they reach the app.
- **Explain in my language** (build 62, web, iOS and Android): a short why in the learner's own language, only when asked: an "Explain in <language>" chip on a wrong answer and on word cards, "Say that in <language>" under Practice and Hector replies, and a Settings section (My language, and Tap to explain / Always show / Target language only). Lesson text stays 100% in the course language. It goes through `POST /api/explain` (consent, the owner AI switch, its own quota of 40 a day; Hector replies need Pro), explanations are cached per item and language in a server-only table, and right-to-left languages are laid out per block.
- **Your learning path** (build 62, web, iOS and Android): a personalised roadmap built once on the server (`/api/learning-path`): a weekly mix of lessons, podcasts with their quiz, practice talks and story scenes, today's list, the road to your goal with dates from your own pace, three recovery choices when you are behind, a week view, "Why this mix", per-type switches (lessons cannot be switched off), a rest day you pick (or none), and a My path card on Profile. No migration: the switches live with the first-run answers. Every path stop opens on iOS too.
- **Podcast quiz mistakes go to review** (build 62): a missed podcast question becomes a spaced-review item on every platform (migration `20261112140000`).
- **Optional usage analytics** (build 62): off until you agree (the cookie banner on web, a neutral step after sign-in on iOS and Android, plus a Settings switch). PostHog, US region, anonymous only: no name, email or account id, no autocapture, no session replay. Under-13 devices never send. The project key is not in this repo (`VITE_POSTHOG_KEY`).
- **Staff console** (the admin app): roles (owner, support) with named scopes, an append-only record of every staff action with a required reason (every sensitive action needs a reason in SQL), a learner search and learner page (no payment details or answers), notes, gifting and ending Pro through RevenueCat, block (no social features) and ban (no sign-in), enforced in every place learners meet, and deleting an account. Phase 2 (in-app Help chat with Miya, the AI support agent, always labelled AI, and a support inbox) and phase 3 (a numbers dashboard) are built. The console screens (Home, Support, Users, Numbers, Staff, Reports, Action record, Health, Sign-in, Podcasts) were rebuilt in #684 to #703; every admin route sits under `src/lib/console-no-hardcoded-data.test.ts` and its `LEGACY_ROUTES` list is empty. Design: `docs/archive/2026-11/2026-11-13-admin-console-and-support-design.md`.
- **Interactive stories**: stories with a comprehension check, 47 published, 38 of them branching (14 en, 12 fr, 12 es) plus 9 linear, including the "Mona's New City" series with its French and Spanish editions (#691). Progress is saved through `save_story_progress` and the check is graded on the server (`complete-story-check`, `finish-branching-story`).
- **Learn and Profile layout** (build 61): Learn pins your current unit at the top and folds finished units; Profile has Overview, Progress and Social tabs, with settings at the bottom of Overview.
- **Skills radar and learning minutes** (build 61): a five-skill radar (listening, speaking, vocabulary, grammar, reading) that appears once there are at least 3 skills with 5 answers each, week rings that count your daily goal in learning minutes, "words mastered", and your rank in this week's league. These are stored as daily totals and per-skill counts only; your time zone is used to show dates, streaks stay on UTC days.
- **Hector remembers on the web**: the web Hector call is primed, on the server, with your own open weak-spot labels, as on iOS.
- **Minutes spoken**: the daily total of seconds you spoke in practice is kept (the number only, never audio or text) and shown on your Profile.
- **iOS navigation** (Phase 0, 2026-09-24): five tabs — **Learn · Library (called Listen until #499) · Practice ·
  Hector · Profile**. It was seven, and iPhone renders five before collapsing the rest
  into the system "More" list, so Achievements was already buried. League, Friends and
  Achievements now live behind **Profile**; the **review queue** is a row at the top of
  Learn with a due-count badge on the tab (Settings also keeps its gear on Learn).
  **Listen is real as of Phase 1b** (2026-09-24), so the Phase 0/1b release constraint is
  lifted: browse the folder tree, play an episode, keep playing with the screen locked
  (lock-screen and Control Center controls included), and resume where you left off —
  including across to the web app on the same account. (Phase 3 later added the
  explicit offline download described under Listen above.) See
  `docs/archive/2026-09/2026-09-24-podcast-phase0-ios-tabs-design.md` and
  `docs/archive/2026-09/2026-09-24-podcast-phase1b-ios-design.md`.
- **Native iOS app** (`ios/`): "Learn with Alphonso" — auth, lesson player, review queue, leaderboards, friends, achievements/leagues, push-notification-style local reminders, offline-first lesson completion/review grading, and AI-conversation weakness detection (Hector + free mode both feed the review queue). Has its own theme system (`ios/LearnWithAlphonso/Sources/DesignSystem/`) with 2 themes, Royal (the default) and Meadow (fonts, oklch-accurate palette, the hard-shadow pressed-button effect), applied across every screen, with an in-app picker (Settings, from the Learn tab) that syncs to the same `profiles.theme` the web app reads — see the "Native iOS app" section below and `docs/archive/2026-09/2026-09-17-native-ios-app-design.md` (original 3-theme port) / `docs/archive/2026-09/2026-09-23-ios-canopy-theme-redesign-design.md` (Canopy)

## Content

Counts re-derived 2026-11-22 from the production database (`lessons` joined to
`units`, and `questions`); `AGENTS.md`'s Content Structure table carries the same
lesson numbers.

| Course      | A1  | A2  | B1  | B2  | C1  | Total lessons | Total questions |
| ----------- | --- | --- | --- | --- | --- | ------------- | --------------- |
| **English** | 137 | 119 | 119 | 117 | 117 | **609**       | 4,644           |
| **French**  | 115 | 133 | 133 | 115 | 115 | **611**       | 4,395           |
| **Spanish** | 115 | 143 | 119 | 117 | 116 | **610**       | 4,390           |

13,429 questions in all. Since #692 (tooling) and #700 (content), live 2026-11-22, every lesson can carry extra listening, speaking and translation questions: 3,598 extras (ids containing `lx1`, `sx1`, `tx1`) in 1,500 of the 1,830 lessons. #701 makes lesson completion accept the previous lesson version during a content changeover, so a lesson started before the change can still be finished. Lessons are unlocked on the server: a learner can start only lessons they have unlocked (#688).

English pulled ahead of parity on 2026-09-24: it gained three question
types — **listening comprehension**, **speaking practice** and **free-form
translation** — with 125 questions each (one pack per CEFR band, 25 lessons
per type). Speaking questions show a phrase, record the learner saying it,
and grade the speech-to-text transcript tolerantly: a transcript spells the
same utterance differently run to run, so "she's a doctor" and "she is a
doctor" both count. Translation questions describe an idea ("Ask someone
their name") and let the learner write it themselves, accepting any of a
curated list of wordings — and, for a valid wording the list did not
anticipate, asking an AI grader.

**French phase 2** (`docs/archive/2026-09/2026-09-24-french-phase-2-question-types-design.md`)
closed that type gap, one PR per generator change / question type: the
shared generator (`bank-engine.ts`) now knows all three new kinds, and
French has **translate**, **listening**, and **speak** content (375 new
questions, 125 each) — full question-type parity with English. Speak
required its own French speech-normalisation module
(`spoken-answer-fr.ts`), hand-kept in sync across all three code ports
(TS/Deno/Swift) the same way English's `spoken-answer.ts` is, because
French elision is a phonological rule with no relationship to English's
auxiliary-verb-contraction rules — see that module's header comment.
**Spanish's own phase 2**
(`docs/archive/2026-09/2026-09-25-spanish-content-audit-design.md` §6-7)
followed the same one-PR-per-question-type shape, all four PRs now
merged: `bank-engine.ts` needed zero Spanish-specific changes (verified
against real Spanish content, not inferred from French); **translate**
content (125 questions) in Latin American Spanish (`tú`/`usted`/
`ustedes`, no `vosotros`/`vos` — measured against the existing bank
rather than chosen from preference); **listening** content (125
questions) using Spanish minimal pairs across seseo, b/v and yeísmo
mergers, measured (not assumed) at 96.0% confusability, matching
French's own benchmark; and **speak** content (125 questions) plus its
own speech-normalisation module (`spoken-answer-es.ts`, hand-kept in
sync across TS/Deno/Swift the same way French's is) — Spanish's
phonology needed different rules than either sibling (no elision like
French, but a categorical silent-h rule neither English nor French
needs). Spanish now has full six-type parity with English and French. At the time it had
583 lessons / 2,915 questions; generated practice packs (#319) later grew French to 611 lessons and Spanish to 610 (the table above).

Content correctness (grammar, natural phrasing) for French and Spanish
has had no native-speaker review pass (there is no native teacher; the
content closure project reviewed all items by other means, see
`docs/OPEN-ITEMS.md`); both courses are structurally complete.

## Spaced Repetition System

The app uses an SM-2-style algorithm (with two deliberate departures from
vanilla SM-2, added 2026-09-20 — see `src/lib/srs.ts`'s doc comments) to
schedule review of missed items:

- **Wrong answer**: repetitions _halve_ (not reset to zero), ease
  decreases, a lapse is recorded — one slip no longer erases arbitrarily
  much earned progress, a well-known real weakness of vanilla SM-2
- **Correct answer**: interval grows (1 day → 3 days → interval × ease ×
  an overdue-growth bonus), item retires after 4 clean repetitions in a
  row. The overdue-growth bonus rewards successfully recalling an item
  well past its due date (the "spacing effect") — capped at 1.5x so one
  very-overdue review can't cause a wild interval swing
- **Review queue** (`/review`): due items shown oldest-first; the learn page shows a live due-count badge

## Development

### Prerequisites

- [bun](https://bun.sh) (this repo uses bun's lockfile and `bunfig.toml`; npm/yarn aren't tested against it)
- A Supabase project (for local dev against a real backend) — see `ARCHITECTURE.md`'s "Applying migrations" note if you're standing up a fresh one

### Setup

```sh
git clone <this-repository-url>
cd <repository-name>
bun install
cp .env.example .env  # fill in your Supabase + AI provider keys
bun run dev
```

### Environment Variables

See `.env.example` for the full, commented list. Summary:

```
SUPABASE_URL / VITE_SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY      # server-only, never VITE_-prefixed
OPENROUTER_API_KEY             # chat (openrouter.ai)
LLM_CHAT_MODELS                # optional ordered, comma-separated model list; default anthropic/claude-haiku-5.5
LLM_PROVIDERS                  # optional host allowlist (OpenRouter provider.only); default anthropic
REVENUECAT_SECRET_API_KEY      # v1 secret: Pro status for Hector, /api/pro-status, account erasure
REVENUECAT_V2_SECRET_KEY       # v2 secret: web price (/api/pro-offering) and cancelling web billing on account deletion
REVENUECAT_PROJECT_ID          # RevenueCat project id for the v2 API
REVENUECAT_WEB_PRODUCT_ID      # RevenueCat id of the Web Billing Pro product (price + trial)
REVENUECAT_WEB_PURCHASE_LINK   # Web Purchase Link with the trial (https://pay.rev.cat/<token>)
REVENUECAT_WEB_PURCHASE_LINK_NO_TRIAL # required: link with no trial, for learners who already had Pro
REVENUECAT_WEB_YEARLY_PRODUCT_ID # optional yearly plan; set all three YEARLY_* or none (partial = monthly only)
REVENUECAT_WEB_YEARLY_PURCHASE_LINK
REVENUECAT_WEB_YEARLY_PURCHASE_LINK_NO_TRIAL
DEEPGRAM_API_KEY               # TTS/STT (deepgram.com)
STT_DAILY_AUDIO_SECONDS        # optional: daily voice seconds per learner (default 1200)
STT_MAX_CALL_SECONDS           # optional: longest single recording in seconds (default 120)
LESSON_SESSION_SECRET          # signs lesson-session tokens (also an Edge Function secret)
VITE_TURNSTILE_SITE_KEY        # optional: Cloudflare Turnstile site key (public); shows the captcha on the web email forms
VITE_POSTHOG_KEY               # optional: PostHog project key; unset = analytics off (iOS: Info.plist PostHogKey, Android: BuildConfig, both from the POSTHOG_PROJECT_KEY secret)
ADMIN_REQUIRE_AAL2             # admin deployment: an authenticator code is required on every staff session unless this is exactly "false"
SERVER_HEARTS                  # optional: shadow or off to opt out of server hearts; unset enforces (Edge Function secret too)
```

The hearts gate defaults on and is turned off only by the literal value
`false` of `ENFORCE_HEARTS_GATE`. `SERVER_HEARTS` enforces unless it is exactly `shadow` or `off`. AI consent has no environment switch: every AI endpoint enforces it (after the owner's AI switch in `admin_settings`, before quota). Crash reporting (Sentry, production only) needs no variable: the public DSNs are committed, and `SENTRY_DSN` / `VITE_SENTRY_DSN` only override the web one (`docs/sentry-crash-reporting.md`).

### Available Scripts

```sh
bun run dev        # Start the dev server
bun run build       # Production build
bun run preview     # Preview a production build
bun run lint         # ESLint (includes eslint-plugin-jsx-a11y)
bun run format      # Prettier --write
bun run test         # Vitest (data/lib/components/hooks/routes/supabase integration)
bun run test:coverage  # Same, with v8 coverage report — see AGENTS.md's Testing section for the current %
bun run test:e2e    # Playwright + axe-core (e2e/*.spec.ts) — needs a running dev server
```

CI (`.github/workflows/ci.yml`, workflow name "CI") has these jobs on every
PR and push to `main`: `lint-and-typecheck` (lint, typecheck, the Vitest
suite, and a check that the bundled iOS content is up to date),
`dependency-audit` (advisories in the locked packages; reported, not blocking),
`admin-build`, `web-build`, `e2e` (Playwright + axe-core), `e2e-signed-in` (a signed-in journey against a local Supabase stack; advisory), `deno-tests`,
`ios-swift-tests` and `ios-app-build` (a real `xcodebuild` of the app target,
plus a check that RevenueCat resolved to the pinned version, both on a macOS
runner). On pull requests, `types-gen` (named "Supabase types match the migrations")
regenerates the Supabase types and `types-push` commits the result to the PR when
they were stale. On a push to `main`, `deploy-supabase` applies the migrations,
redeploys the Edge Functions and seeds the curriculum data (the "Seed curriculum
data" step, so nobody runs the seed by hand) once `lint-and-typecheck`, `web-build`,
`admin-build`, `e2e` and `deno-tests` pass; then `types-fresh` compares the types
against production, `regenerate-supabase-types.yml` is the safety net that
regenerates them, and `promote-web` moves the production domains to that commit's
Vercel build. `main` is protected by a ruleset (no deletion, no force-push) that
requires ten checks: `lint-and-typecheck`, `web-build`, `admin-build`, `e2e`,
`deno-tests`, `ios-swift-tests`, `ios-app-build`, "Supabase types match the
migrations", and the Android CI jobs "JVM tests and lint" and "Instrumentation
tests (API 34 emulator)". `uptime.yml` checks six public endpoints
every 15 minutes (see `docs/operations.md`). The Android
app has its own pipeline (`android-ci.yml`), and the release, App Store
Connect and QA tooling lives in manually-dispatched workflows (for example
`ios-release.yml`, `asc-release-ops.yml`, `capture-app-store-screenshots.yml`,
`build-simulator-app.yml`, `ios-ui-compat.yml`); `vocab-image-links.yml` runs on
the PRs that touch the photo data and weekly.

## Deployment

Production is Vercel: the web app is `learnwithalphonso.com` (`www.` redirects
to it; the older `learn.alphonsoecosystem.app` is still attached to the same
project and serving), project `learnwithalphonso` in the Vercel dashboard
(renamed from `english-buddy-app-33` on 2026-09-20 when the Git connection was
fixed after the org transfer; `english-buddy-app-33.vercel.app` now redirects).
The Supabase API is served on the custom domain `api.learnwithalphonso.com`.
Vercel builds every `main` commit; the `promote-web` job in `ci.yml` then points
the production domains at that commit's build, only after `deploy-supabase` has
applied the migrations and functions the new code calls (owner steps:
`docs/ENV-SETUP.md`). If that ever fails, deploy manually as a fallback:
`vercel deploy --prod --token=<token>` from a clean checkout of `main` (a
`.vercelignore` keeps this scoped to the actual app, excluding `ios/`,
`docs/`, `supabase/functions/`, and any local
nested local worktree directories). See `ARCHITECTURE.md`'s "Known rough edges" for
the full story and
`AGENTS.md`'s Deployment section for Supabase (migrations/Edge
Functions, a separate manual step from this).

## Native iOS app

"Learn with Alphonso" (`ios/`) shares this repo's Supabase project for
auth/lessons/progress — one account, not a separate system. Built and
CI-verified compiling (a real `xcodebuild` on a macOS GitHub Actions
runner, `ios-app-build` in `.github/workflows/ci.yml` — there is no local
Xcode/macOS in this development environment, so that CI job is the only
compile verification that exists):

- **Theme system** (`Sources/DesignSystem/`): two themes, Royal (the default) and
  Meadow (Royal has a light and a night look following the system; Meadow is light only, even in
  Dark Mode) — bundled variable fonts
  per theme resolved
  to a specific weight/optical-size via CoreText rather than static
  files (none of the font families ship those), oklch-accurate
  color palettes, and the `.hard-shadow` pressed-button effect —
  applied across every screen, switchable in-app (Settings, from the
  Learn tab) and synced to `profiles.theme`.
  `.preferredColorScheme` is pinned to whichever theme is active so
  system-styled chrome (nav titles, empty states) stays legible
  regardless of the device's own Dark Mode setting. Before this, the
  app had no design system at all and rendered as stock SwiftUI
  throughout
- **Mascots**: Alphonso (the app's own namesake/host) and Hector (the
  Pro AI tutor) both have real character portraits now — Alphonso
  greets you on sign-in and shows up with an explanation whenever a
  lesson/review answer is wrong (`AlphonsoTipCard`); Hector has his own
  portrait on his sign-in step and a small avatar beside his chat
  bubbles during conversation. Deliberately Alphonso, not Hector, for
  free wrong-answer help — Hector is Pro-gated
- **Sign-in**: Apple's own "Continue with Apple" button, Google, or an emailed
  six-digit code (resend with a 60 s countdown, a different-email escape, an
  expired code told apart from a wrong one). A brand-new account then sees the
  one-time public-name step (prefilled from the Apple or Google first name,
  checked live against the server filter; Skip keeps a `Learner-XXXX` handle),
  and onboarding can never show an empty screen. Signing out or deleting the
  account clears the offline queue, caches, scheduled reminders, push token
  and RevenueCat identity so nothing leaks to the next account
- Lesson browser, lesson player (six question types), SM-2 review queue
  (never blank: the whole due queue is resolved against bundled content before
  anything is shown), progress sync (XP/streaks/hearts)
- **Free** AI conversation: 12 roleplay scenarios and 13 story campaigns in English,
  French and Spanish against this repo's own `/api/chat`/`/api/tts`/`/api/stt`
  (same backend the web app uses). One shared voice engine drives every mic
  screen, so a tab switch can no longer leave the microphone dead; every
  assistant reply has "Report this response"; AI features need the account's
  AI consent (Profile, Settings, AI features)
- **Pro** (auto-renewing subscription via RevenueCat; the paywall shows the
  StoreKit title and price, never a hardcoded one, with a loading skeleton, a
  Try again state and Terms/Privacy links; a plan picker puts a yearly plan
  first with its saving when the offering has one, and each purchase records
  which screen opened the paywall): "Hector" — a second AI
  conversation mode, same backend and account as everything else in the
  app (decoupled from AlphonsoCompanion's separate Cloud Voice system
  2026-09-27; no separate sign-in anymore). Hands-free mode (iOS) lets the
  learner talk without holding the button, also with the screen locked,
  and pauses itself on silence, noise or an interruption
- **Weakness detection**: after either conversation mode ends (4+ turns),
  the AI model identifies up to 3 grammar/vocabulary weaknesses and adds
  them as gradable multiple-choice items to the same SM-2 review queue —
  the same `review_items` table, discriminated by a new `source` column
  (`"lesson"` vs `"weakness"` vs `"saved_word"`) rather than a separate table
- **Save any word**: tap a word in an assistant reply (Hector, Practice or Campaign), save it with
  its sentence (`POST /api/define-word`, one AI call, own `define`
  quota), and it joins the same review queue as a self-contained
  `saved_word` multiple-choice card, first due the next day. Hector,
  Practice and Campaign replies, lesson and review
  explanations (all words in English, proven course-language spans in French and Spanish), and podcast transcripts (saved under the episode's own course), on iOS, Android and the web (web: `SaveWordProvider` +
  `TappableText`, one confirmation dialog that tells the learner what is sent before sending it)
- **Learning goal**: pick "finish B1 by <date>" on the Learn page; the server works out lessons a week, on track / ahead / behind, and a suggested date. One computation (`planGoal`) behind `/api/learning-goal`, rendered by web, iOS and Android
- **Leaderboards** (global/friends/country, weekly/all-time): overtake
  detection (in-app toast) and a weekly recap sheet
- **Friends**: invite-link based, an activity feed, and nudge-a-friend
  (deliberately the weaker polling-based V2 version, not real push — see
  `ARCHITECTURE.md`)
- **Achievements/leagues**: browse screen + unlock celebrations
- **Team mission**: every team of two or more gets a weekly shared goal (members x 4 lessons); reaching it pays each
  contributing member +50 XP and a "Team player" badge. One server function (`get_team_mission`) behind web, iOS and
  Android; no cron. Language buddies (friend pairing, opt-in matching, a shared weekly goal, preset messages only) are
  built on web, iOS and Android: `docs/archive/2026-10/2026-10-06-study-together-design.md`
- **Teams, weekly challenges, open duels, season ladder**: persistent
  teams with weekly-XP competition (private teams are join-by-code only and are not listed on the board or readable by non-members); fixed weekly solo goals plus
  stranger-matchmaking duels (alongside friend duels); a weekly
  promotion/demotion season ladder distinct from the permanent league
  tier — linked from Leaderboards, real push (not push-style local
  reminders) planned as a fast-follow for whichever of these gets
  real usage first
- **Offline-first**: lesson completion and review grading both queue
  locally (SwiftData) and sync when connectivity returns. The queue never
  jams: transient failures (offline, timeout, 5xx, 429) back off up to 6 hours
  and are retried forever, only a permanent rejection goes to a dead-letter
  table, a finish refused at 0 hearts waits for a refill, and a lesson that
  could not be saved is announced on the Learn tab. Two edge cases are
  deliberately unsolved and documented in `ARCHITECTURE.md`
- Local (not push) notification scheduling: streak reminder, due-review
  nudge, weekly leaderboard recap; since #798 one planned daily set that
  follows the learner's notification settings (Settings > Notifications)
- Code signing via an App Store Connect API key (`.github/workflows/ios-release.yml`,
  manual trigger) — no interactive Apple ID login needed anywhere in the
  pipeline. App Store Connect app record exists ("Learn With Alphonso",
  bundle `com.obsidianmedia.learnwithalphonso`). The checked-in project is
  version 1.0, **build 79** (#902, on TestFlight, not submitted; App Store version 1.0 still has build 50 attached; `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` in
  `ios/LearnWithAlphonso/project.yml`). Build numbers are set by hand, twice
  (app and widget), and **must be bumped before each upload** — App Store
  Connect rejects a duplicate and `ios-release.yml` fails an upload whose build
  number is not above App Store Connect's latest. The app is iPhone-only and
  its home-screen name is "Alphonso".

See `AGENTS.md`'s Key Files table for the full file-by-file breakdown,
and `ARCHITECTURE.md`'s "Native iOS app" section for how it's wired to
the backend(s).

## Native Android app

`android/LearnWithAlphonso/` is a Kotlin + Jetpack Compose app, on `main`
since 2026-10-01, sharing the backend, content and account with web and
iOS. All five plans are merged: auth, Learn, lessons, review, placement,
hearts/XP/streak, offline sync, themes and settings; social (League, Teams,
Friends, Duels, Achievements); audio, AI and Pro; podcasts, notifications,
push and a widget; and the signed-release workflow. It is **not on Google
Play yet**: the Play app record, the subscription and the RevenueCat Android
public key (the GitHub secret `REVENUECAT_ANDROID_PUBLIC_KEY`) and the Play
service account (`PLAY_SERVICE_ACCOUNT_JSON`) are owner-gated, and still open on 2026-12-04 (`android/LearnWithAlphonso/OWNER-SETUP.md`). Since
2026-10-17 it has the newer iOS work too (AI consent screen, public-name step,
hearts gate, report an AI reply, French and Spanish conversations, offline-sync
and podcast-player reliability, save any word including French and Spanish
lessons, the notification card after the second lesson, Sentry, the podcast quiz); (unverified: physical-device status, the owner's list is
`android/LearnWithAlphonso/DEVICE-CHECKLIST.md`). Build with the Gradle
wrapper (`android/LearnWithAlphonso/TOOLING.md`); CI is
`.github/workflows/android-ci.yml`. See `android/LearnWithAlphonso/README.md`.

## Project Structure

```
src/
├── components/          # React components (AppShell, icons, SegmentedControl, HeartsModal, ...)
├── data/                # Curriculum, levels, lesson bank, achievements, courses
├── hooks/                # Custom React hooks
├── integrations/         # Supabase clients (client.ts, client.server.ts, auth-middleware.ts)
├── lib/                  # Progress store, server functions (*.functions.ts), SRS/XP pure-math modules
└── routes/                # File-based routes (TanStack Router)
    ├── api/               # Server routes: AI (chat, TTS, STT, hector-respond, define-word,
    │                      #   generate-practice, grade-translation, analyze-weaknesses, call-recap, explain),
    │                      #   learning-goal, learning-path, practice, learner-profile, tutor-memory, support/ (Help chat),
    │                      #   app-config, account export/delete, apple-link, internal/ (report-notify,
    │                      #   support-notify, maintenance; see docs/operations.md)
    └── _authenticated/    # Protected routes (learn, lesson, review, profile, league, converse, friends)
admin/                    # The staff console app (separate Vite config; `bun run dev:admin`)
e2e/                      # Playwright + axe-core E2E/accessibility tests
scripts/video/            # Alphonso tutor-video tools (see docs/VIDEO-PLAYBOOK.md)
supabase/
├── migrations/            # SQL migrations (auto-applied on merge to main by the
                            # `deploy-supabase` job — see ARCHITECTURE.md)
└── functions/             # Deno Edge Functions: the trust-sensitive write
                            # paths a native client can't run as a TanStack
                            # Start server function (complete-lesson,
                            # start-lesson-session, grade-review, send-push,
                            # get-season-status, complete-podcast-quiz,
                            # complete-story-check, finish-branching-story)
ios/
├── LearnWithAlphonsoKit/   # Swift package: content models, SRS/XP math ports,
                            # network clients -- no UI, builds on any platform
└── LearnWithAlphonso/      # SwiftUI app target (XcodeGen `project.yml`, no
                            # committed .xcodeproj) -- lesson player, review
                            # queue, AI conversation (free + Pro/Hector),
                            # RevenueCat paywall
    └── Sources/
        ├── DesignSystem/   # Meadow-theme tokens/fonts/components, applied
                            # app-wide -- see "Native iOS app" below
        └── Fonts/          # Bundled variable-font .ttf files (Bricolage Grotesque, Figtree,
                            # Baloo 2, Fraunces, Geist) with their OFL texts
```

## Documentation

- `ARCHITECTURE.md` — stack, request flow, database schema, content model, known rough edges
- `AGENTS.md` — conventions and key-file map for agents/contributors working in this repo
- `CHANGELOG.md` — versioned history (V1 web app through the current V5 batches)
- `docs/OPEN-ITEMS.md` — what is not finished yet (owner steps, decisions, device checks, open work)
- `docs/database-privileges.md` — the table-privilege model (new tables start with no client access) and how to check it
- `docs/VIDEO-PLAYBOOK.md` — how an Alphonso tutor video is made (scene still, script, voice, lip-sync, whiteboard writing, finish), with its quality checks and approval gates; the tools are in `scripts/video/`
- `docs/privacy-and-data.md` — what the optional and staff-side data is, why, how long it is kept, and how it is exported and deleted (analytics, Explain, the staff action record, time zone)
- `docs/CONTENT-PLAYBOOK.md` — required reading before any content change
- `docs/sql-probes.md` — how to execute a new SQL function as a seeded user in a rolled-back transaction before trusting it
- `docs/support-chat.md` — the Support help chat (Miya, staff scopes, reply notices, retention)
- `docs/ios-notes.md` — iOS local-notification schedule, the Listen player's background and resume behaviour, and every Question switch to touch when adding a question type
- `docs/mascot-provenance.md` — where the mascot art came from and its terms
- `android/LearnWithAlphonso/` — the Android app's own `README.md`, `TOOLING.md`, `OWNER-SETUP.md`, `DEVICE-CHECKLIST.md` and `play/` listing files
- `DEFERRED-WORDS.md` — granular postponed items too small for their own tracked task (gitignored, local-only)
- `LESSON_ASSETS.md` — the lesson assets that exist (vocabulary photos, audio, icons, sound effects) and the vocab-image pipeline
- `THIRD_PARTY_NOTICES.md` — licences of the third-party fonts, icons, photos, sounds and libraries that ship in the apps
- `docs/ENV-SETUP.md`, `docs/operations.md`, `docs/security.md` — owner setup steps, uptime and operations, and the security notes
- `docs/archive/` — historical records (delivered plans, audits, retros); the index is `docs/archive/README.md`
- `docs/superpowers/specs/` and `docs/superpowers/plans/` — design docs and implementation plans for major features (curriculum DB schema, the `complete-lesson` Edge Function, the native iOS app, theme foundation, every V2 iOS feature, the podcast library, study together). They are historical records: a dated status line under a title says what was built or later changed, and the code wins over the document
- `docs/v2-kickoffs/` — gitignored, local-only briefing docs used to hand off individual V2 feature slices to fresh sessions; kept as a reference for the pattern, verify against current code before trusting one
- `docs/v3-kickoffs/` — same pattern, for whatever's next after V2 (gitignored, local-only)

A full-codebase audit is kept locally (gitignored, not in this repo) rather
than committed — it goes stale within weeks of any real development and a
committed copy calcifies into documentation people trust instead of
re-checking against the code.

## License

Private project. All rights reserved.
