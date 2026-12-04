# Changelog

Versioned history of Learn with Alphonso (repo internal name
`english-buddy-app-33`). Grouped by milestone, not strictly one entry
per PR — see `gh pr list --state merged` or `git log` for the literal
commit-by-commit history. PR numbers are given for traceability.

Coverage (checked 2026-12-04 against origin/main 090e954d): the work of #719 to #902 is grouped in the newest section (by theme, not
PR by PR; small web and native fix PRs are summarised, not each listed, and
the skipped kinds are named there); the sections below were last checked 2026-11-25
against 236cb8f1 for every merged
PR through #717 is either described below or deliberately skipped (docs
and chore PRs, listed by number in the newest section). The newest
section is grouped by theme, not by PR; older sections are grouped by
milestone. Entries are a record of _when_ something shipped and what the
PR said, not a spec: addresses, counts and theme names in older entries
are as of their date (since #702 the web is `learnwithalphonso.com`, and
there is no Meadow night theme), so re-check the actual code for _how it
works now_. The file is not auto-generated and can fall behind again.

## Unreleased

### Rehearsals, notifications, Journeys, night mode and the UI/UX batch (2026-11-26 to 2026-12-04, #719 to #902; builds 76 to 79)

Sources are the PR bodies and the code at 090e954d. Swift and Kotlin changes compile in CI only unless a PR says otherwise; no simulator, emulator or real-device pass is recorded for this work except the push check below. Not listed: documentation-only PRs (#719, #764, #807, #816, #848), generated-types commits and CI or test-stability PRs (#823, #854, #895, #804). Confirmed by the owner on a real iPhone on 2026-12-03: push notifications work end to end.

**Builds**

- **Build 79 (#902; TestFlight only, not submitted).** `CURRENT_PROJECT_VERSION` 78 to 79 (both places in the iOS `project.yml`). Carries #820 to #901: Journeys screens on iPhone (behind the server switch), night mode across lessons, first run, the path, Practice, the call sheet and the Hector upsell, tap to talk and hands-free on every voice screen, Settings > Manage subscription and Restore purchases, Pro checks that no longer show the paywall or hearts while loading, no duplicate sign-in at launch, streak-freeze explanations, notifications asked once on first launch, and iPhone readability, retry and toast fixes.
- **Build 78 (#819; TestFlight only).** `CURRENT_PROJECT_VERSION` 77 to 78. Notifications and rehearsal reminders (#794 to #818): see below.
- **Build 77 (#793; TestFlight only).** `CURRENT_PROJECT_VERSION` 76 to 77. Rehearsals (start one from Learn, Your phrases with Say it, How you spoke); the What to Test text drops the goal-tag and weekly-quest steps.
- **Build 76 (#766, 727497fe).** The entry below says "prepared"; the release PR landed as #766. Build 75 (#746) and 74 (#733) are below.
- App Store version 1.0 still has build 50 attached.

**Journeys, rehearsals v4 (all OFF behind server switches; #820 to #860)**

- A journey is a hand-written list of 4 to 8 steps (rehearsals plus lesson steps) planned against one real date. Tables `journeys`, `journey_free_used`, `journey_shares` (migrations `20261205100000`, `20261205110000`); one active journey per learner; a journey step is a rehearsal outside the cap of 3 (#822); rules and plan in `src/lib/journey-rules.ts` and `journey-plan.ts` (#821); API `/api/journey` behind `JOURNEYS_ENABLED` (#826); clients on web (#831, #835, #837, #845), iPhone (#830, #838, #839) and Android (#832, #842, #843); voices (#828); language variety and safety checks (#827); export, deletion and access checks (#844); counts-only usage events (#849).
- Templates: Moving to Québec (fr-CA) and New job in Spain (es-ES) as drafts (#824), then "Job interview in English" (en-GB; #858 draft, #860 approved on an AI-panel review, 6 items, 0 defects). The shared Learn card now reads "Got a big conversation coming up? Plan it." with a visible "Plan a journey" button (#857, #860).
- Shared summary by link (`/j/<token>`; #834, web #846, iPhone #850, Android #852; legal text #820). Copy-only on every platform: iPhone (#882) and web (#887) dropped "Send link" after the owner's decisions; the address is shown once and hidden while the screen is recorded (iPhone). Stop sharing is reliable after Create (#857) and asks first on iPhone (#870, #896).
- Not live for learners until the owner flips the switches (`docs/operations.md`, `docs/ENV-SETUP.md`).

**Notifications and reminders (#795 to #819, #859)**

- Preferences and planner on the server (#795; migration `20261204110000`), settings on web (#797), iPhone (#798) and Android (#802), one gate for server pushes shipped OFF (#803; migration `20261204120000`), one rule for the rehearsal reminder with shared fixtures (#809), push taps open the right screen (#806 iPhone, #812 Android), ask in context (#805, #810), a daily reminder for the nearest rehearsal (#811 iPhone, #817 Android).
- **Owner decision 2026-12-02, reverses #349:** ask once on first launch (#859, iPhone and Android): a one-time explanation screen as the last onboarding step, then the system prompt; the in-context cards remain only as a fallback for "Not now".
- Trial-ending reminder sweep: stop on auth errors, never re-read the same failures (#791); the email is still off.

**Rehearsals (OFF by default; #755 to #818)**

- Server foundation and the conversation stage (#755), three stages, run memory and follow-up (#756), path item and web screens (#762), iPhone and Android screens with help and privacy text (#763), a per-account switch, auto-close and usage counts (#769), quick-start presets (#772 to #774), the partner adjusts to the learner (#777), your phrases (#778, #779, #786, #787, #792), how you spoke (#775, #776, #780), practise with Hector and a hard mode (#781 to #783), choose your partner before every stage (#789), the pause note (#788, #790, #785), more than one active (Pro 3, free 1; #794, #796, #799, #801; migration `20261204100000`), an example that fits the event and a keyboard that stays out of the way (#871).

**Learning path and lessons**

- Learning path v2 (#752, #753, #765): a suggested path for everyone, a "Fix before it sticks" card, weak spots per course including French and Spanish.
- Goal-flavoured question variants for A1 and A2 in English, French and Spanish (#754, #757 to #761; migration `20261129090000`).
- Written answers: stricter checking (#709, #714), a real word is a different word, not a spelling slip (#740), curly apostrophes and extra spaces accepted on iPhone and Android (#732).
- Leaving a lesson or the placement test asks first once an answer is in, and leaving placement is no longer "placement taken" (#878); typed answers, TalkBack text, reorder state and the verdict sheet fixed (#880).
- Streak freezes: an explainer sheet, a "your streak was saved" card (migration `20261206100000`) and a zero-freeze line (#861).
- Hector remembers each call, saves it once and starts fresh on Call again (#745, #746, #748); practice-call memory is free for everyone (#749); weekly quests have a Claim button (#747).
- Weekly seasons and challenges are settled in the sweep and profile days are booked in the lesson transaction (#749); audit fixes (#751).

**Night mode, Pro and voice**

- Every screen follows the theme, night included (#879, #881, #889, #899, #900); a new `edge` outline role and a lighter Royal night `ink-faint` (#881).
- Pro is a three-state read: nothing is locked, charged or walled while it is unread, a retry repeats the login and a failed read keeps the last known value (#866, #883, #892, #893); Settings gets Manage subscription and Restore purchases on iPhone and Android (#867).
- Every talk button is hold to talk or tap to start and tap to stop (#868, #896); hands-free on the one-shot exercises with one shared setting and a 2-second auto-advance (#890, #894).
- Web: desktop layout with a sidebar and a faster, always-spoken Hector (#715 to #717), a desktop Hector paywall in the sidebar (#891), accessibility landmarks, one focus ring, bigger tap targets, no dead ends and clearer loading (#873 to #877, #886), signed-out pages follow dark mode (#879), fixes from the final QA pass (#720, #723, #728, #744).
- iPhone and Android polish: retry, toasts and a steadier first run (#869), gold buttons (#870), readability and reach (#872), keyboard and screen edges (#863), readable text and labels (#864), design polish (#865), calls and polish follow-ups (#896), one ellipsis style (#884; owner decision), a full-screen message for suspended accounts (#729).

**Content, podcasts and operations**

- Podcast quizzes for every published episode: rounds r46 to r52 (#862, #888, #898, #901; migrations up to `20261211100000`); 108 episodes published (83 en, 12 fr, 13 es) with 754 quiz questions (read-only SELECT, 2026-12-04). Two-voice dialogue support in `scripts/podcast-tool.ts` (#897); 36 Maya and Leo episodes re-voiced.
- Draft podcast audio and draft video files are kept out of the public bucket (#737, #743); short `/r/<code>` invite links (#738).
- App Store: new screenshots (#727, #731, #734), listing copy and What to Test updates (#721, #767, #768, #770), `asc-release-ops` can add a beta-approved build to external TestFlight groups (#736). Vercel skips preview builds and native-only production builds (#771). `cross-spawn` pinned to 7.1.2 (#855).

2026-11-17 R41: referral on iOS and Android: Profile > Social > Invite friends (native share sheet and copy, the learner's `/?ref=<code>` link, successful-referral count, reward explainer, the monthly-limit state) and a manual "Got an invite code?" field that calls `claim_referral`; a `?ref` link that reaches the app is kept and claimed once after sign-in. No migration, no rule change; the reward is still granted only by the server on a first completed lesson (Android already completes through the same `complete-lesson` function). Deep-link capture still needs an app-link association for the referral URL (owner/infra). Not seen on a simulator or emulator.
2026-11-17 Gift a streak freeze on iOS and Android (follows #608): a snowflake button on each Friends row calls the existing `gift_streak_freeze` function (no migration), with the web's four result states (sent, friend already holds 3, already gifted today, no freeze to give) and the button off when the learner has no freeze or already gifted that friend today; the recipient sees "<name> gifted you a streak freeze!" on the Friends screen (polled like nudges, then marked read; no new push). The server decides every balance. Not run on a simulator or emulator.

2026-11-16 R14-E2: call scenes v2 and Royal-night rooms (web, iOS, Android): the call reads its own call-<scenario>.webp (12 scenarios plus the study room day and evening), lessons and campaigns keep the old room files; learn, hector, listen, profile and practice scenes swap to night-<scene> in Royal night only (Meadow and Lesson complete stay light, living clips unchanged); the call avatar fades out over its last 20% (no hard robe edge); web call now follows Royal night (was hard-coded light). Not seen on a simulator or emulator.
### Answer checking, desktop web, Hector voice, paywall fix (2026-11-23 to 2026-11-25, #709 to #717)

Sources are the PR bodies and the code at 236cb8f1. Not run on a real device unless stated.

- **Faster Hector replies on the web (#717, 236cb8f1).** Stage timers and a `Server-Timing` header on `/api/stt`, `/api/tts` and `/api/call-recap` (each one `[ai-timing]` log line). `/api/hector-respond` parses the body while the entitlement lookup runs and loads memory while the quota unit is spent. Opt-in split turn: a request with `split_tts: true` (web only) gets the text and correction at once plus `tts_token` and `audio_base64: ""`, and the browser fetches sentence-sized speech parts from `POST /api/tts?turn=<token>&part=<n>`. The token is an HMAC with the existing `LESSON_SESSION_SECRET` (2 minutes); a part may be spoken twice, counted in the new table `hector_turn_token_uses` (migration `20261128100000`, no client privileges, swept by `run_maintenance_sweep`). Native is untouched. No before/after latency numbers were captured.
- **Hector always speaks, and hands-free on the call screen (#716, 4e940972).** One persistent audio element for every spoken reply on the web; a refused play falls back to the device voice and a "Tap to hear Hector" button; web-only `voice_playback_failed` event; hands-free chip on Call Hector and the Practice and campaign calls, Hector starts ON after the one-time note (an explicit off is kept); `/api/hector-respond` answers 200 with text and no voice when the speech fails (`audio_base64: ""`, quota not wasted); iOS Safari fixes (one shared `AudioContext`, `audio/mp4` recorder fallback, mic errors by cause). A real-iPhone check is pending.
- **Desktop layout with a sidebar (#715, 3ecaa1f3).** Web only: phones (under 768px) unchanged; icon rail from 768px, right panel from 1024px, labelled rail from 1280px; focus mode for lessons; the Profile page has the panel too (owner decision). The panel's contents per route are one table, `src/components/shell/panel-config.ts`.
- **Tighter typo allowance in written answers (#714, 6a2c881f).** Follow-up to #709: a typo is forgiven only for 5+ letter words reachable from an accepted word by an allowed slip (one inserted or deleted letter, a neighbour swap, one consonant confusion), never by a vowel change; names, item drops and spelling remarks are handled all-or-nothing. Residual: pairs of real words one letter apart (world/word) still pass if the model labels them a spelling slip; closing it needs a per-language word list.
- **Pro plans load reliably on the paywall (#713, e0a274f4).** `/api/pro-offering` no longer returns a bare 503: `REVENUECAT_PROJECT_ID` is accepted with or without `proj`, products are matched by RevenueCat id or store identifier, the product list follows `next_page`, and each failing step logs a reason code (the 503 body carries `reason`). Env values were not changed.
- **Release: build 73 (#712, d383bc61).** See the build 73 entry below.
- **Native build 72 feedback fixes (#710, e1d91d54).** iOS Library shows French and Spanish podcasts; podcast mini bar Close button (iOS and Android); the "podcast starts playing by itself" report was hardened but its root cause was not reproduced; Say the picture drops action words and a deny list (shared/say-the-picture-deny.json).
- **Launch screen, Library podcasts, practice art, "not scored" tag (#711, 8a706f5f).** The owner's approved build 72 design picks, on web, iOS and Android; linear story covers are read from the `story-art` bucket when `<course>/<slug>/cover.jpg` exists.
- **Stricter checking of written answers (#709, 02aa9e9a).** The AI second opinion lists the required elements and which are missing; the verdict is computed in code, so the model can only make it stricter; the course language is passed in; a Deno twin and a parity test keep both copies identical. A regression file and a real-model check script were added (`scripts/translation-grader-regression.json`, `scripts/check-translation-grader.ts`).

### Platform move, admin rebuild, lesson mix and unlock, stories, convergence (2026-11-17 to 2026-11-22, #594 to #705)

Newest first within each group. Sources are the PR bodies; "not run on a device" means the PR said so. The next section down covers up to #582.

**Platform and release (2026-11-22)**

- **Build 76 (#766, 727497fe; written before the release PR, so the text says "prepared").** What is new for learners, since build 75, on iPhone and Android (web has the same changes unless noted): (1) A suggested learning path for everyone (#752): nothing is saved until you accept it, Learn shows a Today card, and a separate card for weak spots with one refresher lesson ("Fix before it sticks"), with a switch in Build my path. (2) Goal-flavoured questions (#754, #757 to #761): in English, French and Spanish, levels A1 and A2, 60 questions each are written for travel, work or school, shown with a small "For your <goal> goal" tag; the lesson, its questions and its answers do not change, and "exam" and "fun" goals see the usual question. The French and Spanish wording is not native-reviewed. (3) New learners who say they already know some or a lot are offered "Find your level" after Meet Hector and on Learn (#750). (4) Weekly quests with a Claim button in the Weekly detail on Learn (#747). (5) Weak spots now follow the course you are in, the goals line names your real interests, a placement result that fails to save offers "Try saving again", and review items are written at your level (#753). (6) A practice-call recap that fails can be retried instead of being lost (#751); Hector saves each call once and keeps its topics per course (#748); practice-call memory is free for everyone (#749). (7) Short `/r/<code>` invite links open the app (#738; needs the app-link association, check pending). (8) Written answers: a real word that differs from the expected one is now a wrong word, not a spelling slip (#740). Honest notes: **Rehearsals (#755, #756, #762, #763) are in the build but OFF by default** (server switch `REHEARSALS_ENABLED`); learners will not see them until the owner turns it on. The trial-ending reminder email (#741) is also off. No real-device or simulator QA has been done for this build; the iOS and Android screens compile only in CI. Server changes (migrations `20261128170000` to `20261129110000`, new `/api/rehearsal`) must be deployed before the build is used. Not listed: web-only and documentation PRs (#734, #735, #737, #739, #742 to #744) and the generated types commits.
- **Build 75 (#746; on TestFlight).** `CURRENT_PROJECT_VERSION` 74 to 75 (both places in the iOS `project.yml`). What is new for learners, since build 74, on iPhone and Android: (1) Hector now remembers you. When a call ends, or you leave the screen, a call of at least three of your turns is kept in what Hector remembers, and the Call ended screen says "Saved to what Hector remembers" when it was kept. His opening line uses that memory (falling back to the fixed greeting if the server is unreachable), and his replies no longer depend on a hidden first message from the app. (2) Call again is a new call: a clean thread, a new greeting and a new session, not the old conversation carried on silently. (3) Android no longer sends your latest sentence to Hector twice. (4) The after-call practice-topic analysis now runs when you hang up (it used to wait for a screen teardown that rarely happened), and a failed save or analysis is logged with its reason instead of being dropped. Needs the server change "Hector: remember past calls and respond to the learner" (`/api/hector-call-end`, `/api/hector-greeting`) deployed first; without it the app falls back and saves nothing. Not run on a real device. Android `versionCode` is the workflow run number.
- **Build 74 (#733, 9f915e90; on TestFlight).** `CURRENT_PROJECT_VERSION` 73 to 74 (both places in the iOS `project.yml`). What is new for learners, since build 73: (1) Fill-in, word-order and listening answers typed with a curly apostrophe, extra spaces, a French no-break space or a differently composed accent are now accepted, exactly as on the web (#732). (2) A suspended account sees a full-screen message with Contact support and Sign out, instead of a notice on the sign-in screen (#729). Also in this PR: the App Store listing screenshots are replaced with nine new captures of the current app (#727, #731), owner-approved; uploaded by the upload-app-store-screenshots workflow after merge.
- **Build 73 (#712, d383bc61; on TestFlight, and per the owner approved for external testing in 4 groups; not submitted).** `CURRENT_PROJECT_VERSION` 72 to 73 (both places in the iOS `project.yml`). What is new for learners, since build 72: (1) A new launch screen in the app's royal blue with the app icon, on web, iPhone and Android; the Library gets a Podcasts row and a compact language chip (#711). (2) The iPhone Library now shows French and Spanish podcasts when you switch language, and the podcast mini player has a Close button (#710). (3) Say the picture no longer asks for action words that are hard to show in a photo, and has new practice art; Quick practice questions are marked "Practice, not scored" (#710, #711). (4) A podcast that paused for a call or alarm no longer risks resuming on its own (#710; the "starts playing by itself" report was not reproduced, so this is a safeguard, not a confirmed fix). Documentation-only PRs #706, #707 and #708 are not user-visible. Stricter answer checking (#709) is not in this build.
- **Build 72 (#705, d8350542).** `CURRENT_PROJECT_VERSION` 71 to 72 (both places in the iOS `project.yml`). The release run on d8350542 (ios-release run 45001887227, 2026-11-22) succeeded; on TestFlight, not submitted. Build 71 (bump in #642) was the highest uploaded before it (run 44457145499, 2026-11-19); builds 68 (#585, fc8c9f49), 69 (#593, 840c7948) and 70 (#597, 94f865fb) each have a successful release run. Android `versionCode` is the workflow run number.
- **Email sends from hello.learnwithalphonso.com (#704, 189277fc).** The Resend domain `hello.alphonsoecosystem.app` was deleted, so support and report emails failed with the hardcoded defaults. Defaults are now `support@` and `reports@hello.learnwithalphonso.com`; contact addresses on the legal pages, help centre, web, iOS, Android and the support-ai allow-list are `support@` and `privacy@learnwithalphonso.com`. A new test fails if a tracked source file (not docs or migrations) uses `alphonsoecosystem.app` as an email domain; the old contact-address guard regex, which could no longer fail, was fixed. `scripts/configure-custom-smtp.ts` reads `SMTP_SENDER_EMAIL` from the environment.
- **Platform move to learnwithalphonso.com (#702, 6671e482).** Web `learnwithalphonso.com`, admin `admin.learnwithalphonso.com`, Supabase custom domain `api.learnwithalphonso.com`; the old hosts keep working wherever an allow-list is involved. The PR touched nothing in Vercel, Supabase, Resend or DNS. supabase-js derives its auth storage key from the URL host, so the custom domain would have changed it from `sb-qhcjpfbxfcltjbiuknyt-auth-token` to `sb-api-auth-token` and signed every web learner out; the shared web and admin client pins `auth.storageKey` (`src/integrations/supabase/auth-storage-key.ts`), and `auth-storage-key.test.ts` proves both the derivation and the trap. `scripts/promote-vercel.ts` (the `promote-web` job) now names `learnwithalphonso.com` and `admin.learnwithalphonso.com`.

**Lesson mix and lesson unlock (2026-11-21 to 2026-11-22)**

- **Lessons accept the previous lesson version during a content changeover (#701, b1345ded).** `resolveLessonSubmission` (`src/lib/lesson-version.ts`, byte-identical copy in `supabase/functions/complete-lesson/lesson-version.ts`, parity test) accepts the full version (an answer for every question the server lesson has) or the base version (an answer for every non-extra question). Extras are identified server-side by the exact ids `lx1`, `sx1`, `tx1`; an answer for an extra the server lesson lacks is dropped, never graded. Without it every installed app would have got 409 `lesson-version-mismatch` after the re-seed.
- **Listening, speaking and translation in every lesson (#700, e8b2c7ed; live 2026-11-22).** Appends 1 to 3 questions (ids `lx1`, `sx1`, `tx1`) from `src/data/lesson-extras/{en,fr,es}.json` to lessons that lacked them; append only, existing ids, order and answers never move. Counted from the data files today: 3,598 extras (en 918, fr 1,340, es 1,340) in 1,500 lessons; production `questions` holds 13,429 rows, 3,598 of them with an extra id (read-only SELECT 2026-11-22). The PR table said 3,599 in 1,499 lessons; the files and production agree on 3,598. 8 items were held for the owner (`docs/lesson-mix/held-for-owner.json`). Quality: the target (6 percent defects, no wrong-answer defect) was NOT met; the last blind sample (Opus, 300 items) found 12.0 percent defects and 1.3 percent where a correct answer would be marked wrong. Everything is AI-reviewed (Sonnet reads, Opus judges), not native-reviewed.
- **Tooling for the lesson question mix (#692, 5b58c4f1).** `scripts/lesson-mix/run.ts` (select, plan, draft, collect, gates, review, second, judge, apply, export, status), logic in `src/lib/lesson-mix/`, a ledger that reserves every request's worst case under a US$60 cap, and a self-contained owner review page. The 45-lesson pilot kept 118 of 120 drafted items; Mistral as a second opinion was unavailable (HTTP 403 and 429), so the Opus judge replaced it. See docs/CONTENT-PLAYBOOK.md, "The lesson mix".
- **A friendly message for a locked lesson (#694, dd733b0d; iOS, Android).** Follows #688: start-lesson-session answers 409 `lesson-locked`, which native swallowed as best effort. It is now its own error (`ProgressSyncError.lessonLocked` in the Kit, `LessonLocked` in core), never queued, and the player shows "Finish the earlier lessons first" with Back to Learn (`LessonLockedView`, `LessonLockedContent`).
- **Lessons: start only lessons the learner has unlocked (#688, b9994f7b).** Unlock order is enforced on the server: before, `startLessonSession` (web) and the `start-lesson-session` Edge Function issued a token for any existing lesson, so any lesson could be completed for XP by id. One pure rule, `src/lib/lesson-unlock.ts` with a byte-identical Edge copy (a test fails if they differ): lessons run band by band (A1 first) in curriculum order, and a lesson may start if it is at or before the lesson after the learner's furthest completion, or the first lesson of their stored CEFR level.

**Admin console rebuild (2026-11-21 to 2026-11-22)**

Eleven screens on the new console shell, each a PR. Every sensitive action asks for a reason (3 to 500 characters, checked in SQL where a function is involved), and every rebuilt route is covered by `console-no-hardcoded-data.test.ts`, whose `LEGACY_ROUTES` list is now empty.

- **Podcast screens (#703, 726ff40e; the last screen).** `/folders` and `/folder/$id` (scope `podcasts.manage`): folder tree with real episode and published counts, episode rows and a drawer with audio, details, transcript and actions. Not built because nothing real backs them: processing status, re-generate audio, delete episode, script-to-audio, waveform. Migration `20261127180000`: nine `staff_podcast_*` functions take `p_reason` and write it to the audit row in the same transaction; `staff_podcast_folder_counts()`. `scripts/podcast-tool.ts` writes tables directly and is unchanged.
- **Health (#699, 63493ce1).** Replaces the old System health page. Database and Auth are probed live with a 3 s timeout; background jobs come from the pg_cron log (`staff_sweep_status`); AI provider and Payments only say whether their key is set, and the page says nothing is tested live; 90-day uptime bars from `ops_health_checks` (written by the 15-minute sweep), days with no rows grey; the ops events table is kept.
- **Sign-in (#698, 12ab1600).** Email and password, the TOTP step, first-time enrolment on `?mfa=required` with a QR, Google, Forgot password (replaces "Contact the owner"), six code boxes with auto-advance and paste. No server work; `staff-signin-gate.test.ts` runs the real `requireStaff` with an aal1 token (refused).
- **Reports (#697, 9aef901e; migration `20261127150000`).** Open reports only, each action asks for a reason; per kind: learner (reset name, ban, delete account with a typed email, dismiss), team name (rename, disband typed DISBAND, dismiss), AI response and deleted-account (dismiss only). A failed read says "Could not read", never 0.
- **Action record (#696, 32537519; migration `20261127160000`, merged after the Reports migration).** Replaces the audit page: filters for staff actor (new `staff_audit_actors`, `audit.read`), category, reason, learner id and date range; before/after expand; cursor Load more; names resolved server side; a source-grep test fails on any unlabelled action.
- **Staff (#695, 261d00a9; migration `20261127140000`).** Real role (Owner or Support) plus the actual per-person scopes as editable chips; Add staff, Change access, Suspend, Reactivate, each with a reason; owner-only on the server and judged again in SQL (`staff_list_members`, `staff_add_member`, `staff_update_member`, a last-active-owner guard). Cut: pending invites, Remove, preset roles.
- **Numbers (#693, 5d4670fd; migration `20261127130000`).** Replaces the legacy page. Sections Growth, Learning, App health and Money (owner only, sent only with `numbers.revenue`); a missing source says Not connected, Could not load or No data yet, never a sample or a 0. Windows Today (UTC), 7, 30, 90. `admin_numbers_growth` (aggregates only, service role only) and a re-created `admin_numbers_own` (1-day window is a UTC calendar day); indexes on `learning_days(day)` and `story_progress(completed_at)`.
- **Users (#690, f274cb63).** Search-only by owner ruling: exact email, id or name prefix (2+ characters, 25 rows, rate limited), the learner opens in a drawer at `/users?u=<id>`, the old `/users/<id>` redirects. No browsable list, no Pro/Free tabs, no bulk actions, no CSV export, no migration.
- **Console shell fixes (#684 c9dffd92, #685 9c8ce044).** The side menu now shows for signed-in staff (the identity was read in the root loader during server rendering, where no browser session exists; `ConsoleFrame` reads it in the browser). Moving between pages no longer flashes the sign-in page (`ClientLinks` routes plain in-app link clicks through the router instead of a full page load). Presentation only; every server function still has `requireStaff`.
- **Support (#683, 7d7df10b) and the new shell with Home (#682, 17634280).** The shell has a collapsible rail whose items come from `navGroupsFor(scopes)`; Support has Needs reply, Breaching, Waiting on learner, Resolved and All tabs, real counts, an owner-only breach-time control and a reason on every status change.

**Stories (2026-11-18 to 2026-11-21)**

- **French and Spanish editions of Mona's New City, hidden (#691, c14e46fc; migration `20261127120000`).** 12 fr and 12 es stories, `published = false`, `needs_review = false`, `sort_order` 101 to 112 per course, English art keys reused; narration not run in the PR. Production today has 47 published stories, 30 of them fr or es (read-only SELECT 2026-11-22), so the FR/ES editions are live now.
- **Mona's New City, English (#675 3df96db1 seed, #676 05da84ec, #678 751a1899).** Twelve branching stories seeded hidden (migration `20261126130000`, data only), `scripts/story-audio.ts` taught `--slugs` and `--include-unpublished` (refused without `--slugs` or `--story`), then published after narration of all 196 sentences and 98 art images; one scoped UPDATE rehearsed on production (12 rows).
- **Story reader and library (#657 4a2dc193, #659 0cf20c92).** A featured story, a continue line and cover cards; a cinematic full-bleed reader and an ending with the branch map, on web, iOS and Android.
- **Characters renamed (#649 c57e3c5b, #656 a95fe7b1).** Mia and Maya clashed with Miya: barista Marco, cousin Dara, "Kofi's Morning" then Lucy (migration `20261126120000`), Hana in The Package Mix-Up.
- **Narration recorded (#648 c9bee9b5, #651 20f617b6).** Stories play one pre-recorded Deepgram MP3 per sentence from `podcast-audio/stories/<storyId>/` with a manifest (`scripts/story-audio.ts generate`, dry run by default); a sentence with no recording, or one that will not play, falls back to live speech (native fallback only with AI consent on).
- **Branching stories (#622 6e72be85 web, #635 04960f9a mobile; #626 30e02fb9 seed).** A story is a graph of read-along nodes with choice points and soft endings (migration `20261122100000`); `finish_branching_story` re-walks the stored graph and credits reading once, on the first good ending. Mobile grades through the `finish-branching-story` Edge Function.
- **Graded stories (#617 bba61fbd web, #623 2d4fd4cb, #624 c0a52fca iOS, #625 a6f912b7 Android).** A Stories library and read-along reader with a short check (migration `20261121100000`; `submit_story_check` is service role only, the apps call the `complete-story-check` Edge Function).

**Learn, Library, Practice, Hector and Profile convergence (2026-11-19 to 2026-11-21)**

- **Learn climbing map (#670 3da0581c shared model, #672 e61a0f3e web, #680 a451678a iPhone, #681 94df7e1d Android).** One climb per unit with lesson nodes (done, next, locked), a reward chest and Alphonso at the trailhead, replacing the Learn A hero; the same rule in TypeScript, the Kit and core.
- **Learn, Library, Practice (#653, #654, #655, #662, #663, #674).** Learn: one hero, a For you rail and a slimmer status row. Library: All, Listen, Watch and Stories tabs with a Continue card. Practice: a call-card carousel, conversations up top and a campaigns rail. Web: five tabs like iOS (Practice replaces Chat, League moves to Profile), and the Library and Practice hub matched to the iPhone.
- **Profile (#667 df933328).** An identity hero, a week strip and a navy league card on every platform.
- **Hector corrections (#671 843c5f04, #673 01baadf7, #677 3e347e31, #679 15c27b28).** A gentle correction card under the learner's bubble ("Almost, one fix": the wrong words struck through, the fix, an optional note, Hear it, Try again) on web, iOS and Android. The server takes the `<correction>` block out of the reply before the length check, filter and speech. The prompt skips typos and never quotes the whole sentence; `refineCorrection` trims to the changed words and drops case or punctuation-only cards and Spanish pronoun omission; the note shows the pattern and gives a grammar reason only for a core rule the model is certain of (a round-3 live check had caught a false "feminine therefore plural -s" reason).
- **Hector header (#666 823e3ca1).** A tutor header, a personal greeting and a type-or-talk composer on all three platforms.
- **Say the picture and Say it right (#609, #613, #616, #621, #658, #660, #661 f19e7eea, #664, #665).** Practice Hub drills on web, iOS and Android: Say the picture shows a photo from a live pool of imaged vocabulary (8 rounds, no hearts); Say it right is a 1:1 lesson with Alphonso with a Great, Almost or Try again verdict from `/api/stt` confidence (0.85 and 0.6), a side-by-side "You" and "Alphonso" waveform and Say it slower; a quick tap latches the mic, a longer hold is hold-to-talk, 6 s auto-stop. Both use the existing speaking quota.
- **Final QA fixes (#686 bbf140a1 and #689 a520f2c4 native, #687 3b3a0d70 web).** Includes a typed box on Hector's call, kept draft text when a send is refused on Android, a single h1 and named nav on /hector, 200 percent zoom reflow, and a friendly bad-story-id message.
- **Practice call and hands-free (#647 aab3b29e, #650 90a44d93).** A hands-free chip on the iOS call screen; digital silence no longer hangs a hands-free turn; the learner's last hands-free choice is stored per device; Miya covers streak freezes and quotes the streak as the apps show it.

**Launch hardening and reliability (2026-11-17 to 2026-11-20)**

- **Database and grants.** Indexes and policy performance (#598 cc980a55, migration `20261120100000`: 21 foreign-key indexes, 4 RLS policies on `(select auth.uid())`; the PR asked the owner to enable leaked-password protection in the Supabase Auth settings). Status helpers restricted to server callers (#601 bf003ed4). Client write privileges narrowed with a guard test (#628 4e1c15ac, migration `20261125100000`, `src/lib/client-write-grants.ts`, `docs/database-privileges.md`). Learner time zone recorded on every platform (#643 94656c8b, migration `20261126100000`, `set_my_time_zone`).
- **Lesson saves.** A lesson session token redeems once (#637 158bb2e3 migration `20261125110000`, #630 dd55acf0, #641 d59ad51f removed the old fallback path), web failures say "Not saved yet" with Retry (#631 9fec8e55) and social screens show real errors instead of empty states (#632 a82666ce). iOS keeps unsynced progress and syncs oldest first (#627 0085b792), Android got the same (#645 c414e787) and streak display parity (#646 1dca9e4b).
- **AI cost.** A monthly per-learner cost cap (#605 9a93740f; free USD 2, Pro USD 8, kill switch `AI_MONTHLY_CAP_ENABLED`, migration `20261120120000`) with a usage meter on web (#607 62f73fc1) and native (#611 a10f1854); fail-closed for free learners, a daily spend circuit breaker (`trip_ai_spend_breaker`, `AI_SPEND_BREAKER_DAILY_USD`, migration `20261125130000`) and a ban check in the shared AI auth step (#633 665923e4); recap and TTS input hardening (#603 eab784fe). Cost logging itself is #588 (above).
- **Staff console, ops and CI.** Role checks on account deletion, second factor on by default (`ADMIN_REQUIRE_AAL2` now opts out only with the exact value `false`), live session check and shared rate limits (#629 3d79deeb); ops events and a System health page (#640 cca9908e, migration `20261125140000`); deploy concurrency, pinned `verify_jwt` and a migration order check (#638 016d4d49); Promote web to production job after the database deploy (#639 21fd3500); types regenerated inside the PR that changes the schema (#652 eadee67d); the Android workflow reports on every PR (#668 50a595bc); landing bundle budget in CI (#644 17d32768, #636 577a61c3).
- **Web launch and legal.** robots, sitemap, SEO and error pages (#600 8a94bb6d); Terms, Privacy and paywall made accurate: Pro terms, processors, EU and UK withdrawal consent (#634 7b64e638).
- **Features shipped in the same stretch.** Call recap and What Alphonso remembers (#594 f224d0dd server, migration, web; #595 9a3a6ce8 iOS and Android; migration `20261119100000`; recap free, memory Pro only); gift a streak freeze (#608 cce9f336, #614 5af6460a); referral program (#610 8d078092, #615 a1542c61); vocab photos (#618 7b6d6405); podcast quizzes for five drafted episodes (#619 31a9a51c, a no-op until the episodes exist); web call screen on tokens (#586 5296800c); Miya replies reportable on iOS and web, App Privacy sheet and device QA checklist in `docs/app-store/` (#642 bbee7131).
- **Not listed individually.** Docs-only and chore PRs (#581, #583, #584, #587, #590 to #592, #596, #599, #602, #604, #606, #612) and build bumps #585, #593, #597 (summarised under Build 72).

### Redesign on web, iOS and Android, Help chat, support inbox (2026-11-14)

- **AI cost tracking and spend alerts (round 14).** Every billable AI call (chat, Hector, explain, translate, define, support, practice, weakness, STT, TTS) is logged with its units and estimated cost in `ai_cost_log` (service role only; 90 days raw, then a daily per-learner summary); prices in one file with source and date; the Numbers "AI cost" group is now measured (spend by vendor and kind, cost per learner, heavy learners, top 20 by short id, voice cache hit rate); a daily email to the owner when yesterday crossed a threshold (`AI_COST_ALERT_DAILY_TOTAL_USD`, `AI_COST_ALERT_DAILY_USER_USD`); fixed spoken lines (scene openers, name-less Hector greetings) are cached in a private bucket. No learner-facing limit or behaviour changed. See docs/operations.md, "AI cost tracking".

- **Android: last screens on the design system (#580, 1c996772; round 14; nothing seen on an emulator or device).** The AI-reply report menu, reasons sheet and outcome (a cross on failure), the hands-free note, the buddy menu and dialog, the course picker, the Learn extras, the tab bar on tokens (unselected `inkSoft`, about 7:1), the full-screen league-up takeover with system-bar padding, and Get help on error screens. The Android raw-value baseline goes from 1 to 0. Owner device check.
- **Reliability: review grading, offline streaks and podcast finish (#582, b953a0a7; round 14).** Web review grading sends the schedule snapshot, so a lapse in two tabs counts once and a `superseded` answer is ignored silently. A queued offline completion credits the day it was done, within 48 hours, but only for a first completion finished a plausible time after the session started; a replay never credits a past day; the hourly anti-farming slot counts at receipt. Known gap: a lesson started and finished offline credits the sync day. Podcast items were checked and are safe (no XP double count). The podcast audio bucket is public by URL, including unpublished episodes: a documented trade-off, and the owner may choose to make unpublished audio private.
- **Content decisions (#574, 6ef39fe9; round 14).** The five Spanish minimal-pairs lessons (`esa1p28`, `esa2p28`, `esb1p28`, `esb2p28`, `esc1p28`; 125 items) are spelling-choice questions, with a gate test. The French answer of `frb2p5q16` is "était" (owner ok). Path minutes are kept as they were (the data is too thin to move them); tags change: returns B1 to A2, restaurant A2 to B1, and nature is removed from why-time-feels-faster (owner ok). A reseed is required and the owner runs it.
- **Web social parity (#578, 4b43a187; round 14; no migration; not run on a device).** The web now has what the apps have: Friends has a nudge button per friend (one per friend per 24 hours, kept on this device like the apps; the database enforces the same window on the push) and the Activity feed (`friend_activity_events`: completed a lesson, streak milestone, moved up a league); nudges you received show as a toast once. League has the overtake notice (the live global weekly board against the one saved on your last visit; only while the page is open, the web has no push) and the Weekly recap sheet (last week's XP from your own activity days, today's global weekly rank with the approximate note, the promotion since the last recap). A lesson that moves you up a league opens the promotion takeover (CD 01) after the celebration; `completeLessonRemote` now also returns `previousLeagueTier`, so the page does not guess from a cached tier. Duels have the block and report menu on pending and active duels, and the top-teams list has Report team name (new `reportTeamName` server function: files `kind: team_name` against the creator, nothing for an auto-named team). Fixed on the way: the report dialog said Report submitted even when the server refused it. Still not on the web by owner decision: web push, pending-sync notice, update gate, offline finish.
- **Small fixes from the open-items list (#576, round 14; iOS and Android not run on a device).** `explain_requested` and `path_built` are now sent at real call sites on web, iOS and Android (kind of item and course only, after consent; `analytics-call-sites.test.ts` fails if a listed event has no sender). The Help reply email comes from "Learn with Alphonso Support team". Word-deck arrow keys act only while focus is in the deck. The iOS scene scroll rules moved into the Kit (`SceneScrollTracker`) and a probe row that comes back without moving no longer leaves Learn's bubble hidden. `types-fresh` waits for `deploy-supabase` (one-way, so it gates nothing) and a table-adding PR with its types passes. Placement "not passed" is struck through and "not reached" is fainter on iOS and Android. Save a word carries the course language; Space opens it from a transcript word. The Staff page names every scope in words.
- **Web follows the device's dark mode in Royal (#577, 0b0042a1; round 14; owner decision "24 yes").** On the web, Royal now shows Royal night when the device is dark (first paint by the boot script, live when the device switches); Meadow always stays light, and there is no third theme. Sets `color-scheme: dark` for the browser's own controls, maps the older shadcn-style names (card, popover, muted, border) and the ember button text to the night tokens, and replaces three raw rose error colours with the wrong-answer tokens. Learn, Profile and the Practice hub follow night too (as on iOS and Android); the lesson stage, the pre-call sheet and the Learn hero art stay light. The night ember button text is navy (4.57:1); Meadow keeps its previous dark green (4.45:1, unchanged). The web now has Royal light, Royal night and Meadow, the same three looks as iOS and Android. Checked in a screenshot harness of real components in Royal light, Royal night and Meadow with the OS dark; the full signed-in screens were not captured (no local Supabase).
- **Admin console numbers dashboard (#567, c9be201a; round 13, migration `20261118100000` `admin_numbers_own(integer)`, service role only, counts only, deployed and verified in prod).** The Numbers page is built: a 7 / 30 / 90 day window, Refresh and Updated time, one section per source with Connected, Not connected and Could not load states (a missing key is never shown as 0, a failing source never blanks the others). Our database (new and active learners, lessons, practice calls, podcasts, average streak, retention day 1, 7 and 30, open reports and tickets, AI calls by kind), Sentry and PostHog need `numbers.read`; RevenueCat, the AI cost estimate, App Store and Google Play need the new scope `numbers.revenue` (owner only by default, grantable on the Staff page). Enforced on the server: a group the caller may not see is never fetched. Keys and the least permission each needs are in `docs/operations.md`. Each group is cached 5 minutes per window; App Store gets a 25 s budget and a 6 h cache; Sentry slugs are resolved to ids. Deviations from the approved mock: the AI cost is its own group, churn is shown as a rate rather than a count, App Store downloads cover at most 30 days, and there is no Play rating tile. Owner step: set the provider keys on Vercel `learnwithalphonso-admin` (the list is in `docs/operations.md`). Not tested against real providers (none set); the field names of the RevenueCat overview and chart responses, the App Store product type identifiers and the Sentry sessions field were taken from the docs and are read defensively (a tile that cannot be read says so).
- **Admin Numbers screen rebuilt (migration `20261127130000`).** New service-role-only `admin_numbers_growth(p_days)` (aggregates only: previous-window values, stories read, perfect-lesson share, learners by course, reactivated, a per-day active-learner series) beside `admin_numbers_own`, whose 1-day window now means today since UTC midnight rather than a rolling 24 hours. Today's UTC point in the chart and table is marked as a partial day, and lessons per active learner is compared with the previous average, not the raw previous count. Small buckets (for example one learner in a course) are visible to `numbers.read` staff as counts only.
- **Privacy page: Help chat, reply notices and retention (#564, 413af4dd).** The public privacy page now says what the Help chat stores; that Miya is an AI that can only write text and sees listed account facts; when a person takes over; and that a staff reply shows the staff member's first name. It covers the reply notices (email and push, never the reply text) and retention: solved chats are deleted 12 months after they were solved, account deletion deletes chats, and the data export includes chats but not staff notes. "Last updated" is 15 November 2026 on all four legal pages. Tests derive the listed facts from `SUPPORT_FACT_KEYS` and `FORCED_HANDOFF_ROWS`. Owner store step still open: add "Customer Support" (Other User Content; linked to the user, not used for tracking, App Functionality) to App Store Connect App Privacy and to the Play Data safety form.
- **Admin console redesign (#568, becd9650; from the mock approved 2026-11-15).** A landing page with a count card per scope (`staff-home.functions.ts`); the signed-in name (`whoami` `displayName`) and Sign out in the nav; a Staff reason dialog replaces `window.prompt`; a signed-in staff member missing a scope sees a forbidden card instead of a redirect (signed out still goes to `/signin`); the Learner page in two columns with a Recorded card; stacked Action record rows on a phone; a confirm and an empty state for deleting a folder, and the folder name in the Folder detail title; one shared date format, "2 Mar 2026". Admin phases 1 to 3 are now all built.
- **Build 67 (#571, 241c176c).** TestFlight upload succeeded (release run 43785255490, `UPLOAD_OUTCOME` success), not submitted. It carries the iOS push-tap for support replies and the hands-free and Practice fixes since build 66. Build 66 (#558, 74ad0f68) was cut earlier with the Practice result and reply bar (#552).
- **Practice result, next scene and reply bar (#552, 6a235e25; web, iOS, Android; iOS and Android not run on a device; ships in build 66, being cut in #558, TestFlight only, not submitted).** A campaign scene ends on the approved Practice hub v3 result screen. Its buttons come from one tested table per platform (`practiceResultButtons` on web, `PracticeResultButtons` in the iOS Kit and the Android core): one or two stars show a quiet "Try for N" and a gold "Next scene" ("Finish campaign" on the last scene); three stars show only the gold forward button; no stars show a gold "Try again" and a quiet "Done" and never "Next scene" (a talk counts done from one star, #511). Scenario talks keep their own buttons, with "Try again" gold at no stars. The in-call and in-transcript "Continue: <next scene>" button is gone on all three; Next scene carries what it did (advancing, stars saving, hands-free re-armed across scenes on iOS). In chat mode a gold "See my result" button (same label on all three, owner decision) appears at the end of the campaign transcript once the scene has its minimum turns and ends the scene into the result screen; scenario chats keep their existing End/Finish. A call that comes back unscored (offline) stays on the scene with "You're offline, so this talk wasn't scored. Try again when you're back online." and a gold Try again, so earlier scenes keep their progress. The 0-star result draws dashed gold empty stars and the hint in a gold-tint card with a replies meter (replies given of replies needed, existing data). iOS `PracticeResultView` follows Royal light and night (it forced light); Meadow stays light. The chat-mode reply bar on iOS and Android is one docked glass row with a pill field and a round gold send button, dimmed while empty or while a reply is pending (`canSendReply`); the web bar is unchanged.
- **Hands-free conversation on the web, Hector and Practice (#560, a5719ce9; round 13; not tried with a real microphone in a room).** The iOS `HandsFreeLoop` ported line for line (`src/lib/hands-free-loop.ts`, its Swift tests ported 1:1 in `hands-free-loop.test.ts`): same state machine, events, effects and numbers (floor over the first 0.3 s capped at -35 dBFS; speech = floor + 14 dB and at least -42 dBFS held 0.2 s; 8 s with no speech, 30 s turn, 20 turns without a touch, a transcript with no words pauses). End of turn: Practice 2.5 s, Hector 1.2 s. The switch is in the conversation sheet of the call (Hector, a scenario talk, a campaign scene), off at the start of every call and never stored, free in Practice (no Pro check), Hector stays Pro; a campaign carries it from scene to scene (the mic closes while a scene's result is up). While on, the white button becomes Pause / Resume and a status pill shows Listening, Hearing you, the reply, or the reason for a pause. Half-duplex: the mic opens only after the reply has finished playing, no barge-in. Foreground tab only: a hidden tab or a lost microphone pauses and drops the open recording; `getUserMedia` now asks for echo cancellation. The once-per-device note has the iOS copy, except that "also with the screen locked" reads "while this page stays open". The campaign page had its own recorder; it now uses the shared `useSpeechCapture` (so it also treats "Um." as no words, and its stop button label is fixed). Owner device checks: a headset and the speaker (does the reply trip the mic), a 2 to 3 s pause not cutting a Practice turn, a noisy room, switching tabs, unplugging a headset, Safari, Firefox, a phone browser, large text and a screen reader on the status pill. Review fixes: the capture is cancelled in every phase on stop, a failure stops the recorder, the 8 s and 30 s limits have a wall-clock fallback, and the `AudioContext` is created in the tap and closed afterwards. Hands-free now exists on iOS, web (#560) and Android (#561).
- **Miya, the AI helper of the Help chat (round 13, #554 d4cfe708).** Miya replaces "Alphonso AI" on web, iOS and Android: three poses (hello on the AI first-open screen, looking up above the typing line while she answers, hand-off above the server's "A person will reply here." line, shown only when she answered earlier in the chat) and her head on every AI bubble. She is always labelled "Miya (AI helper)" with the AI tag; a person's reply is never drawn as her: person icon, Person tag, and "<first name> · Support team" ("Support team" when no name is set). Copy: `ai` "Miya (AI helper)", `person` "Support team", `placeholderReply` "Reply to the team", `waitBody` "The team wrote to you.", new `lookingUp`. The AI's system prompt introduces her as Miya, an AI that is not a person. With AI off (the launch state) Miya never appears; Alphonso keeps the person first-open screen. The staff first name is the first word of `profiles.display_name` of the message's author (`staffName` on `support` rows only; NFC-normalised, letters and combining marks only, 30 at most, so an email-like or numbered display name gives no name; also dropped to "Support team" when it equals the staff email's local part or the email is missing, compared server side only and never sent), looked up server side in `presentView`; no migration. The staff inbox labels the AI as Miya. Owner action: set a real first name on each staff profile (`profiles.display_name`). Art provenance in `docs/mascot-provenance.md`.
- **Streak widget redesign (iOS and Android; the web has no widget).** Drawn in the design system for the first time: Royal light, Royal night (device dark mode) and Meadow, which stays light in dark mode. The app now writes its theme (`royal` or `meadow`) into the shared snapshot (iOS App Group, Android preferences) and rewrites it, reloading the widget, when the learner changes theme; an older snapshot without the theme reads as Royal. Small face on both platforms (flame, number, caption, "Studied today" / "Not studied yet" chip); the wide face (iOS systemMedium, Android 4x2 by resizing) adds Alphonso (`alphonso-streak-flame`) and one new line, "Best: N". One caption on both platforms, "day in a row" / "days in a row" (Android said "day streak"), and the empty text "Open Alphonso to start your streak" (Android said "Open Learn with Alphonso..."). Android's widget leaves the raw-value baseline (10 to 0). Pure logic (caption, which size shows what, theme resolution, snapshot with and without a theme) is in the iOS Kit and the Android core with tests. Glance cannot load the bundled variable fonts, so Android uses the system face at the design system sizes. iOS not run on a simulator or device (Limrun out of credits); the iOS widget now compiles the generated token file and bundles Bricolage Grotesque and Figtree.
- **Streak widget redesign (#553, 6a654d44; iOS and Android; the web has no widget).** Drawn in the design system for the first time: Royal light, Royal night (device dark mode) and Meadow, which stays light in dark mode. The app now writes its theme (`royal` or `meadow`) into the shared snapshot (iOS App Group, Android preferences) and rewrites it, reloading the widget, when the learner changes theme; an older snapshot without the theme reads as Royal. Small face on both platforms (flame, number, caption, "Studied today" / "Not studied yet" chip); the wide face (iOS systemMedium, Android 4x2 by resizing) adds Alphonso (`alphonso-streak-flame`) and one new line, "Best: N". One caption on both platforms, "day in a row" / "days in a row" (Android said "day streak"), and the empty text "Open Alphonso to start your streak" (Android said "Open Learn with Alphonso..."). Android's widget leaves the raw-value baseline (10 to 0). Pure logic (caption, which size shows what, theme resolution, snapshot with and without a theme) is in the iOS Kit and the Android core with tests. Glance cannot load the bundled variable fonts, so Android uses the system face at the design system sizes. The snapshot is published at launch, on every publish and on a theme change, and a streak of three digits scales the number down. Android 2x2 and 4x2 (from 220 dp). Not seen on any device on either platform (owner device check: the Android font is the system font and the number is 34, not 44); iOS not run on a simulator (Limrun out of credits); the iOS widget now compiles the generated token file and bundles Bricolage Grotesque and Figtree.
- **Meadow stays light in dark mode.** The app has three looks: Royal light, Royal night and Meadow (light). The Meadow night palette is gone from `design/tokens.json`, the tile tones, the generated Swift, Kotlin and CSS, and the generators refuse to emit one. iOS forces the light scheme while Meadow is active, Android uses a light Material scheme with light system bars, web night selectors skip Meadow; scenes do not dim for Meadow. Not run on a device.
- **Build 64 (#518, 5d5c6f6e).** Uploaded to TestFlight (run 43583533811), not submitted. It is the first build signed with Associated Domains. It does not contain the redesign PRs below; they go out in the next build.
- **Hands-free on Android, Hector and Practice (#561, a968c9a7; round 13, not run with a real microphone).** `HandsFreeLoop` ported number for number from iOS (Practice ends a turn after 2.5 s of quiet, Hector 1.2 s; 8 s no-speech and 30 s max turn cancel and pause; 20 turns without a touch pause), with the iOS tests ported 1:1. Switch and once-per-device note in the call's conversation sheet, a Pause or Resume button and status pill on the call, off at every call start, carried across the scenes of one campaign run, free in Practice (Hector stays Pro). Screen-on only: the screen stays awake, it stops when the app leaves the foreground and pauses on audio focus loss or earbuds removed; no foreground service, no locked-screen use (the note says "while the screen is on"). Half-duplex, no echo cancellation. Guards: `HandsFreeLoopTest`, `HandsFreeWiringTest`, `src/lib/android-hands-free-guards.test.ts`. An Android-only wall-clock tick enforces the 8 s and 30 s limits. Review fixes: pausing or switching off while a turn is transcribing lets that turn finish (as on iOS), so the call cannot get stuck; a generation check runs after `recorder.stop`; one quiet announcement. Owner device checks: a real room, earbuds and speaker, a 2 to 3 s pause, an incoming call and an earbud pull, TalkBack with large font, battery.
- **Hands-free in Practice calls (iOS, not run on a device).** A "Hands-free" switch in the conversation sheet of scenario talks and campaign scenes, free (the server caps apply), off at the start of every call, with the once-per-device note (now also "Best with earbuds or a quiet room."; one shared key, `handsFree.safetyNoteSeen.v2`, so Hector users see the new line once). Practice ends a turn after 2.5 s of quiet (Hector keeps 1.2 s: `HandsFreeLoop.Tuning.practice` / `.hector`); the 8 s no-speech, 30 s and 20-turn pauses are unchanged. An empty transcript pauses hands-free instead of saying "Hold the button". In a campaign the switch stays on from one scene to the next of the same run (re-armed after the next scene's opener) and is off when the campaign finishes or a new call starts. A noisy room can still transcribe a junk word that is sent and judged (the same trade-off as Hector). Guards: `ios-practice-hands-free-guards.test.ts`. #538, 1ae2aa64. Never run on a device or simulator; owner device checks: earbuds, speaker echo (does Alphonso's tail trip the mic), locked screen, a 2 to 3 s pause not cutting the turn, the switch row at large Dynamic Type, VoiceOver on the status line. Android and web hands-free (with Hector) are still to do.
- **iOS redesign, all merged (no simulator verification: Limrun is out of credits, CI is the compile check, the owner checks on a device in the next build).** Batch 1: #514 (443b27c8: duels, teams, path builder, review, league, friends, out of hearts) and Settings #519 (663f46fc). Batch 2: achievements with 25 badge medallions #520 (45fb836a); unlock sheet, save a word, podcast quiz in the lesson look, report reasons #525 (7b292537); update required, name prompt, AI consent, season, voice picker, sync notices #527 (40bb9553); Practice call and Hector chrome #528 (9390e1bf), which adds the call tokens `callGlass`, `callMint`, `callRecord`, `callDock` and `callEnd` to `design/tokens.json` (the call screen glass is now the hero navy, not the old green-black); placement, offline finish, weekly recap, Hector states and "See all achievements" #530 (ac25fdf6).
- **Web redesign.** Batch 1 #522 (3bbdf7a0): duels, teams, league, friends, settings, review, goal sheet and out of hearts. Batch 2 #526 (1c0f703d): achievements with the 25 badges (now in `public/badges`), the unlock sheet, season, AI consent, name prompt, podcast quiz, save a word, report and block, placement and the campaign page. The web has no weekly recap, pending-sync notice, update gate or offline finish (native only), no friend nudge or activity feed, and no night look.
- **Help chat on the web, Support milestone 2 (#524, b2b8efef).** `/help`, the entry points, and the AI link chip stored as a trailing `[[link:id]]` marker that is parsed only for AI rows and stripped from the export. `support-body-guard.test.ts` fails if any reader of the message body skips the parser (the staff inbox is covered). No migration. See ARCHITECTURE, "Help chat on the web".
- **Build 65 (#535, ce0a5cfc).** TestFlight upload succeeded (run 43648683142), not submitted. It carries the full iOS redesign.
- **Android redesign (#529 c2cb5347, #531 f5ccc176, #534 39da78fc).** Batches 1 to 3: the unlock sheet, save a word, quiz and placement in the lesson look, name prompt, AI consent, report and block (including the team name), voices, sync and offline notices, save failure, and the Practice call and Hector with the call tokens. The redesign is now on all three platforms. Device checks of #534: the unlock sheet fits at 360 dp (the label slightly overlaps the medal) and the report dialog fits at font scale 2.0; the AI consent dialog buttons at font scale 2.0 are not confirmed, and the TalkBack double readout was not checked on a device.
- **Support milestone 3, staff inbox (#532, 4e1a3bd5).** Migration `20261117100200` is deployed: five `staff_support_*` functions; a ticket can be reopened only within 7 days and only if it is the learner's newest chat; audit rows carry no message text. The admin users route is `users_.$id` (fixed). See ARCHITECTURE, "Support inbox".
- **Known data finding (skills).** The skills chart has no data for learners whose lessons all predate 2026-11-07, because `skill_days` started with #472 and cannot be backfilled. #537 gives it an honest empty state (below).
- **Android redesign batch 3 (#543, e9436afd).** The mini bar shows art, title with minutes left and a gold play button; Next, Transcript and Stop live in the expanded player, as on iOS. Library shell with empty, failed and offline states through `DsEmptyState`, and the Watch shelf. The lesson Speak card and a fallback QuestionCard, This week, Why this mix and the road, the Practice chat and campaign chat chrome (multiline reply), and the Voices picker inside the system bars. One shared `onChoice` token with `OnChoiceTest`, and one TalkBack readout per row.
- **iOS redesign batch 3 (#539, ba015609).** Mini player bar (art, title and time left, play; Next and Transcript moved into the full player), Library shell with `DSEmptyState`, the full player, Learn status header and freeze row, Speak and Translate cards (the old `inStage:false` look is deleted), Hector styling, tab bar tokens and Acknowledgements; dead code removed. The iOS raw-value baseline went from 54 to 13. A new `onChoice` token (and an `onWrong` icon on the recording fill) is covered by a contrast test. Not run on a simulator (Limrun out of credits).
- **Support replies by email and push, and retention (#557, 10cdbebc; Support milestone 6).** Migration `20261117100300` is deployed and verified in prod: `support_notify_queue` with RLS and no anon or authenticated access, the notify trigger on `support_messages`, and `support_purge_old`. A staff reply queues one notice per conversation per 30 minutes; `/api/internal/support-notify` sends a Resend email and a push through `send-push` (APNs and FCM). Text: "You have a reply in Help" with "<first name> · Support team" or "Support team", never Miya, never the message text; an AI reply never notifies. A sweep retries after 10 minutes and gives up after 24 hours; support email is capped at 30 an hour. The owner gets an "N new tickets" digest at most every 15 minutes. iOS has a notification delegate that opens Help; Android type `support` opens the help reply screen. Solved chats are purged 12 months after they were solved; the audit log is untouched. Owner step: set `SUPPORT_NOTIFY_FROM` on Vercel (a verified Resend sender). A real email and push have not yet been received end to end. Follow-ups: the privacy page wording (closed by #564); one email cap shared across all email paths; a pending notice can hold later ones up to 24 hours.
- **Help chat on Android (#544, e9f80ef0; Support milestone 5).** A Help row with a subtitle in Settings, human-only mode while `support_ai` is off, the `[[link]]` marker only on AI rows, polling under `repeatOnLifecycle` with a refresh on resume, a send that survives leaving the screen, and a kept draft. Seven ViewModel tests. Push-tap routing is deferred to milestone 6.
- **Help chat on iOS (#541, cec3a40e; Support milestone 4).** A Help row in Settings, "Get help" on the save-failure screen and on a paywall error, human-only mode while `support_ai` is off, a 2000-character limit counted in UTF-16 units, unsent text kept on the device, an immediate poll on return to the app, and a stale-poll guard. Push-tap routing is deferred to milestone 6. Not run on a simulator (Limrun out of credits).
- **Web redesign batch 3 (#540, d5419a8d).** The podcast transcript sheet in the 6.1 look; the AppShell header chips and tab bar on tokens (no pill); the signed-out landing adapted from the CD 11 mock with no store or Pro claims ("1,800+" is verified: 1,830 lessons, en 609, fr 611, es 610, pinned by a test); reset password, LegalPage, AskingAlphonso, AnswerVerdictPanel, StatPill and TileCard moved to the design-system classes; a shared `DsEmptyState` (hero variant) replaces the hand-rolled empty and error cards in League, Review, Season, Teams and the AI consent gate. The web design baseline went from 63 to 44.
- **Words learned, Skills empty state (#537, 010e7ea3).** The Profile tile that said "words mastered" counted only retired saved words, which was 0 for every learner. It is now "words learned": the distinct lower-cased vocabulary of the current course's completed lessons (the same lessons the lesson count uses), on web, iOS and Android (a probe: 41 lessons gave 183 words). `masteredWords` is still fetched but not shown. With no answers at all, the Skills chart says "Skills start counting from your next lesson". The earlier finding that the tile read 0 is resolved.

### Merged and deployed 2026-11-14 (#511, #512, #516, #515)

- **#511 (e2c85f0a):** hearts and the talk rule below; the 7 stuck learners were restored and a production check found 0 stuck. The web `fetchProgress` write is guarded against an optimistic overwrite of server hearts.
- **#512 (59eeb235) and its fix #516 (4b828b76):** themes below. The first deploy of `20261116110000_themes_royal_and_meadow.sql` FAILED and applied nothing: the old `profiles.theme` CHECK did not allow `royal`, so the rewrite of retired values violated it. #516 drops the constraint before rewriting and a guard test (`themes-consolidation-guards.test.ts`) pins the order. Production afterwards: royal 5, meadow 5, no theme set 16. Lesson: a static review missed this; rehearse a migration's exact statements in a rolled-back transaction on the project before merging (`docs/operations.md`, "Migrations").
- **#515 (7467d66e), Help chat milestone 1 (migrations `20261117100000_support_chat.sql`, `20261117100100_support_quota_kind.sql`).** Data and server only, no screens yet: `support_conversations`, `support_messages` and `support_notes` (service role reads only, every write a `support_*` SECURITY DEFINER function), the learner-side functions, the `support` quota kind (30 AI replies a day, 5 a minute, 50 learner messages a day), the draft help file `src/data/help-centre.ts`, the AI agent core (`support-ai.server.ts`, no tools, no write path), three routes under `/api/support/` and the export. The `support_ai` switch fails CLOSED (off when missing or unreadable) and is OFF in production (verified); people can still answer. A hand-off retries once and then answers 503 `support-unreachable`. Milestone 2 (the screens) waits for the owner to approve the Help mock.

### Progress rules: hearts refill steadily, a talk counts once it earns a star (migration 20261116100000)

- **Hearts refill.** While a learner has fewer than 5 hearts, one heart comes back every 30 minutes, counted from the moment they first dropped below 5 or from the last refill, capped at 5. The wait carries over (losing a heart while a refill is pending keeps the clock; time away adds every heart that came due). At 5 hearts there is no timer. The migration adds `hearts_refill_resolve` and redefines `lose_heart`, `restore_hearts_if_due`, `buy_heart_with_xp`, `claim_review_clear_bonus` and `settle_lesson_hearts` on it, and restores every learner who was stuck below 5 with no timer to 5. The web (`hearts.ts`, store, header, hearts dialog), the complete-lesson Edge Function, the iOS Kit and Android core share the rule and the test vectors; the header shows "+1 in M:SS" next to the count on web, iOS and Android.
- **A talk counts as done only if it earned at least one star.** The path builder drops finished calls with 0 stars from "done" (`callCountsAsDone`). The native apps read the path from the server, so they follow without a code change.

### Themes: Royal and Meadow (migration 20261116110000)

- **Two themes: Royal and Meadow.** Studio Ink, Manuscript and Canopy are removed from web, iOS and Android: pickers, token sets, tile-tone palettes, the unused font families and their licence files, previews and tests. Royal (the default) keeps its light and night looks; Meadow is unchanged. A saved theme that is one of the removed ones moves to Royal silently on every platform (`profiles.theme` is rewritten by migration `20261116110000`, and older app builds that still send a removed value are stored as Royal).

### Device-check fixes (#504, merged 2026-11-13; goes out in build 64)

Owner device check of builds 62 and 63.

- **iOS Watch shelf never loaded.** `WatchShelfHost` hung its `.task` on a `Group` that draws nothing while `videos` is empty, so the task never fired. The loaders now sit on an always-present zero-size anchor (`loadAnchor`); the shelf still draws no empty box. A missing session token now shows "We couldn't load the videos." instead of nothing. The same defect made the "Tap a word to save it" hint (`SaveWordHintLine`) never appear; fixed the same way. Guard: `src/lib/ios-device-check-guards.test.ts` forbids `.task`/`.onAppear` on a `Group { if ... }` with no else, and pins the Watch anchor.
- **"Report this response" unreadable on iOS.** The system `confirmationDialog` draws accent-tinted text on iOS 26 glass. All eight dialogs (reports, block, remove friend, end buddy, kick) now use the app's own `alphonsoChoiceDialog` sheet (`AlphonsoChoiceDialog.swift`), drawn with design tokens. `confirmationDialog` is forbidden by the guard.
- **iOS Learn and Profile scene missing.** `.background(ds.surface)` was applied before `.screenScene(...)`; a later `.background` sits behind an earlier one, so the flat surface covered the scene (since #473). The scene is now applied first. Guarded. Web and Android Learn stay flat by design (the approved round 6.1 mock has no full-screen scene).
- **Goal on the path.** MY PATH starts with a goal card on web, iOS and Android: target level and date, lessons a week and the status, from the server's numbers (`pathGoalCard` in `src/lib/path-goal-card.ts`, `PathGoalCard` in the Kit and in `:core`), opening the goal planner; with no goal it is a "Set a goal" invitation. The iOS MY PATH rows no longer draw the List's near-black default row colour; they use design tokens.

### Friend invites and social flows (#505, merged 2026-11-13; no migration)

- **Invite links survive sign-in on web.** The signed-out guard in `src/routes/_authenticated/route.tsx` now sends the visitor to `/auth` with the page they asked for as `next` (re-vetted by `safeNextPath`); an `/invite/...` link opens the sign-up form. Before, the link was dropped at the door and the friendship never happened.
- **Universal Links on iOS.** `GET /.well-known/apple-app-site-association` is served by the web app (`src/lib/apple-app-site-association.ts`; team ID plus bundle ID, both public) and lists only `/invite/*`; every other page stays in the browser. The app gets the `com.apple.developer.associated-domains` entitlement (`applinks:learn.alphonsoecosystem.app`) in both the Debug and Release entitlements and in `project.yml`. Opening a link shows an "Add {name} as a friend?" sheet (`FriendInviteAccept.swift`; the name comes from `get_friend_invite_preview`, the only thing that can look a code up, through `ProgressSyncClient.getFriendInvitePreview`). A signed build fails without the Associated Domains capability on the App ID and in the provisioning profile; both were done on 2026-11-14 (see "Release tooling" below), so nothing is owed before the next iOS build.
- **Android:** the friend-code field accepts a pasted invite link as well as a bare code (`InviteLink.codeFromEntry`). Android App Links (`assetlinks.json`) still wait on the Play app-signing key's SHA-256.
- **Verified working:** study buddy and duels. Learner-to-learner calls never existed, so there is nothing to fix there.

### Polish: Hector tabs, league flags, brand mark (#506, merged 2026-11-13; no migration)

- **Web Hector keeps the tab bar** (`AppShell.tsx`, `hector.tsx`), so the learner can leave without a special exit.
- **League flags** show on web, iOS and Android only for learners who turned their flag on: `profiles.country` is cleared unless they did, so a row's country being present is the consent signal (`src/lib/country-flag.ts`, `ProfileMath.flagEmoji`). A malformed code draws nothing. Screen readers say "Country XX".
- **Web header brand mark** and the league badge beside the stats.

### Owner decisions (2026-11-14)

- **Themes:** "Royal (light and night) plus Meadow only", and "Meadow stays light, even in dark mode". The shipped Meadow night look was a bug and is fixed (#547, e1e8687a).
- **Support persona:** Miya. Miya is the AI helper and appears in the Help chat only; staff are shown as "first name · Support team".
- **Widget:** it follows Meadow, and the wide widget shows Alphonso and "Best".
- **Practice result:** with 0 stars the button is "Try again" in gold. In a campaign, the next scene comes from the Practice hub v3 result screen ("Try for 3" and "Next scene"), not from the in-call Continue button.
- **Help chat:** the chat-mode reply bar is approved.

### Release tooling and owner decisions (2026-11-14)

- The hearts refill and practice-talk rules were decided on 2026-11-14 and are fixed in the progress-rules PR (see Progress rules).
- **Provisioning profile workflow can enable capabilities (#508, #510).** `.github/workflows/regenerate-ios-profile.yml` has an `ensure_capabilities` input: a comma-separated list of settings-free capabilities (today `ASSOCIATED_DOMAINS`) that it enables on the App ID through the App Store Connect API before it mints the profile, then verifies the new profile carries the entitlement (it still fails loudly if it does not). Run on 2026-11-14 (run 43570547651): Associated Domains is ON for `com.obsidianmedia.learnwithalphonso`, the new profile UUID is `02d1ae14-17d6-4881-8f58-0fa20bcb5af1`, and the owner updated `IOS_PROVISIONING_PROFILE_BASE64` and `IOS_PROVISIONING_PROFILE_UUID` in the `apple-signing` environment. Lessons: the capabilities relationship rejects a `limit` query parameter (#510 removed it), and the `apple-signing` environment only deploys from `main`, so a dispatch from a branch is rejected.
- **Plan for in-app Help chat and a support inbox (#509).** `docs/archive/2026-11/2026-11-14-support-help-chat.md`. The owner accepted the five recommended answers: the AI stays off at launch until the owner has reviewed the help file and ten transcripts; the ticket email is at most one per 15 minutes and carries no learner text; blocked learners still get Help; a ticket reopens if it was solved less than 7 days ago, otherwise a new ticket is made; limits are 30 AI replies a day, 5 a minute and 50 learner messages a day. Milestone 1 is being built (migrations `20261117100000` and `20261117100100`, later `20261117100200` and `20261117100300`); that PR updates the plan.
- **Help chat on the web (milestone 2 of the support work).** A "Help" page (`/help`) with the AI helper and a person behind it, as in the approved round 12 mock: first open with AI on and off, the conversation, "Talk to a person", the four ticket states, and the errors and limits (support unreachable keeps the message and retries safely, daily limit, full chat, offline, could not load). Entry points: a Help section on Profile and "Get help" on the paywall and profile error messages. An AI answer can carry a chip that opens an app screen from a fixed list (never a web address). No migration.

### Library tab with a Watch shelf (#499, merged 2026-11-13; goes out in build 63)

The Listen tab is now **Library** on web, iOS and Android (route `/listen`, deep links and stored ids unchanged). It holds the
podcasts and a **Watch** shelf of short vertical Alphonso videos for the learner's course (hidden when there are none). A video
opens in a captioned player sheet (captions on by default, scrubber, speed) and ends with one tap to a matching practice
item; watching is recorded per user (`video_watches`) and videos are a new stop kind on Your learning path. Migration
`20261115100000_videos_watch_shelf.sql` adds `videos`, `video_watches`, `save_video_progress()` and the public `videos` bucket.
The owner uploads and publishes videos with `scripts/video-tool.ts`; the pipeline that makes them is `docs/VIDEO-PLAYBOOK.md` (tools in `scripts/video/`). Analytics: `video_started`, `video_completed`.

Details: the player is a captioned `<video>` on web, an `AVPlayer` with a WebVTT parser drawing the cues on iOS, and Media3 with the same parser on Android; opening a video pauses the podcast player, `/listen?video=<id>` reopens one, and the shelf shows even when there are no podcasts. `save_video_progress` is the only writer of `video_watches` (clients can read and delete their own rows; deleted with the account and in the data export). `scripts/video-tool.ts` has `add` (row unpublished), `publish` (refuses missing captions or objects) and `unpublish`, all dry runs without `--confirm`. The privacy page now lists video progress with the listening positions. Production: the migration is deployed and the first three videos are uploaded and published as a temporary choice by the owner (they are unpublished after build 63 is checked unless kept). Not run on a device.

### Your learning path (2026-11-13)

### Build 62 batch (2026-11-13, #480 to #498; cut as iOS build 62, #498, on TestFlight and not submitted)

**Learner-facing features.**

- **Explain in my language (#488, migration `20261112100000`).** A short why in the learner's own language, only on tap: a chip on a wrong answer and on word cards, "Say that in <language>" under Practice and Hector replies, a Settings section (My language and a mode). `POST /api/explain` (consent, the owner AI switch, its own quota of 40 a day and 10 a minute; Hector replies need Pro and spend Hector's 150), a server-only `explanation_cache` shared between learners, right-to-left per block. Lesson text stays 100% in the course language. The in-app policy has a paragraph on what is sent.
- **Your learning path (#490).** Personalised, on web, iOS and Android. One pure engine (`src/lib/path-plan.ts`, run on the server by `/api/learning-path`) turns the goal planner's plan, the first-run answers, the Skills radar and the activity tables into a weekly mix, today's list, a seven-day week, the road, recovery choices when behind, per-type streaks and the reasons. Four types (lessons, podcasts with quiz, talk to Alphonso, story campaigns); a video type is a registry entry away. No migration: it derives from `lesson_completions`, `learning_days`, `listen_progress`, `practice_calls`, `practice_stars` and `skill_days`; the learner's switches live in `user_metadata.learner_profile`. Reviewed tags: `src/data/path-tags.ts`; every tunable number: `src/data/path-config.ts` (talk, campaign and quiz minutes are estimates to calibrate from production). Spec: `docs/superpowers/specs/2026-11-12-learning-path-design.md`.
- **Streaks and days use the learner's local day (#497, migration `20261114100000`).** The stored time zone is now the day boundary for streaks and daily activity, UTC when none is known; one rule in SQL (`learner_local_date`) and TypeScript (`localDay`). A one-time bridge keeps every existing streak alive on the switch day. The weekly league, quests, seasons, team missions, review due dates and AI quotas stay UTC on purpose.
- **Podcast quiz mistakes go to spaced review (#487, migration `20261112140000`).** A `podcast_quiz` review source and one self-contained row per missed question, written inside `submit_podcast_quiz`; no client write path, so all three platforms get it.
- **Listen: transcript follow-along, sleep timer, swipe to close (#483).** Per-sentence timings for the 16 published episodes as a data file (faster-whisper used as a clock only), used only while the transcript text still matches; sleep timer (15, 30, 45 minutes, end of episode); swipe to close; a native "this month" listening chip (iOS and Android read `podcast_play_events` from the start of the UTC month, as web does). #493 later swapped the minimise glyph for the design-system chevron.
- **Hearts enforced on the server (#494).** `SERVER_HEARTS` defaults to on (only `shadow` and `off` opt out); the settlement charges only the misses the app did not report, never fails a saved lesson and skips Pro. Shipped builds are unaffected. Before this, shadow data showed 6 settlements and 9 misses, all already reported.
- **Path and player polish (#493).** The Hector daily limit now comes from `GET /api/app-config` (`limits.hectorDaily`), so no client constant holds it; a rest day (or none) in Build my path; every learning-path stop opens on iOS (`PathStopRouting`); the minimise button uses the chevron.
- **Web Hector exit (#480).** A way back to Learn from every full-screen Hector state on the web (paywall Close, "Back to Learn" on loading, subscription-check and activating screens and in the text chat).
- **Hector greeting vs the daily allowance (#482).** All three platforms read today's Hector usage before greeting; at the limit they show the "out for today" copy and fetch no speech; fails open.
- **Optional usage analytics (#489).** PostHog, opt-in, anonymous only: no identify, autocapture, replay, surveys or flags; under-13 devices never send; a cookie banner choice and a Settings switch on web, a neutral step after sign-in plus a Settings switch on iOS and Android; one event list per platform with a parity test. The key is never committed. `explain_requested` and `path_built` are reserved names with no call sites. Details: `docs/privacy-and-data.md`.
- **Staff console, phase 1 (#496, migrations `20261113100000` and `20261113100100`).** Roles and scopes, an append-only action record with a required reason, learner search and page, notes, gift and end Pro through RevenueCat, block and ban enforced everywhere learners meet (a banned token is refused by the web middleware and the five learner Edge Functions), delete, staff management, the second-factor switch `ADMIN_REQUIRE_AAL2`. iOS and Android show "Pro (gift)" and the suspended copy. Phases 2 and 3 are designed (#491) and not started.
- **Story campaigns, batch 3 (#495).** `study-abroad`, `gym-join`, `project-week` and `family-weekend`, three scenes each, in English, French and Spanish together (156 prompts in all), tagged for the learning path; first-name-only sign-up scenes and a stop-and-get-help line in the gym class. Not read by a native speaker.

**Content.**

- **French and Spanish drills, explanations and scene fixes (#481).** The conjugation gate now knows irregular stems and holds every level at budget 0; 97 generic explanations rewritten (`romance-explanations.test.ts`); the clinic guard wording fixed in French and Spanish; Spanish directions persona; 7 French connector cards.
- **American spelling and the remaining English fixes (#485).** 90 more review fixes, about 380 American-English overlay entries, `american-english.test.ts` (empty allow-list) and `english-explanations.test.ts`; 12 scene prompts changed with aliases for older builds. Answer keys changed in places (for example a1p4q6 "at the weekend" to "on the weekend"), so the owner reseeded.
- **French and Spanish word cards, A1 and A2 (#486).** 1,663 cards got an authored meaning and example; `vocab-meanings.test.ts` covers fr and es; `romance-tables-audit.test.ts` checks the option gate's own tables.
- **French and Spanish word cards, B1 to C1 (#492).** 2,253 more cards; the card gate covers every level of both courses. About 190 cards have an English term, so their example is plain English.

**Infrastructure, tests and docs.**

- **Types regenerate by themselves after a deploy; concurrent completion test (#484).** `regenerate-supabase-types.yml` runs after CI's deploy job succeeds on `main`; `lesson-completion-concurrency.test.ts` runs against a real Postgres in the `e2e-signed-in` job.
- **Android instrumentation job and a frontable "here" (#482).** The Instrumentation tests job was failing on every run because the smoke test waited for a button a fresh install no longer shows; it now waits for the first question and its summary lists failing tests by name. A new `here-adverb` rule in the question-variety gate.
- **Docs (#491).** The staff console and in-app support design and the phase 1 plan. This pass (the build 62 docs PR) adds `docs/VIDEO-PLAYBOOK.md`, `scripts/video/`, `docs/privacy-and-data.md`, status tables on the learning path, Explain and staff console specs, and refreshed counts.
- **Build 62 (#498).** `CURRENT_PROJECT_VERSION` 61 to 62 (both places in `project.yml`); on TestFlight, not attached or submitted.
- **Counts on 2026-11-13.** Web Vitest 6,966 passed + 8 skipped in 549 files; Swift Kit 1,631 test functions; Android JVM 1,221 (core 911, app 310) plus 18 emulator tests. English bank 3,726 questions; all three courses together 9,831.


### Build 61 batch (2026-11-07, #452 to #477; cut as iOS build 61, #479)

- **Design tokens for the marketing site (#452).** A `marketing` block in `design/tokens.json` (heading sizes, section spacing, frame radius); the apps and the exporter ignore it. The marketing site (separate repo) went live reading it.
- **Web QA fixes (#469).** `/listen` renders an `Outlet`, so folders open; sign-in, settings, consent and voice sheets use the round-6 `ds-*` tokens; French profile shows one XP total; "Practice" spelling; the two "Adult" age bands are distinguished ("Mid-life"); the Sound effects switch also turns haptics off. New tests: `listen.route.test.tsx`, `signin-round6-tokens.test.tsx`, `settings-round6-tokens.test.ts`.
- **Hector remembers on the web (#470).** `/api/hector-respond` reads the learner's own open weak-spot labels on the server (Pro and AI consent only) and primes the call, as on iOS; no client field can supply it.
- **Held-back content fixes (#471).** 56 of 59 held roleplay, premise and podcast-quiz fixes applied (3 partial, 3 skipped with reasons), plus 16 previously refused fixes. 45 shipped prompts changed, so `legacy-prompt-aliases.json` (frozen old to new) lets `/api/chat` accept older builds' text (`canonicalSystemPrompt`); `ALL_SYSTEM_PROMPTS` is unchanged. Curriculum reseeded and the podcast quiz seed file run once by hand.
- **Profile data (#472, migration `20261107120000_profile_data.sql`).** `learning_days`, `mastered_words`, `learner_time_zones`, `skill_days`, `get_my_league_standing`, and a mastered marker in `apply_review_grade`. Server-written, own-row read, cascade on deletion, in the export. Time zone is display only. Tested against real SQL in PGlite.
- **Learn and Profile layout (#473).** Learn pins the current unit and folds finished units and rooms; Profile has Overview, Progress and Social tabs. Same rules on web, iOS and Android.
- **Listen redesign (#474, migration `20261107130000_listen_progress.sql`).** Rooms shelf, folder view, mini and full players, and "continue listening" through `listen_progress` and `save_listen_progress`. No transcript follow-along, sleep timer or backfill.
- **Skills radar and new Profile data in the UI (#475).** Radar (3 skills with 5 answers each, else the empty state), week rings in learning minutes, words mastered (relabelled "words learned" and recounted from lessons in #537), league rank and week end.
- **iOS QA fixes (#476).** Listen tiles and headers sized correctly, the "Call Alphonso" button works again (pictures no longer take taps), words no longer break at the largest Dynamic Type sizes, "1 lessons done" pluralised.
- **Final polish (#477).** The first run that ends on Hector opens Hector (placement is skipped for it); the Canopy theme and web legacy colour names read the round-6 tokens; one Achievements entry; segmented Call/Chat; iOS chat bubbles with the learner on the right; Friends skips the age gate when an age band is known; Listen leaves room for the mini player.

### Build 60 batch (2026-11-06 to 2026-11-07, #430 to #466; cut as iOS build 60, #468)

**Visual round 6, the new look on every platform.**

- **Foundations (#437).** One token source, `design/tokens.json` (Royal and Meadow palettes, each light and night, type scale, space, radii, pressable edge, elevation, motion). `bun scripts/export-design-system.ts` writes every mirror: web `--c-*` variables, `bg-ds-*` utilities and `.ds-type-*` classes, Swift `AlphonsoDS`, Kotlin `AlphonsoTokens`. Bricolage Grotesque and Figtree are bundled as variable fonts on all three platforms (OFL text included), with 22 drawn icons and the unit-to-room map. Drift guards: `design-system-sync.test.ts`, `design-tokens.test.ts` (the spec page's 72 contrast checks), `design-fonts.test.ts`, Android `AlphonsoTokensSyncTest`. A raw-value baseline ratchet stops hard-coded colours and sizes from coming back.
- **Lesson flow in the unit's room (#445 web, #451 iOS and Android; #450 fix).** Every question sits in its unit's room with Alphonso reacting (talking, listening, smiling, "hmm"). The question is his speech bubble, answers are numbered pressable buttons, the verdict sheet shows the right answer with a speaker, and the lesson start and finish screens are in the room (confetti, count-up tiles, achievement toasts). Lesson length ("About N min") comes from `src/data/lesson-timing.json`. The per-answer "+10 XP" chip appears only when the server will pay it on a replay (#450, `answerXpChip` in `src/lib/lesson-xp.ts`).
- **First run and profile pictures (#453 web, #458 iOS and Android).** `/welcome` asks 8 questions in rooms that change with the answers (name, course, native language and country, goal, level, daily time, age range, interests), then two real taste questions, a plan, and sign-in. After sign-in, `/hello` saves the answers once, offers 16 animal profile pictures (presets only, no upload), asks how the learner heard about us, and introduces Hector. The answers live in `user_metadata.learner_profile`; the picture in `profiles.avatar_seed`; the country in `profiles.country` only while "Show my flag on leaderboards" (off by default) is on. The age screen is neutral, and choosing Under 13 stops the flow on the device with nothing sent. A learner who skipped it can finish in `/complete-profile`.
- **Alphonso Pro paywall (#454 web, #462 iOS and Android).** "A tutor who remembers you": Hector in his library, a labelled example call, yearly and monthly side by side, price and trial taken only from the store offer (StoreKit, RevenueCat package, or `/api/pro-offering`), a calm "Coming soon" when no offer is configured, and a welcome screen after buying. No daily limit number is shown.
- **Profile (#459 web, #463 iOS and Android).** Hero with picture, flag and course switcher, streak, XP, words and lessons, week rings, minutes spoken, a 3-month heat map, personal records, level progress, weak spots, "Hector noticed", achievements, league, friends this week and an image-only share card. The web reads it all with one server function, `getProfileOverview`; native does one batched read of the same tables.
- **Practice hub with stars (#461 web, #464 iOS and Android).** Alphonso's café, Today's pick (a scenario that practises the top open weak spot), Continue, campaigns as picture stories with each scene's stars, the Hector card, a pre-call sheet and a result screen. **Stars are computed on the server**: migration `20261107032021_practice_stars.sql` adds `practice_calls` (the server's tally of judged replies, written only by `record_practice_reply` from `/api/chat`) and `practice_stars` (best stars per user, course and item). `POST /api/practice` finishes a call and `finish_practice_call` keeps the best. 1 star for a finished call, 2 for at least 80% right, 3 for every reply right, 4+ words each and none in English (`STAR_RULE` in `src/lib/practice-stars.ts`). Both tables are own-row SELECT only for clients, cascade on account deletion and are in the data export.
- **Sign-in screen (#466).** The sign-in screen on all three platforms now uses the first-run room and speech bubble; iOS and Android get keyboard fixes (a Done button, tap or drag to dismiss). `signin-source-guard.test.ts` fails if iOS or Android lose Apple, Google, email code, the bot check or the keyboard handling.

**Sound, speech and data.**

- **Sound effects (#456).** Nine short CC0 effects (Kenney.nl) on web, iOS and Android, behind a "Sound effects" switch in Settings (on by default, stored on the device). They play for right and wrong answers, lesson complete, XP and achievements, taps and call start and end, with light haptics on phones. One small player per platform (`src/lib/sfx.ts`, Kit and Android `SoundEffectGate`) never plays over Alphonso or Hector and never interrupts a voice.
- **Alphonso speaks his opening line (#455).** In a Practice call and each campaign scene the opener is now spoken (iOS and Android never spoke it; the web is hardened). It goes through `/api/tts` once per text, voice and course per session (`OpenerSpeechCache`), and waits for the call-start sound.
- **Hector greets the learner (#457).** A Hector call opens with a greeting built locally (four templates per course, no model call), using the first name only when it looks like one and the most recent weak spot only by our own label. It is the first turn of the conversation and cannot be reported.
- **Minutes spoken (#436, privacy text #438).** Migration `20261106100000_speech_days.sql` adds `speech_days (user_id, day, speech_seconds)` and `add_speech_seconds`. `/api/stt` records the settled length of a successful transcription per UTC day; nothing else is stored (no audio, no text). It feeds the Profile's "minutes spoken". The privacy policy mentions the daily total.
- **Hector reads the call setting before the first render (#439).** Fixes a one-frame flash of the full-screen call when "Show Alphonso while practising" is off, and the flaky test it caused.
- **Voice choice (#433).** Free per-language voices for Alphonso and Hector in Settings (`user_metadata.voices`, a server allow-list of Deepgram voices).

**Content.**

- **Content review pipeline (#430).** `docs/CONTENT-PLAYBOOK.md` (required reading for any content change), `scripts/content-review/run.ts` and `src/lib/content-review/`: free deterministic flags, two independent model reviewers, a judge that writes constrained patches, a spend ledger with a hard cap set in code, and a mandatory `snapshot`/`check` step on changed items.
- **Content fixes from that review (#440 to #449, #460, #465).** English A1 to C1 and placement (#440, #441, #442), French A1 to C1 (#443, #444, #446), Spanish A1 to C1 (#447, #448, #449). The fixes live in `src/data/review-fixes/<course>.json` and are applied to the bundles on web, iOS and Android. #460 and #465 apply the answer-key changes the owner approved (15 in total).

**Choose Alphonso's and Hector's voice in Settings (2026-11-06, #433, 5d0c44aa; in no build yet).** Free for everyone. Each language has an allow-list of Deepgram Aura-2 voices (English 32, Spanish 15, French 2) with defaults (English saturn/hermes, Spanish javier/alvaro, French hector/hector); Hector now has his own voice. The choice is stored in the account's metadata and checked on the server; there is no migration. Previews are short static clips in `public/voices/` that the apps stream. Review fixes: a web voice cache no longer leaks between accounts, and the Android kit test now uses one list of layer files (four unused ear files deleted).

**Build 59 (2026-11-06, #431, f93b2207; iOS, TestFlight, not submitted).** `CURRENT_PROJECT_VERSION` 58 to 59; `ios-release.yml` run 42184205138 uploaded it. It carries the full-screen call, the realistic kits, the server-side changes below and the FR/ES drill options. No Android build for now. Limrun QA passed 9 of 10 on main (49447f0b); the one failure was fixed in #429 and re-checked. Dark mode and the Hector paywall (StoreKit) cannot be checked on the simulator.

**Full-screen call with Alphonso, and Hector's Pro call (2026-11-05 and 2026-11-06, #416, #418, #419, #425, #426, #429).** Practice speaking is a full-screen call: a call bar with a timer, Alphonso drawn large, a live caption, a voice tile for the learner, controls (chat sheet, hold to talk, hang up) and a bottom sheet for the transcript. Each scenario has its own room picture, with a default study room in light and dark. #426 swaps in the realistic Alphonso kit and gives Hector the same call on iOS, Android and web (Pro). #429 fixes an iOS layout where the room picture widened the screen; it is now a background. Not run on a device.

**Server-side hearts in shadow mode, separate subscription identifier, update gate, native bot check (2026-11-06, #420, #422, #421, #423).** #420 adds server-side hearts, off by default (shadow mode) behind `SERVER_HEARTS`. #422 keys subscriptions on a separate identifier. #421 and #423 add a minimum-build gate and a native bot check, both switched on later by configuration.

**Voice input budget by audio length, and report retention (2026-11-06, #417, #412).** #417 reserves then settles a speech-to-text budget measured in audio seconds. #412 keeps reports for 90 days after an account is deleted; the privacy policy says so.

**French and Spanish A1/A2 conjugation drills and the review panel (2026-11-06, #427, #428).** #427 fixes conjugation-drill options so only one is a form of the bracketed verb, with a verb-form gate. #428 adds a review tool and its first run over 302 items (7 agreed fixes, 77 disagreements kept for decision; see `docs/content-panel/`).

**Tighter limits, sessions and access checks (2026-11-05).** Size and length bounds on speech, chat, weakness analysis and voice choice; the AI switch covers every paid route; Pro counts only real-store purchases; deletion and export confirm the session with the auth server; the export covers every account table; client writes are column-limited and rate-capped, new database functions are closed by default, and usage rows have retention; iOS and Android end the server session on sign-out and keep the session on the device; new passwords need 10 characters; optional web captcha and admin second factor; stored Apple tokens can be sealed; stable error codes; CI pins and checksums its tools, scopes secrets to environments and keeps binaries one day. The TestFlight-only 3D preview is removed. Practices and guards: `docs/security.md`. Migrations `20261105100000` to `20261105100600`. In no build yet.

**Hardening from the Codacy review (2026-11-05, #399, ef63789d).** Hardened sign-in return paths, image loading and push token handling, and stopped logging upstream response bodies. In no build yet for the native parts.

**Placement test question quality, English, French and Spanish (2026-11-05, #396, ac07ad28).** Re-measured hard-defect rate, main to branch: English 20% to about 2%, French 27% to 0%, Spanish 40% to about 2%; absurd options 8 to 1, 8 to 2 and 4 to 1 (the "Nighting" / "Good nightly" item is fixed). 17 answer keys changed; band ids and counts are unchanged. The distractor gate and the French and Spanish gate (`romance-options.test.ts`) now cover the placement banks, and `docs/distractor-policy.md` has a "Placement banks" section. The items that need a native judgement are listed in the PR comment. The adaptive-skip scoring problem and the question counter are a separate change (#395, in review). In no build yet.

**All third-party GitHub Action steps pinned to full commit SHAs (2026-11-05, #400, 74e54f9c).** 46 steps; every SHA was checked against its tag and no version changed.

**TestFlight-only "3D Alphonso (preview)" screen on iOS (2026-11-05, #393, 3df50134).** A WKWebView hosts a bundled three.js page (studio environment lighting, soft shadows, GTAO, a roughness clamp for the velvet robe, a compare switch, framing, a voice line with head motion, body-language buttons). The model loads at runtime from a Higgsfield CloudFront URL, so no `.glb` is in this repo. The tile sits at the top of the Practice tab and is gated by `BuildChannel.isTestFlightOrDebug` (a DEBUG build or a sandbox receipt); the guard test is `src/lib/ios-3d-preview-guards.test.ts`. Review fixed 4 defects (a gate test that could not fail, no 45 s load timeout, no navigation lock, no teardown). **Risk: App Review also runs on a sandbox receipt, so App Review would see the preview tile. Build 57 must not be submitted for review, and before any App Store submission the tile must be removed or the gate changed.** Known leftover: the `AVAudioSession` `.playback` category is not reset when the screen closes. **Outcome (2026-11-05): the owner tried it on build 57 and rejected it (plastic and stiff, like a statue, not up to publishing standard), so the AI-generated 3D Alphonso path is closed and no mouth or jaw work follows. The next build must remove the preview tile, screen, files and guard (or at minimum switch them off) before any submission.**

**Build 57 (2026-11-05, #394).** `CURRENT_PROJECT_VERSION` 56 to 57; `ios-release.yml` dispatched on main for a TestFlight upload only, not submitted. Uploaded with no errors (release run 41980992768 on main d79c8934, delivery UUID 1032ad08-ec77-4bff-b9bf-69d5fa791c97) and processing in App Store Connect, not attached to a review. **It must never be submitted: it has the preview tile.** It carries the 3D preview screen above and the merged content changes since build 56 (#389, #390, #391). Not in it: the placement fixes in progress.

**French and Spanish A1/A2 lesson quality, first pass (2026-11-05, #391, 4c9c7751).** Measured like English: random questions judged as a careful teacher would. An independent reviewer re-measured with a fresh seed (60 per language, the same ids on main and on the branch): French problems 40% to 7% (10% counting borderline), absurd options 28% to 0; Spanish problems 35% to 10%, absurd options 15% to 0. What changed: wrong options are now the answer's own kind of word first (vocabulary questions with a wrong-class option: French 242 of 675 to 4, Spanish 226 of 735 to 3); 302 fill-in sentences have wrong options written for them in `src/data/romance-cloze-options.ts`, with a short clue where two words fit; a walk bug is fixed (the seeded step of 7 visited only two candidates in a 15-line pack, so 278 Spanish questions had two wrong options instead of three); 50 listening items no longer offer a homophone of the answer. New gate `src/data/romance-options.test.ts`, policy in `docs/distractor-policy.md` ("French and Spanish"). No id or order changed, every answer is identical and the English bundle is byte-identical, with these exceptions: 2 listening sentences were rewritten (their audio changes), 9 translate questions swapped one accepted alternative, and 138 Spanish questions went from multiple choice to fill-in with the same answer. Still open: conjugation drills where only one option is a form of the bracketed verb (`fra2p6` reflexives and several Spanish packs); fill-in explanations that all read "x is correct here"; B1 and above and the generated sentence packs; and the Spanish Minimal Pairs lessons, whose old listening questions had two right answers by ear in Latin American Spanish (vasto and basto sound identical) and are now fair but plain listening, a product decision. A native-speaker check is owed (the list is in the PR body). iOS and Android bundles re-exported; question ids and lesson sizes are unchanged, so current builds do not get the 409 that #378 caused; in no build yet.

**Three English leftovers from question variety fixed (2026-11-05, #389, bb5398c0).** The a1p9q37 reorder, which reverses naturally ("These socks don't match my shoes"), is replaced by a single-order sentence; "want" and "I'd like" are no longer accepted for "need" in a1p20q36 and a2p15q36 (the pair joins the confusable-pair guard); the a2p3 and a2p20 reorders practise than and as...as again. The question-variety gate now catches reversible match relations, would like / needs / wants and swappable comparisons, and its object-pronoun exemption ("He is happier than I" needs different words) is narrower. Known and not fixed (pre-existing): the gate misses a frontable "here" (a2p16q34). No question id or lesson size changes. iOS and Android English bundles re-exported; in no build yet.

**Four more story campaigns (2026-11-05, #390).** `market-day` (A1), `dinner-guest` (A2), `lost-bag` (A2) and `refund-return` (B1), three scenes each in English, French and Spanish, authored in `src/data/campaigns-batch2.ts`; iOS and Android bundles re-exported. Adds `campaigns-quality.test.ts` (length bounds, language of each text, brand and placeholder bans, openers that ask something, every scene completable in order). French and Spanish lines await the native-speaker check. The chat allow-list derives from the campaign data, so there is no server change: 9 campaigns per language (`city-day`, the four from build 56 and these four) and 120 chat prompts in total. In no build yet.

**Podcast quiz on web, iOS and Android (2026-11-04, #374, #375, #376, #381; backend and web live on merge, iOS and Android in no build yet).** After an episode ends the web player offers a 6-7 question quiz: 110 authored questions for the 16 episodes, 10 XP per correct answer (at most 70 an episode, no pass mark), a replay pays only the improvement. Grading, XP, the streak and the activity day are one transaction, `submit_podcast_quiz`, behind the new Edge Function `complete-podcast-quiz` (the sixth) and a web server function; clients send answers, never a score. It shares the lesson hourly ceiling. New tables `podcast_quiz_questions` and `podcast_quiz_awards`, migrations `20261104100200` and `20261104100300` (seed, generated from `src/data/podcast-quizzes.ts`). On iOS the quiz is offered when an episode finishes and from a row button under each episode that has one; Android (#381) offers it the same way in Listen, through the same Edge Function.

**Anti-farming and a smaller voice allowance (2026-11-04, #367).** `complete-lesson` refuses more than 60 completions per user in any rolling hour (`lesson_completion_hits`, `consume_lesson_completion_slot`; offline replays are counted at their clamped completion time so they are not refused). Owner decision: no minimum lesson time and no daily XP cap. The speech-to-text daily allowance goes from 300 (a leftover debugging value) to 120.

**Sentry crash and error reporting (2026-11-04, #368).** Web, iOS and Android report to Sentry (org `obsidian-media`, projects learnwithalphonso-web, -ios, -android), production builds only. No user identity, IP storage off, data scrubbing on, no replay, tracing off, fetch breadcrumbs off, UUIDs and query strings scrubbed, emails and tokens removed. The iOS privacy manifest declares Crash Data; the privacy policy and Play data-safety answers were updated. Source maps and dSYMs are not uploaded yet (needs the owner's auth token). See `docs/sentry-crash-reporting.md`.

**Save words from French and Spanish lessons (2026-11-04, #371 web, #373 iOS, #372 Android).** In the French and Spanish courses only text the question itself proves is course-language is tappable, and the saved sentence is that text. One shared `save-word-spans.fixtures.json` (three byte-identical copies) pins the rule on all platforms; `TappableText` has an explicit mode on iOS and Android. (#373 also restored word saving in Hector replies and transcripts, which #371 had switched off in French and Spanish.)

**Real meanings and examples on every English word card (2026-11-04, #366, #369).** All of English A1 to C1 (2,629 cards) now carry an authored meaning and example instead of the quiz explanation, optional `term` / `termFromLeft` fields name the card word, and `src/data/vocab-meanings.test.ts` gates every level. French and Spanish cards have no authored meaning yet.

**Vocab photos, passes 3 to 7 (2026-11-04, #352, #353, #360, #370, #379).** 1,288 live photos (English 444, French 419, Spanish 425), including the first new French and Spanish photos since the second pass; pass 7 added 134 (Spanish 71, French 63), all approved and uploaded by the owner. Build 55 carries 886; #360, #370 and #379 ship in the next iOS build.

**English A1/A2 distractor policy and its gate (2026-11-04, #351, #358, #363, #365).** A wrong option must be the same kind of word as the answer, tempting, and ruled out by the sentence or a specific clue (`docs/distractor-policy.md`, `src/data/distractor-gate.test.ts`, slot types, `pack-extra-vocab.ts`). About 830 questions rewritten in place (ids, answer text and answer position unchanged; table in `docs/archive/2026-11/content-fixes-a1a2-phase1.md`); every gate budget is 0. A teacher-read sample against main measured 25% problems before #365 and 10% on its branch.

**Build 56 on TestFlight, not submitted (2026-11-05, #387; release run on main 14cd9eb0).** Uploaded with no errors and finished processing in App Store Connect (VALID); not attached to a review, not submitted; no Android release with it. A Limrun run of its code on a fresh account passed (2026-11-05): emailed-code sign-in, the name step, placement, a B1 lesson with Alphonso asking each question, word cards with meanings and examples, and lesson complete (+30 XP and streak 1, matching the database); the Practice tab showed 5 campaigns, and in-app account deletion left no rows. Since build 55 it carries: content rounds 2 and 3 and four story campaigns (#363, #364, #365), real word meanings on all English cards (#366, #369), anti-farming and the 120/day voice limit (#367), Sentry (#368), the French and Spanish photos (#370, #379; 1,288 in total), save-a-word from French and Spanish lessons (#371 to #373), the podcast quiz and its fixes (#374 to #376, #381, #384), visual round 5 (#380) and question variety (#378).

**Question variety for A1/A2 (2026-11-05, #378, ee9027d0).** Lessons go from 5 to 8 questions (reorder, listening, translate added) and the maximum XP per lesson from 70 to 100. Existing iOS TestFlight builds 51 to 55 get HTTP 409 on those 210 lessons, so update to build 56; there is no server grace window. A final reviewer re-measure found under about 1% clear defects in every question type; three mild items were left for later and fixed in #389.

**Visual round 5 (2026-11-05, #380, 045e5aa7).** Alphonso asks the question on every question type on web, iOS and Android. He is large on tall screens, shrinks to a small avatar for long prompts or media, and drops out on short screens or large text (`src/lib/asking-alphonso.ts`, iOS Kit and Android core `AskingAlphonsoLayout`, measured by `e2e/asking-alphonso.spec.ts`). iOS and Android also put a card behind the streak-freeze row. Ships in build 56.

**iOS podcast quiz fixes (2026-11-05, #384).** Limrun QA found that after answering questions 1 and 2 the choices on question 3 could not be selected. Cause: plain-style choice buttons were tappable only on their text glyphs, so short answers had dead centres; fixed with `.contentShape` on the whole card. The "Take the quiz" button on the Listen list was green text on the background photo; it is now an opaque chip with ink text at contrast of at least 4.5:1 on iOS and Android. Limrun re-verification passed on a Release simulator build of main (all 7 questions answerable, the chip readable).

**Build 55 on TestFlight, not submitted (2026-11-04, #361; polish #350, #349, #355, #359).** Word card without a photo is a coloured band, rewards sit above the pinned Continue, a wrong answer is coral, the notification permission is asked from an in-app card after the second lesson (iOS and Android) instead of cold after the first, the privacy manifest declares Product Personalization, and iOS can buy a streak freeze with XP (75) from the Learn screen. Build 56 followed (see above).

**Visual refresh, rounds 1 to 4 (2026-11-03, #341, #347; builds 53 and 54, #346, #348).** 3D icons (Microsoft Fluent Emoji 3D, MIT), tile colours and chunky buttons on web and iOS, character poses, scene backdrops and looping clips, a Learn path map, a full-screen lesson-complete screen, a green/red answer verdict panel with Alphonso, and a one-word-at-a-time card deck.

**Alphonso Pro on the web, sign-up by code, OpenRouter (2026-11-02 to 2026-11-03, #338, #339, #342, #343).** AI text moved from NVIDIA's trial API to OpenRouter (an ordered `LLM_CHAT_MODELS` list, default `anthropic/claude-haiku-5.5`, reasoning always off, provider allowlist `LLM_PROVIDERS`). Hector is on the web behind the same Pro subscription (RevenueCat Web Billing; `/api/pro-status`, `/api/pro-offering`, `/pro-return`; a separate `hector` quota of 150 a day; web billing is cancelled before an account is erased); the live paywall waits for the owner's production RevenueCat setup. Web email sign-up now finishes with the emailed 6-digit code (the confirmation email has no link). Build 52 is #340.

**Pre-launch hardening (2026-11-02, #337).** Bounded vocab-image link retries, recoverable account deletion, same-episode iOS download coalescing, nonce-based CSP and HTTPS HSTS on the learner and admin apps, offline-review and clock-skew fixes, and real-Postgres concurrency and privilege tests.

**Backend hygiene and web quality (2026-11-04, #354, #356, #357).** `content_reports` INSERT is column-level; `profiles.active_language` dropped (never written; migration `20261103100100`); a dated offline replay never moves the activity marker backwards; `ios-release.yml` states whether it uploaded; the words-to-learn deck and the podcast scrubber on web are keyboard and screen-reader friendly.

**Growth and launch prep (2026-10-18, #329 to #336).** Honest landing copy and Support links, the language chosen before the level test on web, sign-up attribution (utm tags and landing time, once, with cookie consent; `docs/attribution.md`), TestFlight "What to Test", a `submit-beta-review` command in `asc-release-ops.ts`, and the auth-config check now reports the live email limits.

**iOS: Hector and podcast transcripts are tappable again in French and Spanish (2026-11-04).** #371 made `TappableText` treat "no spans" as "nothing linkable" outside English, which switched off word saving in Hector replies and podcast transcripts in the French and Spanish courses (both are wholly in the course language and passed no spans). Which words are tappable is now an explicit, required `TappableText.Mode` at every call site: `.allWords` (Hector, transcripts, generated practice, English lessons), `.spans([...])` and `.plain`, with `Mode.lesson(course:spans:)` for lesson explanations (English: all words; French/Spanish: the proven spans, else nothing). `ios-save-word-guards.test.ts` pins every caller to its mode. The app target compiles only in CI.

**Android: save words from French and Spanish lessons (2026-11-04; Android, no build yet).** Port of the web and iOS rule from #371. In the French and Spanish courses only text the question itself proves is course-language is tappable (translate answers, listening audio text, speak answers, and mc/fill answers whose prompt names the language), and the saved sentence is that text, never the English around it; with no such text nothing is tappable, and generated practice stays English-only. English lessons, Hector, Practice, Campaign and transcripts are unchanged. New `CourseLanguageSpans`, `SaveWordParts` and `SavedWordPolicy.scope` in `core`, with the tappable words an explicit, required `SaveWordMode` (`AllWords`, `Spans`, `Plain`) at every `TappableText` call site and a source-guard test pinning each caller; the Kotlin test asserts every French and Spanish question against the same `save-word-spans.fixtures.json` as web and iOS, and the freshness test in `src/lib/save-word-spans-fixture.test.ts` now covers the Android copy (`bun scripts/export-save-word-fixtures.ts` writes all three). Not run on a device.

**More story campaigns (2026-11-04).** Four new campaigns in English, French and Spanish (3-4 scenes each): first week at a new job, doctor's visit (practice only, no medical advice), trip by train, and moving to a new flat. `ALL_SYSTEM_PROMPTS` grows from 45 to 84. Bundled iOS and Android campaign JSON re-exported; `campaign-catalog-guards.test.ts` keeps the list screens and the bundles honest.

## V5 — iOS Canopy theme, English content quality, GDPR export fix, podcast library (2026-09-23 – in progress)

**Build 58: talking Alphonso and placement fixes (2026-11-05, #408, #395, #411; iOS, TestFlight, not submitted).** The Practice speaking session shows an animated Alphonso whose mouth follows the spoken reply (a setting, on by default; the artwork is a small set of layered WebP images). The placement test counts questions as "Question N, up to M" and no longer loses credit for skipped questions. Build 58 also carries the hardening from #407. Not yet run on a device.

**Dependency updates, access and limit hardening, test date fix (2026-11-05, #406, #407, #409).** #406 updates seroval, zod, vite, vitest and jsdom (12 resolved versions; the dependency audit drops from 23 findings to 1 moderate). #407 tightens limits, sessions and access checks across the web app, the database, the apps and CI (seven database migrations, new request limits, stricter database privileges, workflow permissions and environments). #409 fixes a podcast-quiz test that depended on the current date and failed on every branch after 12:00 UTC on 2026-11-05.

**Docs refresh after the 2026-10-17 batch (2026-10-18, #328).** README: Android now has the newer iOS work (AI consent, public-name step, hearts gate, report an AI reply, French and Spanish conversations, offline-sync and podcast-player reliability, save any word), none of it run on a device; save any word is listed on web, iOS and Android, with transcript words saved under the episode's own course; the Pro section mentions the yearly plan picker and iOS hands-free Hector. AGENTS: the signed-in Playwright flow and its CI job, and current test counts (web 3,612, Swift Kit 1,080, Android JVM 758).

**Android: podcast player follow-ups (2026-10-17, #327; Android, no build yet).** Closing the player now stops it and clears the loaded episode (as sign-out does), so a notification or headset button cannot replay what was closed. The same when an episode that is not downloaded is started with no connection: the episode that was loaded before is cleared, so a notification Play cannot sound it under the new episode's bar. A notification's Play on an episode that showed a failure clears the failure instead of playing under the banner. A call that suppresses playback while an episode loads no longer ends as a false network failure (the wait for sound pauses while suppressed and starts again afterwards). A failure whose verdict was thrown away no longer leaves the player ignoring the next tap. The published-episode index stops after 200 pages and refuses to be used for pruning downloads. Not run on a device.

**Android: offline queue hardening (2026-10-17, #324; Android, no build yet).** Follow-ups to the offline queue: a sync pass checks the signed-in account before every request and stops the moment it changes, so one account's queued rows are never sent under another account's token (each pass gets a client whose token reads and refreshes are checked against its account inside the session lock, so even the re-mint after a 403 and the retry after a 401 send nothing under the new account); rows queued before owners were recorded are resolved once, right after the session is restored (given to the restored account, or dropped if nobody was restored), and no pass runs before that; the read-modify-write of the sync-state row is one transaction, so the orphan flag cannot be reset by a concurrent progress write; and signing out (or switching account) clears the ended account's data from the app's own scope, so it also happens with no screen on and cannot be cancelled by one; a launch with no restorable session clears whatever the previous account left behind. Not run on a device.

**Podcast transcript words are saved under the episode's course (2026-10-17, #326; web and iOS, no build yet).** Tapping a word in a transcript always filed it as an English word, so a French learner's word from a French episode was defined and saved in the English course. Now the course is the episode's own `course`, else the course of its root folder, else the learner's active course (never a fixed English). On the web, French and Spanish transcripts are now tappable (they were plain text because lesson text mixes in English; a transcript is wholly in one language), and the folder list and episodes carry `course`. The rule lives in `transcriptSaveCourse` (web `podcast-tree.ts`, iOS Kit `PodcastLibrary`). Not run on a device; the iOS Kit test could not be run locally.

**Android: save any word (2026-10-17, #325; Android, no build yet).** Tap a word in a Hector reply, a Practice or Campaign reply, an English-course lesson or review explanation, or a podcast transcript (saved under its episode's course) to save it with the sentence it was tapped in: a sheet shows the word and its sentence, saves on demand through `/api/define-word`, then shows the meaning, and the word comes back later in Review as a multiple-choice card (the review screen now treats `saved_word` rows like Hector weakness rows). The same rules as iOS and the web: the sentence is the one the word was tapped in (the web's segmenter ported with its tests), the request is checked against the server's own rules before anything is sent, saving needs the account's AI consent (a withdrawn consent shows the usual choice, then saves), only the English course offers it in lesson text, and the failures say the same things (500-word limit, daily limit, offline, sign in again, try again). A "Tap a word to save it." hint shows the first three times under a lesson explanation. TalkBack reads a reply as one element with a "Save a word" action, and a long press over a word still opens the report menu. Not run on a device.

**Android: podcast playback and downloads (2026-10-17, #323; Android, no build yet).** The Listen player now shows playing only once the player confirms it (a spinner while it loads), and a missing, broken or offline episode shows why with a Retry button instead of a play button that does nothing: a HEAD request tells Supabase's HTTP 400 for a missing file apart from a dead network, a load or stall that never recovers times out after 20 seconds, and an episode that was not downloaded says "Download this episode to listen offline." when there is no connection. Finishing an episode rewinds it, marks it complete and shows Play. Downloads are checked before they are kept (HTTP 200, an `audio/` type, the declared length, and at least 2,000 bytes a second of audio), with the same failure copy as iOS. Listen follows the active course (root folders carry a course; a folder with no published episode beneath it is hidden, and a course with nothing says so), and after a successful read of what is published, downloads of unpublished episodes are removed (not the one playing). Not run on a device.

**Android: report an AI reply (2026-10-17, #318; Android, no build yet).** Long-press (or use the TalkBack action on) a Hector, Practice or Campaign reply to report it: four reasons, the same wording as the web and iOS, sent as an `ai_response` row in `content_reports` with the message cut to the same 2500 code points and 8192-byte budget. The fixed opening line of a scene is ours, not the model's, so it cannot be reported; openers are tracked by position and a report records the scene the reply was made in. A parity test pins the cap, budget, reason codes and labels to the web. Not run on a device.

**Android: offline queue reliability (2026-10-17, #322; Android, no build yet).** A failed lesson save is classified by cause, as on iOS (#261): offline, timeouts, 5xx and 429 are queued and say the lesson is saved, a rejected 4xx is never queued or called offline, and sync backs each item off (30 s doubling to 6 h), keeps retrying transient failures forever, treats no connection as the shortest wait with no growing backoff (#291), waits for a heart refill without spending an attempt, and dead-letters only permanent rejections, which the Learn tab reports with a Contact support link. Rows queued by another account are dropped unsent, review answers carry a stable attempt id so a lost response is replayed instead of graded twice (#284), the queue wakes itself when the next item is due and when work is queued, a pass starts when the connection comes back, the pass a wake-up starts no longer cancels itself, a 401 while still signed in is queued instead of reported as signed out, results are not written back if the account changed mid-pass, signing out clears the queue, dead letters carry their owner and only lost lessons are shown, and the Learn tab counts what is waiting for this account with a Sync now button (#293). Room moves to version 3. Not run on a device.

**Android: AI-narrated label and podcast resume reliability (2026-10-17, #321; Android, no build yet).** Listen rows show "AI-narrated" for episodes whose `source` is `tts`, the same wording and rule as the web and iOS (#308), including on downloaded rows. Resume positions follow the iOS fixes (#262, #270): a save returns and guards on the `updated_at` the server stored (the device clock never matched), the first save is an upsert so it works when the row exists, saves run one at a time, a stale write or a 401 pauses saving until the learner acts, what this device last stored beats a stale list row, a save after leaving an episode is still guarded, and sign-out stops the player. Not run on a device.

**Android: French and Spanish conversation scenarios (2026-10-17, #320; Android, no build yet).** Practice scenarios and Campaigns now follow the learner's active course, as on iOS and the web: `scripts/export-android-content.ts` also writes the French and Spanish scenario and campaign files (the English files are unchanged), the active course is remembered per account and set from the Learn tab, and a conversation sends its course with chat, speech, transcription, weakness analysis and Hector so the voice and language match. Hector follows the active course too, and his priming turn no longer says "English". Not run on a device.

**Generated French and Spanish practice sentences ship (2026-10-17, #319; content, bundles regenerated, no build yet).** 12 French packs (6 present-tense at A2, 6 passé composé at B1) and 9 Spanish packs (6 present, 3 preterite, A2), 15 questions each, one verb per pack: 180 French and 135 Spanish questions, all produced by the verified tables and gates from #317 and applied with `pack-tool apply --confirm`. French goes from 575 to 611 lessons and Spanish from 583 to 610. Existing lesson and question ids are unchanged; the bundled iOS and Android content is regenerated, and the pinned lesson counts, the question-id baselines and the Spanish distractor measurement were re-pinned on purpose (the new packs add same-verb distractors only, no cross-verb ones).

**French and Spanish generative content pipeline (2026-10-17, #317; tooling only, no content shipped yet).** The sentence-template pipeline now has a French and Spanish path with no LLM step: committed verb and noun tables built only from words already in the course, template compilers (partitive and elision in French, bare mass nouns in Spanish), one-verb pack plans, and `pack-tool generate --course fr|es --pack <id>`. Every verb form must match both a hand-written table and a conjugation library (devDependencies, test-only), plus the existing hand-written course lines and a local Wiktionary check whose summary is committed. Gates cover agreement, countability and article kind, être/avoir passé composé, elision and contractions on the completed sentence for every choice, wrong options that are valid forms, duplicate prompts, a same-verb distractor floor, the meaning allowlist, and keeping the 6 MB Lefff data out of the bundle (CI checks the built output). The generated packs themselves land in a follow-up.

**Android: one-time public-name step (2026-10-17, #316; Android, no build yet).** A new account is asked "What should other learners call you?" once, after the first sign-in and before placement, as on iOS and the web: a live check through `display_name_problem` (debounced, a stale answer is dropped), Save through `confirm_display_name`, and Skip through `skip_display_name_prompt` that always closes the prompt, even offline. The rules and copy are shared with the web and iOS through `name-onboarding.fixtures.json` (the Android copy is checked byte for byte), the Google given name prefills the field, and a generated `Learner-XXXX` handle is only a hint. Settings now words a refused name ("That name isn't allowed. Try another.") instead of a generic failure. Not run on a device.

**Android: end-of-test race closed for every view-model test (2026-10-16, #310; Android, no build yet).** `MainDispatcherRule` no longer resets Main when a test ends, and no longer writes it at every test boundary: Main is installed once with a gated dispatcher that behaves like Unconfined while a test runs and, once the test has ended, drops (and counts, with a warning naming the test) any view-model work that resumes late, so it can no longer crash on an unset Main. A late resume that lands after the next test has started still runs inline, which only touches the previous test's own fakes. A rule test pins it (it fails if the closed state behaves like open). The duel queue test ended in `assertTrue(true)`; it now also asserts the queue join body and exactly one leave call. Tests only.

**Android: account-level AI consent (2026-10-16, #312; Android, no build yet).** The server refuses every AI endpoint until the account allowed AI, and Android only had a per-device "Got it". It now reads and writes `profiles.ai_consent_at` through `get_ai_consent` / `set_ai_consent` (`AiConsentStore` in core), shows the Allow / Not now sheet naming Deepgram and NVIDIA (same copy as iOS and the web, checked by `ai-consent-copy-parity.test.ts`), and has the Settings "AI features" switch. Hector, Practice scenarios and Campaigns sit behind a gate that is never unmounted once shown; a failed read is a retry, never "AI is off"; a 403 `ai-consent-required` from any AI call closes the gate at once. Lessons and review are never walled: a translate answer is graded on the device without consent and offers "Turn on AI grading", a speak question types instead and says why, and placement asks the server grader only with consent. The old device-wide flag is removed and not carried to the account. Release gate for the first Play upload; not run on a device.

**Android: flaky Learn view-model test fixed (2026-10-16, #307; Android, no build yet).** The level, course, refresh, claim and freeze actions in `LearnViewModel` now return their `Job`, and `LearnViewModelTest` joins them instead of polling the fake server. The old test could finish while the coroutine was still resuming after `Dispatchers.resetMain()`, which crashed the next test intermittently. A newer load now cancels the superseded one. No other behaviour change.

**"AI-narrated" label on podcast episodes (2026-10-16, #308; web now, iOS in the next build).** Episodes read by a synthetic voice (`podcast_episodes.source = 'tts'`) say "AI-narrated" in the episode list, search results and downloaded episodes (iOS), and in the web player bar; uploaded recordings carry no label. The rule and the wording are shared (`src/lib/podcast-label.ts`, the iOS Kit's `PodcastLabel`); the iOS mini bar shows the title only, and Android follows with its podcast work.

**A signed-in end-to-end test (2026-10-16, #309; CI only).** `e2e/signed-in.spec.ts` signs in with a password, passes the public-name prompt, finishes the first English lesson with every answer right, and checks in the database that the completion and the display name were saved. The `e2e-signed-in` CI job runs it against a throwaway local Supabase stack built from this repo's migrations (so it also proves every migration applies to an empty database); it creates and deletes its own user and never touches production. Advisory for now. `PLAYWRIGHT_BASE_URL` overrides the dev server address for machines where 8080 is taken.

**Paywall: plan picker, entry-point tagging and a Practice invitation (2026-10-17; iOS, next build).** When the App Store offering has more than one plan, the paywall lists them (yearly first, with "Save N%" against twelve months of the monthly price, from StoreKit's numeric prices) and the selected plan drives the price, trial and renewal lines and the purchase; one plan looks exactly as before. Each paywall knows why it opened (`hector_tab`, `hector_not_entitled`, `practice_hector_card`) and the purchase writes that to the RevenueCat customer as the `paywall_source` attribute. Learners without Pro see "Practise speaking with Hector" at the top of the Practice tab. Pro's limits are unchanged (AI quotas are the same for everyone), so no paywall appears at an AI limit. An annual product still has to be created in App Store Connect and added to the RevenueCat offering. Because the source is analytics linked to the account, the privacy manifest now declares Analytics as a second purpose of Product Interaction; the App Store Connect App Privacy answers must say the same before a build with this ships.

**Hands-free Hector (2026-10-17; iOS, next build, not yet run on a device).** A "Hands-free" switch on Hector: instead of holding the button, the learner talks and the turn ends after a 1.2-second pause; Hector replies and listens again, also with the screen locked (the audio session stays active between turns and each network turn runs as a background task). A Kit state machine (`HandsFreeLoop`) decides from the recorder's level: it measures the room over the first 0.3 s (ignoring the recorder's -160 warm-up reading), needs 0.2 s above it to count speech. It pauses, sending nothing, after 8 s with no speech, after a turn still going at 30 s, and after an empty transcript; it also pauses after 20 turns without a touch, after any failure or a refused microphone, and on a phone call, Siri or lost earbuds. Paused or off, it hands the audio session back; leaving the screen turns it off. A one-time note explains it and asks the learner not to use it while driving, and the microphone permission text now mentions it. Earbud play/pause control is not included yet (the podcast player owns the remote-command handlers).

**Name filter: two slang spellings (2026-10-16, #304; server only, no app change).** `noods` and `pron` are blocked as whole words in display and team names (migration `20261018100000`). Digit swaps such as `n00ds` and `pr0n` already folded onto them; the words themselves were missing. Noodle, Pronto, Pronoun and Apron stay allowed, and a rolled-back production check found no existing name affected.

**Android: hearts gate when a lesson opens (2026-10-16, #303; Android, no build yet).** The lesson session starts when the lesson opens, as on iOS and the web. At 0 hearts the out-of-hearts screen replaces the lesson: a live countdown, "Use 50 XP for a heart" (online, through `buy_heart_with_xp`) and "Review instead". Offline, the cached hearts decide, and losing the last heart offline starts the refill timer. A session token older than the server's 3-hour limit is replaced once at finish instead of queueing the lesson.

**Android: AI error copy and empty-reply retry (2026-10-16, #302; Android, no build yet).** Conversation errors show the same wording as iOS and the web (daily limit with its reset time, per-minute burst, not Pro, Pro check unavailable, AI turned off, signed out, connection) instead of raw codes such as `quota-exceeded`. A chat reply the model left empty is retried once.

**Lesson text without double hyphens (2026-10-16, #301; content).** 157 learner-facing strings (Spanish 130, French 26, English 1) used `--` as a dash. They came from seven source strings, now reworded, and the iOS and Android bundles are regenerated. A consistency test fails on any `--` in course data.

**Build 51 (2026-10-12, #299).** iOS build number 51 (app and widget) and a "What to Test" line about finishing a lesson offline. Uploaded to TestFlight and VALID; not attached to the App Store version or submitted for review.

**Account ids out of the logs, RevenueCat erasure retried (2026-10-12, #295, #297, #298; server and iOS manifest).** Deleting an account erases its RevenueCat subscriber record; a failed erase is queued in `revenuecat_erasure_pending` and retried by the scheduled pass, then handed to the owner by email after 30 days. The account-deletion, Apple revocation and Apple link paths no longer log account ids, and the iOS privacy manifest declares server diagnostics as Performance Data and Other Diagnostic Data, not linked to the user.

**iOS offline polish (2026-10-12, #291, #293, #294; ships in build 51).** A save that fails for lack of connection retries after 30 s instead of backing off; the Learn tab reloads the level after onboarding or placement; the widget's "Studied today" ends at the UTC day change; the practice gate says "You're offline"; the queued-lesson screen says "Up to +N XP once it syncs"; a Learn-tab line counts work waiting to sync and offers **Sync now**. One vocabulary photo description reworded ("white dust").

**Look-alike letters in names (2026-10-12, #292; server only).** `moderation_fold` maps nine more look-alike letters, so a staff name spelled with a Cyrillic capital is refused; 49 real Cyrillic names are pinned as allowed.

**Operations: off switches, deadlines, scheduled maintenance, uptime (2026-10-12, #285, #286, #290, #296; server and CI).** `app_switches` turns AI features or the paid tutor off without a deploy. Model calls have deadlines and chat, STT and TTS return a retryable 504 on timeout. A 15-minute `pg_cron` pass prunes old grade receipts, retries failed Apple revocations, and follows up undelivered or unresolved moderation reports. A GitHub Actions uptime check makes six public requests every 15 minutes. `main` requires seven passing checks; the types workflow pushes with an exempt deploy key. Runbook: `docs/operations.md`.

**Saves in one transaction (2026-10-12, #283, #284, #287, #289; server and iOS).** Lesson completions and review grades are written by `apply_lesson_completion` and `apply_review_grade`, all or nothing; a stale snapshot is recomputed, and a review grade carries an attempt id so a lost response is replayed rather than graded twice. The data export reads every page and fails loudly on an inconsistent read. Achievements are never rewritten from a failed read, and league promotions are counted from saved events. AI consent can no longer be bypassed by an environment switch, and the tutor separates "not subscribed" from "could not check". Learner ids and model output are kept out of the weakness-detection logs.

**Web fonts served from the site (2026-10-12, #288; web).** The seven typefaces are bundled from `@fontsource` instead of Google Fonts, so no visitor request goes to a font CDN; `e2e/fonts.spec.ts` checks each theme.

**External TestFlight test info (2026-10-10, #280; tooling only).** `asc-release-ops testflight <build>` reads external TestFlight readiness (the build's encryption answer and beta states, each beta group and its public link, which Beta App Review fields are set, the test information and the build's What to Test) and, with apply, writes only the test information and What to Test from one reviewed source (`src/lib/app-store/testflight-copy.ts`), then reads them back and fails the run on any mismatch. The note tells testers that Pro, and so Hector, cannot be bought in TestFlight yet. The command never adds a build to a group, submits it for Beta App Review or notifies testers; guards pin all three.

**Pre-submission fixes (2026-10-10, #275; server and text only, no app change).** Public names (display and team): the filter now also refuses self-harm phrases ("kill yourself", KYS), drug words (English and Spanish spellings), sexual terms and staff or app impersonation (Admin, Support, Moderator, a bare "Apple", or "Alphonso"/"Hector" joined to a role word, while bare Alphonso, Hector and Hector Garcia stay allowed as real given names; "Hector Garcia" stays allowed); the rules live in `name_policy_blocked`, called from `display_name_problem`, and the shared AI-output matcher is untouched. Same `blocked-content` code, same copy. The sign-in email no longer carries a magic link (it opened Safari and could spend the code). Review notes put Duels inside Friends. `admin_users.added_by` is ON DELETE SET NULL. The temporary speech-to-text debug logging is gone; the route still accepts and ignores `debugTiming`.

**Age rating tool reads the declaration (2026-10-10, #276 and #277; tooling only).** App Store Connect no longer allows a direct read of an age rating declaration (403: only update is allowed), so `update-age-rating.ts check` now reads it through the app info (`GET /appInfos/{id}/ageRatingDeclaration`, parsed and validated by `parseAgeRatingDeclaration`); the release-ops submission check had the same direct read and got the same fix. The computed rating no longer treats `ageRatingOverrideV2` of `NONE` as a rating: `NONE` means no override was set, so the rating falls back to the one Apple computes. The tool still never changes the override itself; the account owner sets it in App Store Connect. The product decision is 13+.

**Screenshot test scrolls to the first lesson (2026-10-10, #274; UI test target only).** Once the goal, mission and challenge cards rendered above the first lesson (#270), the lesson row was below the fold and, because the list is lazy, never existed, so the lesson screenshot was silently skipped. The test now swipes up (at most 8 times) until the row exists. No app source, package, resource or project setting changed.

**Private teams stay private (2026-10-10, #273).** A private team is join-by-code only, but its row (name, owner) and its member list could still be read by any signed-in user straight from the tables (`teams_select_all` and `team_members_select_all` were `USING (true)`). The policies are now `teams_select_visible` (a team is visible when it is public or the caller is a member) and `team_members_select_own_team` (a membership row is visible only for the caller's own team), both built on a new `SECURITY DEFINER` helper, `_my_team_id()`, so neither policy has to read `team_members` through its own policy. The helper is callable by signed-in users only, and its call is wrapped in `(SELECT ...)` so it is evaluated once per statement. Every other read (leaderboard, my team, members, missions) goes through `SECURITY DEFINER` functions and is unchanged. The `get_my_team` last-week winner stays global on purpose: it only decides who is paid and never shows the name. Migration `20261013100300`; `src/lib/private-teams-rls-migration.test.ts` pins the policies and the migration order.

**Save word retries a stalled lookup; private teams leave the global board (2026-10-09, #272).** `POST /api/define-word` made one 20 s NVIDIA call, and a rare stalled request failed the whole save. It now makes up to two attempts of 9 s each and retries only after a timeout, a network error or a 5xx (a 4xx or an unusable answer would fail the same way again); the quota is spent once, before the first attempt, the caller's own abort signal stops the retry, and the worst case (18 s) stays inside the iOS client's wait. `get_team_leaderboard` now lists public teams plus the caller's own team, so a private team is no longer advertised to everyone (migration `20261013100200`).

**Vocab photos, second pass (2026-10-09, #268).** 315 more reviewed, owner-approved photos (English 28, French 203, Spanish 84) take the live set from 415 to **730** (English 240, French 230, Spanish 260); 102 planned terms got no photo. It ships in build 50 (the iOS app bundles `vocab-images.json`, so photos cannot be added server-side after a build). The prune dry run had been crashing on a missing import in a script that `tsc` does not check; fixed, with a new guard (`src/lib/scripts-undefined-names.test.ts`) that compiles every `scripts/*.ts` and fails on an unresolved name. Bucket and database were verified to match: 730 objects, 730 referenced, none external.

**Learn-tab cards load, largest text, name prompt, finish copy, blocking, podcast resume (2026-10-09, #270; iOS).** The team mission card, the weekly challenges and the placement banner never loaded: each started its fetch from inside a `List` section that stays empty until the fetch finishes, and an empty section produces no row, so the fetch never began (weekly challenges were probably dead on iOS for weeks). The screens now start the fetch themselves, with a refreshed sign-in token. At the largest accessibility text sizes the placement questions and result, lesson questions and the vocabulary step scroll as one column, and the name prompt's Save and Skip sit on a bar above the keyboard. A generated `Learner-1234` handle is a grey hint in an empty field instead of text to append to, with no error shown on arrival. The lesson finish headline follows the score ("Nice work!" from 80 percent, "Good progress!" from 50, "Good try. Keep going!" below). The placement star and achievement icons are hidden from VoiceOver, achievements read as one item with Unlocked or Locked, and the League pickers and Teams and Season links are labelled. A block made anywhere removes the person from an open League list at once (`BlockedUserSignal`). The podcast player remembers the last position it stored and uses it for playback, the Resume label and the next save (`PodcastSavedPositions`, compared by version-stamp identity, never by a client clock); a newer server snapshot still wins. Kit suite 1,024 tests.

**AI replies in about a second (2026-10-09, #269).** The default chat model (`nvidia/nemotron-3.5-lightning-30b-a3b`) reasons before it answers unless told not to. Production logs showed Practice replies of 17-88 s, every Save word call hitting its 20 s limit and generated practice timing out twice at 8 s; on capped calls the reasoning used the whole token budget, so the answer came back cut off. Both NVIDIA chokepoints (the web server's and the edge functions' twin) now send `chat_template_kwargs: { thinking: false, enable_thinking: false }` as a default under the caller's own fields, so no route can forget it. Measured: Save word 17.4 s to 1.2 s, Practice reply 18.1 s to 0.8 s. Prompt-level switches (`/no_think`, `reasoning_effort`) do not work on this model. Verified in production afterwards: chat 801 ms, define-word 1.5 s.

**Name prompt shows reliably after first sign-in (2026-10-09, #267).** A brand-new account landed on a blank white screen with no way out: the onboarding cover read the name prompt's state from separate view state set in the same update as the presentation, so it captured the old empty value and drew nothing (UI tests skip onboarding, so it was never exercised; introduced by #255). The presented item now carries the prompt's data (`OnboardingPresentation`), a step with nothing to show is skipped, every branch of the cover is a real screen, and onboarding state resets on an account change. Found by the cloud-simulator QA run before any build was cut.

**Build 50 and the App Store screenshot test (2026-10-09, #266).** `CURRENT_PROJECT_VERSION` 50 for the app and widget (`MARKETING_VERSION` stays 1.0). `VocabImageView` exposes `vocab-image-loaded` / `vocab-image-loading` identifiers so UI tests wait for real images. The screenshot test adds a French Practice shot and the Listen episode, drops the Hector shot (a Simulator has no microphone input), and never captures League, leaderboard or Friends, so no other learner's name appears. Also fixes a race in Learn's `loadLevel`: a slow fetch for one course that landed after switching to another could apply, and save, that level to the wrong course.

**Release tooling (2026-10-09, #265).** TypeScript, workflows and two migrations, no Swift. Every App Store Connect write finds the version in any editable state; one reviewed source for listing copy (with length, disclosure, link and forbidden-copy checks) and review notes (under 4,000 characters in the worst case, describing the AI-narrated podcast audio and the pre-paired demo study buddy); `asc-release-ops` (list and expire builds, attach an exact build, content rights, release type, a read-only submission check); screenshot replacement that never appends; an age-rating `check` and `apply`; the demo seed resumes the published episode by slug. Migration `20261013100000` validates the licensed-only publishing constraint (production had no violating rows) and `20261013100100` adds `buddy_pool_exclusions`, so a seeded demo account can never enter the real matching pool. Free-text workflow inputs now reach the shell only through environment variables.

**Binary polish (2026-10-09, #264).** Privacy manifest reasons now match the code and a guard ties both manifests to the Swift in both directions; home-screen name "Alphonso"; an exact microphone string; es-MX device speech; league tiers read Sprout, Sapling, Grove, Treetop and Summit (display only); no literal double dash in app copy; a VoiceOver label on every icon-only control and 44 pt minimum buttons; live dark mode; a Learn-tab notice when a finished lesson could not be saved; Acknowledgements in Settings; a new full-bleed 1024 app icon; portrait pinned in code. `ios-ui-compat.yml` (iPad compatibility and largest text, dispatch-only) is new, and `ios-release.yml` now fails an upload whose build number is not above App Store Connect's latest, whose app and widget versions differ, or whose .ipa contains a debug-only launch argument or the wrong name, microphone string, manifest reasons, icon or licence files.

**Report any AI reply on iOS, speaking fallback names the cause, gender-neutral greetings (2026-10-09, #263).** Every model reply on the Hector, Practice and Campaign screens has "Report this response" (the scripted scene opener is excluded; a campaign report records the reply's own scene). `SpeakQuestionCard` reads the account consent store, names the cause when it falls back to typing, and any transcription failure (quota, repeated server errors, no token) now opens the typing fallback, so a lesson with a speak question can always be finished. The web report has one byte budget that mirrors the database check. French and Spanish openers and prompts no longer assume the learner's gender.

**Podcast player that resumes, explains failures and follows the course; licensed-only publishing (2026-10-08, #262).** Detailed in the entry below. Migrations `20261012500000` (`podcast_playback.user_id` defaults to the caller), `500100` (`voice_provider` and `voice_model`) and `500200` (a `NOT VALID` CHECK that only `deepgram` or `human` audio can be published). On 2026-10-09 the 16 AI-narrated Deepgram Aura-2 episodes were published (10 English, 3 French, 3 Spanish), the 69 older unlicensed episodes were unpublished and their audio deleted, and the CHECK was validated.

**Offline queue that never jams, review never blank, lesson saves classified, out-of-hearts sheet (2026-10-08, #261; iOS).** See ARCHITECTURE.md, "Offline queue and lesson saves (iOS)": transient failures back off up to 6 hours and retry forever, only permanent rejections dead-letter, a lesson saved offline says so, review resolves the whole due queue before showing anything, and the local store is versioned (`SyncSchemaV1` frozen from build 49, `SyncSchemaV2`).

**Hearts gate enforced on the server, clearer lesson save errors, faster practice generation (2026-10-08, #260).** `start-lesson-session` and the web `startLessonSession` refuse a lesson at 0 hearts (`409 out-of-hearts` with `refillAt`; review and practice stay free; a failed hearts read fails open; `ENFORCE_HEARTS_GATE` is the switch). The web lesson page and Learn's hearts dialog offer "Use 50 XP for a heart" and "Practice or review instead". `complete-lesson` answers a stale lesson with `409 lesson-version-mismatch`. `/api/chat` returns `502 empty-reply` instead of a blank 200. Generated practice makes two 8 s attempts, removes duplicate choices and falls back to a set built from the lesson's own questions.

**Voice conversations: course-aware tutor and practice, native voices, reliable mic and speaker (2026-10-08, #258; iOS and server).** One shared voice engine replaces four hand-copied recorders (a tab switch can no longer leave the microphone dead); a single `.playAndRecord` audio session with the podcast paused before recording; the active course drives Hector, Practice, Campaigns and speaking questions, with native Aura-2 voices (en thalia, fr agathe, es selena) and `mip_opt_out=true` on every Deepgram URL; `TutorError` classifies quota, not-entitled, consent, network and server failures; every AI quota 429 is `{ error: "quota-exceeded", resetsAt, message }`; the device-id header is gone. Builds without `course` keep English everywhere.

**Account-level AI consent (2026-10-08, #254, #256, #257).** `profiles.ai_consent_at`, written only through `set_ai_consent`, is enforced on `/api/chat`, `stt`, `tts`, `hector-respond`, `grade-translation`, `define-word` and `analyze-weaknesses` (auth, then consent, then quota; 403 `ai-consent-required`; 503 `consent-check-failed` when the read fails). Lessons and review grade without AI when consent is withheld; placement is graded on the device. Model text shown to learners is checked by `ai_output_blocked` and replaced by a fallback; every NVIDIA call goes through one chokepoint that appends a safety preamble; `/api/chat` requires a known persona. The web has the consent sheet, a Settings "AI features" switch and "Report this response"; iOS has the same through `AIConsentStore`, with per-item choices (a translate answer is graded on the device and offers "Turn on AI grading"). `ai_output_blocked` was revoked from signed-in users after review (it could be used to load the database). `ENFORCE_AI_CONSENT` is the switch.

**Sign-in, onboarding and sign-out (2026-10-08, #253, #255; iOS and web).** Apple's own button, Google's unmodified "G", then email, with a code step that can resend, change the email, and tells an invalid code from an expired one. A one-time "What should other learners call you?" step (migration `20261010160000`: `get_my_name_status`, `skip_display_name_prompt`; Skip keeps a `Learner-XXXX` handle); the Apple user id and given name are kept and the credential state is checked at launch, in the foreground and on Apple's revocation notification. Sign-out and account deletion clear the offline queue, caches, scheduled reminders, push token (`claim_device_token`, `20261012400000`) and RevenueCat identity. The auth config guard also asserts the iOS callback is in the redirect allowlist, with no catch-all, and that Google is enabled. Apple revocation reports `not_configured` instead of staying silent.

**Subscription paywall, live entitlements, RevenueCat pin (2026-10-08, #252; iOS).** The paywall states the price at least as prominently as the trial, shows the StoreKit product title, never hardcodes a price, and has no dead end (loading skeleton, "Try again", silent cancel, "Waiting for approval", an honest "nothing to restore"). Pro tracks RevenueCat live through `EntitlementController`, so an Ask to Buy approval, a renewal or an expiry flips Pro without a relaunch, and a stale identity cannot win after a sign-out. RevenueCat is pinned to exactly 5.92.0 and CI fails unless Xcode resolved that version.

**Multilingual conversation content (2026-10-08, #251).** Scenarios and campaigns are course-keyed: 12 scenarios and the three-scene `city-day` campaign in English, French (set in France) and Latin American Spanish (`tú`/`usted`/`ustedes`), with target-language titles. `/api/chat` accepts 45 prompts; English prompts are byte-identical, so builds 49 and earlier keep working.

**Social moderation, database and app halves (2026-10-08, #248, #250).** Twelve migrations (`20261008130000` to `131100`): moderation filter v2 for display and team names, the public-name columns, team integrity (ownership handover, no zero-XP winner), weekly quest integrity, matching rate limits and a 13+ record, `profiles` readable by its owner only, matching paused for matched pairs, and a reset of names that fail the new filter. The app side shows every refusal in words from one shared copy table (iOS no longer swallows failures with `try?`), saves names honestly through `confirm_display_name`, says when a team changed hands, marks blocked members for the owner, has one in-app contact address, emails the owner when a report arrives (`POST /api/internal/report-notify`, secret-gated, 503 until configured) and gives admins report actions (reset a name, rename or disband a team, dismiss).

**Reviewed, self-hosted vocab images (2026-10-08, #249).** Some vocab-card images were inappropriate and 1,188 URLs pointed at expiring `pixabay.com/get` links. Every image is now self-hosted in the public `vocab-images` bucket (resized to 700 px, metadata stripped), only picturable terms get one (a closed-default classifier), each was visually reviewed, and the owner signed off all **415** (English 212, French 27, Spanish 176; down from 2,315 legacy entries, abstract words now show text-only cards). Renderers collapse the slot on failure instead of showing a blank box. Guards: `vocab-images.guard.test.ts` and the `vocab-image-links.yml` workflow (never gates a deploy). A second pass (#268) followed on 2026-10-09.

**Podcast player and library (2026-10-08).** iOS: the first listen now saves its position (`podcast_playback.user_id` defaults to the caller and the client upserts; later saves guard on the `updated_at` the server stored). A missing, broken or offline episode shows a plain explanation with Retry and never a Pause icon (Kit `PodcastPlayerMachine`, `PodcastPlaybackFailure`); finishing an episode marks it complete, rewinds and shows Play; an interruption resumes only what it paused; a voice turn pauses without resuming. Downloads must be HTTP 200, `audio/*` and the declared length, land atomically and leave no partial files, and fail with an alert titled by the real cause. Sign-out stops playback and clears the lock screen; account deletion removes downloads. Listen follows the active course, hides folders with nothing published and shows an empty state per course. Authoring tool: Deepgram calls opt out of model improvement through one tested URL helper, the voice must speak the episode's course, every episode records `voice_provider` and `voice_model`, `publish` refuses audio that is not Deepgram or human (the admin app's publish switch applies the same rule, and a database CHECK on `podcast_episodes` enforces it for every path), a dry run no longer pays for synthesis, and `unpublish` (dry run by default; by path, list or `--unlicensed`; optional `--remove-audio`, which never deletes audio an episode that stays published still uses) reports the per-course count it leaves and warns when a course keeps fewer than three. Listen also pages the published index past the server's row cap, never prunes downloads after an empty folder read, and the player times out a load that never starts. Migrations `20261012500000`, `20261012500100` and `20261012500200`. In no build/release until the owner cuts one.

**Legal pages rewritten for App Store review (2026-10-07).** Terms of Use (renamed from Terms of Service to match every in-app link): operator Shayan Salimi, 13+, sign-in per platform (iOS: Apple, Google, emailed code; web: Google, email and password), display-name rules, zero tolerance with Report/Block and 24-hour action, AI disclaimer and consent toggle, Alphonso Pro (auto-renewal, trial, Apple Account billing, cancel 24 hours before renewal, refunds via Apple), supplement to Apple's Standard EULA with Apple's minimum terms, Ontario law, liability cap. Privacy Policy: adds Vercel, Resend, APNs, FCM, Apple and Google billing; Deepgram opt-out of model improvement; account-level, withdrawable AI consent; display-name onboarding (Apple given name kept for the suggestion, Skip gives a generated name); leaderboard country disclosed; study buddy matching spelled out; corrects Hector retention (practice items and mistake records ARE stored). Cookie Policy no longer claims an analytics cookie that was never set. Support page is platform-accurate. All contact is support@. `src/lib/legal-required-phrases.ts` is the single phrase list for three guards: `src/routes/legal-content.test.tsx` (server-rendered markup), `e2e/legal-ssr.spec.ts` (plain GET, no JS, plus a hydration probe) and `scripts/check-legal-live.ts` (production). Raw NUL bytes that TanStack's dehydration script put in every HTML page (they made the HTML binary to curl/grep) are escaped in `src/server.ts`. `docs/mascot-provenance.md` records the art's origins.

**Opt-in matching on iOS and Android (2026-10-07, study together Phase 3b, native). Study together is now complete on web, iOS and Android.** Kit / `:core`: matching wording (word-for-word the web, pinned by the shared fixtures), `MyBuddy.isMatch` (a server without matching sends none: a friend pair), `BuddyPool`, `joinBuddyPool` / `leaveBuddyPool` / `getBuddyPool` (throw on failure). Apps: while unpaired the buddy section shows the opt-in explanation, an "I'm 13 or older" confirmation (the find buttons stay disabled until it is ticked; the server refuses without it) and one "Find me a study buddy (<course>)" per course studied, or "Looking for a study buddy ..." with Stop looking (always available, even while switched off); a matched buddy shows "Matched learner" with block (confirm, then the pair ends) and report. iOS Kit 24 tests locally; Android tests in CI only; app targets compile in CI only; nothing run on a device. In no build/release until the owner cuts one.

**Opt-in matching with another learner, server and web (2026-10-07, study together Phase 3b).** Owner decision: minimum age 13 (App Store 13+), ship study together complete. A learner without a buddy can choose to be matched with another learner of the same course at a similar level (CEFR within one step). Guardrails, because App Store guideline 1.2 (Feb 2026) names "random or anonymous chat": opt-in with an explanation and a declared-age confirmation ("I'm 13 or older"; the server refuses with `age_required` and records `age_confirmed_at`, since the app collects no birthdate); never re-matched with a past buddy; never across a block; preset messages only; only display name and weekly progress visible; "Matched learner" label with block and report on the card; and a server-side switch (`UPDATE public.buddy_settings SET matching_enabled = false;`) that turns matching off for everyone without a release. `join_buddy_pool` matches under one pool lock and pairs through `_create_buddy_pair` (which skips the friendship check only for matches, still re-checks blocks under the per-person locks, and clears both pool rows); `leave_buddy_pool`, `get_buddy_pool`; `get_my_buddy` gains `is_match`. Proven before merge in a rolled-back transaction (23 checks: not studying, waiting, block and past buddy skipped, level distance, oldest first, pool cleared on pairing, matched pairs message, switch off, block ends a matched pair and they are never re-matched, RLS own row only, no client writes). Web card tests ran in CI only (the machine could not start jsdom workers at the time). Native matching UI follows in the next PR.

**Preset messages on iOS and Android (2026-10-07, study together Phase 6).** iOS Kit and Android `:core`: the 8 presets, the hourly limit and the message lines (word-for-word the web, pinned by the shared fixtures), `BuddyMessage`, `sendBuddyMessage` / `getBuddyMessages` (throw on failure, never an empty history). Apps: the buddy section gets a "Send <buddy> a message" menu with the 8 presets and the last 10 messages; messages load with the buddy (a messages failure is a load failure) and refresh every minute while the section is on screen. iOS Kit 20 tests locally; Android tests in CI only. In no build/release until the owner cuts one. **This completes study together on all three platforms, except Phase 3b (stranger matching), which waits on the owner's age-rating decision.**

**Preset messages between study buddies, server and web (2026-10-07, study together Phase 5).** Buddies can send each other one of 8 fixed encouragements ("Nice work!", "Good night!", ...); there is no free text anywhere, so the App Store privacy answers and age rating do not change. `buddy_messages` stores only a preset id (CHECK constraint plus a check in the function); `send_buddy_message` needs an active pair, takes the same per-person lock as pairing (an unfriend or block that wins the race stops the message; two parallel sends cannot both pass the limit) and allows 20 per sender per hour; `get_buddy_messages` returns the active pair's newest 50. Web: the buddy card gets the 8 preset buttons and the last 10 messages, polled every minute while the Friends page is open; a failed read shows "Couldn't load your study buddy", never an empty history. The export now reads every pair-scoped table (`RLS_SCOPED_EXPORT_TABLES`: `buddy_weeks`, `buddy_messages`). The new statuses are also in the iOS and Android wording tables (the shared fixtures require it); the native message UI is Phase 6. Proven before merge in rolled-back transactions on the live database (send, free text / null / wrong case refused, not paired, both sides read, outsider reads nothing, exactly 20 per hour then `rate_limited` and again after an hour, unfriend stops sending, history kept for the ex-buddies only).

**Study buddies on Android (2026-10-07, study together Phase 4, part 2).** `:core`: `BuddyRules`, `BuddyCopy`, `MyBuddy`, `BuddyRequest` and the `getMyBuddy` / `getBuddyRequests` / `requestBuddy` / `respondBuddyRequest` / `cancelBuddyRequest` / `endBuddy` client (throws on a server error or a row that does not decode), tested against the shared `buddy.fixtures.json`. App: `BuddyViewModel` (newest load wins, cancellation rethrown, a failure is `loadFailed` and never the "ask a friend" state, busy until the reload after an action lands) and `BuddySection` on the Friends screen with the same wording and states as web and iOS. Tests run in CI only (the machine had too little free memory for Gradle); in no release until the owner cuts one.

**Study buddies on iOS (2026-10-07, study together Phase 4, part 1).** Kit: `BuddyRules` (week rules), `BuddyCopy` (every word of the card and every server status, word-for-word the web), `MyBuddy` / `BuddyRequest` row decoding, and `ProgressSyncClient` `getMyBuddy`, `getBuddyRequests`, `requestBuddy`, `respondBuddyRequest`, `cancelBuddyRequest`, `endBuddy` (throw on a server error or malformed row, so a failure never reads as "no buddy"); 15 Kit tests against the shared `buddy.fixtures.json` (now also carrying the card wording, which the web card reads from `src/lib/buddy.ts` instead of inline strings), mutation-checked. App: `BuddySection` on the Friends screen (buddy's week, streak and grace, end with confirmation; incoming and outgoing requests; an "Ask a friend" menu of friends with no pending request; "Couldn't load your study buddy" + Try again on failure; newest load wins, cancelled loads are not failures). Compiled by `ios-app-build`, not run on a device; in no build until the owner cuts one. The fixtures are copied byte-for-byte into the iOS Kit and Android core tests, pinned by `src/lib/buddy-native-fixtures.test.ts`.

**Study buddies between friends, server and web (2026-10-06, study together Phase 3a).** Two accepted friends can agree to be study buddies (both consent: `request_buddy`, `respond_buddy_request`, `cancel_buddy_request`, `end_buddy`; asking someone who already asked you pairs you). Each week both aim for 3 distinct lessons (counted from the pairing, any course); `get_my_buddy` resolves past weeks lazily (no cron): both hit -> streak + 1 and the grace week is restored, otherwise one grace week holds the streak, otherwise it resets; the week the pair was formed can only help. One active buddy per user is the primary key of `buddy_members` (the spec's "partial unique index per user" could not have enforced it). Unfriending or blocking ends the pair through triggers on `friendships` and `blocked_users`. A block is recorded as `unfriended`, never `blocked`: `buddy_pairs` is readable and exported to both buddies, while a block is visible only to the blocker (found by the final review). Every pairing, request and ending path takes per-person advisory locks in a fixed order, so a block that races an acceptance always wins, two friends asking each other at once are paired, and finished weeks are judged before any ending (CodeRabbit). Web: a Study buddy card and an "Ask to be study buddy" button on the Friends page, "Couldn't load your study buddy" + Try again on failure; privacy line; GDPR export includes `buddy_pairs`, `buddy_requests`, `buddy_weeks`. No free text (preset messages are Phase 5). **Not built: 3b, opt-in matching with strangers, waiting on the owner's age-rating decision.** Proven before merge in three rolled-back transactions on the live database (nine scenarios, method in `docs/sql-probes.md`; one 29 KB script was too large for the MCP and was split). Migration `20261006180000_buddy_pairing.sql`; plan `docs/archive/2026-10/2026-10-06-buddy-pairing-web.md`.

**A failed team lookup no longer looks like "no team" (2026-10-06, follow-up to the teams fix).** On web, iOS and Android the Teams screens swallowed an error from `get_my_team` and showed the create/join forms, which is how the broken function went unnoticed. Web: `getMyTeam` throws on an RPC error; `/teams` shows "Loading…" while the lookup is pending (the forms used to render immediately) and the query does not retry, so there is no ~7 s window of create/join forms during an outage; both team pages show "Couldn't load your team." with a Try again button on failure (4 new tests, red before the change; found by the independent reviewer: the loading-state hole). iOS: `loadFailed` state in `TeamsView` (a cancelled load is not a failure; a failed refresh keeps the team on screen; leaving clears the team and kicking drops the member before the reload, a failed refresh keeps the members with the kept team, and only the newest reload commits, so an older one finishing late cannot put back a team just left). Android: `TeamsUiState.teamLoadFailed` and a retry card in `TeamsScreen` with the same rules as iOS plus cancellation propagated from the lookup (5 new `TeamsViewModelTest` cases: failure then recovery on retry, a failed refresh keeps the loaded team and its members, leaving clears the team even if the reload fails, a removed member disappears even if the reload fails, and "no team" is not a failure; the newest-load-wins guard is not unit-tested). The native code is merged but in no build or release; Android tests ran only in CI, the iOS app-target change is verified only by `ios-app-build`.

**Teams were broken in production, now fixed; XP payouts now pay the course learners study (2026-10-06, BACKLOG 0.0-af).** `_join_team_impl` (behind join_team, join_public_team, auto_join_team and create_team) and `get_my_team` declared a `team_id` output column and then used an unqualified `WHERE team_id = ...`; plpgsql rejects that at RUN time (42702), so nobody could create or join a team and a member could not load their own team, on web, iOS and Android. It had been that way since the functions were written (production had 0 team members, which is why nothing was noticed). Found by running the deployed functions as seeded users in rolled-back transactions. Migration `20261006170000_fix_team_joins_and_course_aware_payouts.sql` qualifies the references; new guard `src/lib/plpgsql-output-column-clash.test.ts` reads every migration and fails on the common forms of this mistake (an output column used unqualified in a condition, `SELECT col INTO`, `ORDER BY`, `RETURNING`, `USING`; plpgsql functions only). The same migration fixes the same mistake in `claim_weekly_quest` (`SELECT xp INTO cur_xp ...` while returning an `xp` column), which stopped every weekly quest claim on every platform. The same migration fixes 0.0-af: the weekly challenge reward (+100) and the weekly team bonus (+100) paid on `profiles.active_language`, which nothing writes, so French and Spanish learners were recorded as paid and received nothing; they now pay the language of the learner's most recently completed lesson (and both functions pin `SET timezone = 'UTC'`). Proven live in rolled-back transactions (method and scenarios in `docs/sql-probes.md`): create, join by code and auto-join work, a quest claim pays once and then answers already-claimed, a French-only learner gets +300 for three challenges, a Spanish team member gets the +100 team bonus, a member with no lessons gets none. Nothing needed repairing retroactively.

**Team mission on Android (2026-10-06, study together Phase 2c, merged as #234).** `:core`: `TeamMission`, `getTeamMission`, `TeamMissionModel` with 11 + 5 tests (the first group decodes all 11 shared fixture cases; mutation-checked, 12 of 12 killed); app: `TeamMissionViewModel`, `TeamMissionCard`, mounted on the Learn screen and the team screen. The Android copy of the fixtures is now pinned byte-for-byte too. Merged but in no release; not run on a device (see DEVICE-CHECKLIST.md).

**Team mission on iOS (2026-10-06, study together Phase 2b).** `TeamMission` + `ProgressSyncClient.getTeamMission` in the Kit (13 tests incl. the shared fixture contract and client behaviour, mutation-checked), `TeamMissionSection` on the team screen and the Learn tab. Merged to main but in no build; the SwiftUI layer is compiled by CI only. Android follows.

**Team player badge (2026-10-06, study together Phase 2).** Members who are paid for a finished team mission also unlock `team_player`, granted inside the same atomic payout by `_resolve_team_mission` (migration `20261006160000_team_player_badge.sql`). The new `team` achievement category has no client stat, so lesson completion can never unlock it (test-pinned). The catalog entry is mirrored in `src/data/achievements.ts` and the three bundled JSON copies (iOS app, iOS Kit, Android assets), regenerated with the export scripts; iOS/Android catalog tests updated. Verified live in a rolled-back transaction: badge and XP to exactly the contributors, none to a member who contributed nothing, no duplicate on a second read.

**Team missions, web + server (2026-10-06, BACKLOG 0.0-ac item 2 / Study together Part 1).** Every team of 2+ members gets a weekly shared goal (members x 4 lessons, snapshotted on the first read of the week); reaching it pays each contributing member +50 XP once, lazily, no cron. New tables `team_missions` (server-only) and `team_mission_rewards` (owner-readable, in the GDPR export), `get_team_mission()`, a card on the team screen and the Learn page, one privacy-policy line. SQL logic verified in a rolled-back transaction on the live database (target snapshot, late joiner, single payout). iOS, Android and the Team player badge follow in Phase 2. Spec `docs/archive/2026-10/2026-10-06-study-together-design.md`, plan `docs/archive/2026-10/2026-10-06-team-mission-web.md`.

**GDPR export was silently missing four tables; read privileges trimmed (2026-10-06, BACKLOG 0.0-ae).** `challenge_completions`, `duel_queue`, `season_cohort_members` and `season_placements` had no SELECT policy, so `exportMyData` (which reads as the user) returned nothing for them. `20261006140000_read_privileges_and_export_policies.sql` adds own-row SELECT policies, limits `anon` SELECT to the nine public content tables, and removes `authenticated` SELECT on four server-only tables. A test now fails if any export table lacks a SELECT policy.

**Web lesson completion showed 0 XP when it earned XP (found and fixed 2026-10-06, BACKLOG 0.0-ae review).** `completeLessonRemote` inserted the friends-feed event through the user's RLS client; `friend_activity_events` has no INSERT policy, so the call threw after progress was saved and the lesson screen showed 0 XP. Now written with the service role, as the Edge Function does. New guard `src/lib/rls-client-writes.test.ts` checks every `supabase.from(...)` write in server code against the policies in the migrations.

**Unbacked `authenticated` DML privileges removed (2026-10-06, BACKLOG 0.0-ae follow-up 1).** `20261006130000_trim_authenticated_unbacked_dml.sql` revokes INSERT/UPDATE/DELETE on 34 tables where no RLS policy backed the privilege (RLS already denied them; SELECT untouched). `deleteMyAccount` stops pre-deleting from `activity_days`, `user_progress`, `ai_usage`, `ai_rate_limits` (grant without a DELETE policy = silent no-op; CASCADE removes them). A test pins the per-table list and fails if a policy depends on a revoked privilege.

**Database privileges tightened (2026-10-06, BACKLOG 0.0-ae).** Supabase had granted `anon` and `authenticated` every privilege on every `public` table, leaving RLS as the only barrier. Migration `20261006120000_tighten_default_table_privileges.sql` removes all write privileges plus TRUNCATE/TRIGGER/REFERENCES from `anon`, TRUNCATE/TRIGGER/REFERENCES from `authenticated`, and makes new tables start with no client privileges. `authenticated`'s own DML is deliberately untouched (follow-up in `docs/database-privileges.md`). New CI guard `src/lib/migration-grants.ts`: a migration that creates a table must GRANT what clients need or carry `-- client-grants: none public.<table>`.

**Demo seed writes the CEFR level to the column the apps read (2026-10-05, BACKLOG 0.0-ab).** `scripts/seed-demo-account.ts` set `user_progress.cefr_level`, frozen since the multi-course migration, and never `language_progress.cefr_level`, which iOS, Android and the web all read, so the seeded account's Learn tab opened on A1. It now writes the language-progress column only; a source-reading test guards both directions (`src/lib/seed-demo-account.test.ts`). Existing seeded accounts keep A1 until the seed is re-run.

**Save-any-word: sentence splitting no longer breaks at abbreviations (2026-10-05; web live on merge, iOS in no build).** Tapping "Smith" in "Mr. Smith went home." used to save the fragment "Smith went home.", which gave the model truncated context and stored a fragment on the card. A full stop now ends a sentence only when whitespace follows it and it does not close a title or abbreviation (Mr, Dr, etc, e.g., i.e.), sit inside a number (3.14) or follow a capital initial ("J. Smith"); "I" and "A" still end sentences. Same rule in `src/lib/word-segmenter.ts` and Kit `WordSegmenter.swift`; every rule fails a test when removed. Known limit: the abbreviation list is short and English-only.

**Learning goal planner, iOS (2026-10-06; in no build yet).** The Learn tab shows the same goal card as the web: "Finish B1 by 1 Mar 2027", progress, on track / ahead / behind / date passed, lessons a week, a suggested date, and Change / Remove, with a setup sheet (level, UTC date picker, 3/6/12-month presets, live preview). The device does no plan maths: Kit `LearningGoalClient` calls the same `/api/learning-goal`, `LearningGoalDecoding` reads the shared contract (`learning-goal.fixtures.json`, copied into the Kit tests and pinned byte-for-byte by `src/lib/learning-goal-ios-fixtures.test.ts`), `GoalCopy` holds the wording (identical to the web card), and `GoalCache` keeps the last plan per user and course for being offline only (never for a 401 or server error). Unknown future statuses decode to `.unknown` instead of breaking the app. Found while copying the wording: the web card printed dates with the browser locale ("Sept") and showed the suggested date twice for a behind-and-unrealistic plan; both fixed on the web in the same PR. NOT verified: the SwiftUI layer (layout, VoiceOver, Dynamic Type, the setup sheet) is compiled by CI's ios-app-build only and has not run on a device. No iOS build was cut.

**Learning goal planner, Android (2026-10-06; merged code, not released to Play).** The Learn tab shows the same goal card as web and iOS: "Finish B1 by 1 Mar 2027", progress, on track / ahead / behind / date passed, lessons a week, a suggested date, and Change / Remove, with a setup dialog (level chips, a Material3 date picker limited to UTC tomorrow and later, 3/6/12-month presets, live preview). The device does no plan maths. In `:core`: `ApiHttp` gained GET, PUT and DELETE; `LearningGoalClient` calls the same `/api/learning-goal`; `LearningGoalDecoding` reads the shared contract (`learning-goal.fixtures.json`, copied into the core test resources and pinned byte-for-byte by the same web test that pins the iOS copy); `GoalCopy` is the wording (identical to web and iOS, fixed English month table); `GoalCache` keeps the last plan per user and course for being offline (an `IOException`) only; and `GoalCardModel` is the card's whole state machine, with the stale-request guard (a slow load, save or remove for a course the learner left is dropped) UNIT-TESTED, which the iOS SwiftUI version could not be. A coroutine cancellation is never shown as an error or as offline. Unknown future statuses decode to `UNKNOWN`. 67 new core tests cover it (295 core and 74 app unit tests pass in total); every guard was broken on purpose and fails a test. A fresh reviewer's findings were fixed before merge: the card now reloads quietly (no "Loading" flash) every time the learner returns to the Learn screen, because its view-model outlives the screen and used to show stale numbers after a lesson; a save runs in the view-model's scope so leaving the screen mid-save no longer leaves the old goal on screen; the level chips and month buttons wrap at large font sizes; errors are announced to TalkBack; and an expired goal opens the dialog on tomorrow instead of an unselectable past day. Deferred: the offline cache survives sign-out and account deletion (keyed by user id, so another account cannot read it; web and iOS behave the same), and the date picker treats "today" as UTC. The Compose layer compiles (`:app:compileDebugKotlin`) and the existing app unit tests pass, but it has NOT been run on a device or emulator: layout, TalkBack, 200% font scale, the date picker and the offline cache on a real device are unverified (added to `android/LearnWithAlphonso/DEVICE-CHECKLIST.md`). Nothing is uploaded to Google Play.

**Learning goals: default table privileges revoked (2026-10-06).** After the planner's migration deployed, a production check (`information_schema.role_table_grants`) showed `anon` and `authenticated` each held INSERT/UPDATE/DELETE/TRUNCATE on `learning_goals`: Supabase's default privileges grant ALL on every new public table, and the migration's `GRANT SELECT` only added to that. Not exploitable through PostgREST (RLS is on with a SELECT-only policy), but TRUNCATE is not governed by RLS, so `20261006110000_learning_goals_revoke_default_grants.sql` revokes everything from both roles and re-grants SELECT to `authenticated`. A text test of the SQL could not have seen this; the lesson is in AGENTS.md.

**Learning goal planner, web (2026-10-06; live on merge; iOS and Android clients not built yet).** A learner sets "finish B1 by <date>" on the Learn page and sees how many lessons a week that takes, whether they are on track, ahead or behind, and a suggested later date when behind or when the goal is unrealistic. The plan is computed ONCE on the server (`planGoal` in `src/lib/learning-goal.ts`; `GET/PUT/DELETE /api/learning-goal`, with a preview `GET` that writes nothing) and the card only renders it, so iOS and Android will show the same numbers; `src/lib/learning-goal.fixtures.json` is the shared response contract. New table `learning_goals` (one goal per user and course; clients can only SELECT, writes go through the route). "Finish B1" means finishing the level; lessons remaining are counted from the learner's current level up; the pace is the last 7 days of first-time lesson completions against the weekly requirement; 14 and 35 lessons a week are the "ambitious" and "unrealistic" warning limits (named constants). Free and Pro both get it; no AI call, no quota. Privacy policy updated in the same change. A fresh reviewer's findings were fixed before merge: an expired goal now has its own status instead of a nonsense weekly number; the pace counts only lessons in scope; `createdAt` is normalised for Swift; the offline cache is per user and only for network-offline; server validation reasons reach the learner; the date picker and month presets cannot pick an invalid date; focus returns to the card. Deferred: days are UTC on both ends (a learner far from UTC can see "pick a date after today" near midnight), no confirmation on Remove, a course change mid-setup discards the panel, and the level select defaults to B1 even for a B2 learner. NOT verified: the card in a browser or at phone width, a screen reader, and the migration against production until the deploy runs; `types.ts` has a hand-written `learning_goals` entry that the types workflow overwrites after deploy.

**Save-any-word: keyboard access to transcript words (2026-10-05; web, live on merge).** Transcript words are deliberately out of the tab order, which left keyboard-only users with no way to save one. The transcript now has one tabbable "Browse words with the keyboard" button that moves focus to the first word; the arrow keys then walk the words (clamped at both ends, not wrapping), Enter opens the save dialog, and the arrows are left alone on every other control. Chat and explanation words were already tabbable. Not verified with a real screen reader or in a browser.

**Save-any-word: the extra-practice explanation is tappable too (2026-10-05; web live on merge, iOS in no build).** The "Generate more practice" section after a lesson showed its explanation as plain text, the one place an explanation was not tappable. Web passes the course to its `AnswerFeedback`; iOS gives both its right-answer caption and its tip card the same `SavedWordPolicy` gate and `saveWordHandler` as `ExplanationView` (so English course only), plus the first-three-times hint (`SaveWordHintLine` is no longer private). The iOS change compiles only in CI's `ios-app-build` and is not run on a device.

**Save-any-word on the web, phase 4 (2026-10-05; live on merge).** The same save flow as iOS, using the same `POST /api/define-word` route and row shape unchanged. Tutor replies in Practice and Campaign, the explanation shown after answering in the lesson player and the review queue (English course only), and podcast transcripts: each word is a button that opens one dialog showing the word and the sentence it was tapped in, and saying that saving sends them to an AI service; nothing is sent until the learner presses Save. New `src/lib/word-segmenter.ts` (same token rule as the server's validator, the tapped sentence chosen by position and windowed in code points around the TAPPED occurrence, never cutting a surrogate pair), `src/lib/saved-word-client.ts` (same error wording as iOS, a 200 of the wrong shape is not a save), `src/components/{SaveWord,TappableText}.tsx`. Transcript words are out of the tab order (hundreds of tab stops); a keyboard path for them is a backlog item. **Privacy policy updated in the same change** (it now says saved words are stored and what NVIDIA receives; its date is bumped), because unlike iOS the web ships on merge. Hector does not exist on the web, so there is no Hector surface. Fresh-reviewer fixes: the dialog traps Tab and locks page scroll, words are memoised so a playing transcript does not re-render thousands of buttons, the policy mentions stored answer choices. Known and deferred: every word being a button hurts screen-reader prose navigation and drag-selecting/copying text (BACKLOG); the sentence splitter treats every full stop as a sentence end ("Mr. Smith" saves as "Smith went.").

**Save-any-word, phase 3: lesson explanations and podcast transcripts (2026-10-05; iOS, in no build yet).** Words in the explanation shown after answering a question (the plain caption and Alphonso's tip card), in both the lesson player and the review queue, and in the podcast transcript sheet, can now be tapped to save. Lessons are deliberately **English-course only** (`SavedWordPolicy`, tested in the Kit): in the French and Spanish courses an explanation is English text with quoted foreign words, so a tapped word could be filed under the wrong language; prompts are left out for the same reason and because tapping before answering could give an answer away. The screens provide one `saveWordHandler` environment value that the shared `ExplanationView` / `AlphonsoTipCard` read, so every question type is covered without touching each call site. Because the words look like plain text, a small "Tap a word to save it." line shows under an explanation the first three times (`SavedWordHint`, tested) and then goes away. In Alphonso's tip card the words stay reachable for VoiceOver (the card becomes a container labelled "Incorrect." instead of one combined element, only when words are tappable, so nothing is read twice); the plain "Correct." caption still needs a VoiceOver check on a device. Web (phase 4) is still to do.

**Save-any-word, phase 2: Practice and Campaign replies (2026-10-05; iOS, in no build yet).** Assistant replies in Practice scenarios and Campaigns are now tappable exactly like Hector's, through the one shared `TappableText` (it takes the course and returns a ready `SaveWordRequest`, so each screen is a few lines). Also from the earlier reviews: a word that occurs in two sentences now saves the sentence it was tapped in (`WordSegmenter.sentence(containing:in:atOffset:)`, the link carries the Character offset), a "letter" is now exactly the server's `\p{L}` (Swift's `Character.isLetter` also accepts Roman-numeral and circled letters the server rejects, now covered by a parity test against the server's regex), and words over the server's 40-unit limit are no longer linked. Free users can save from Practice and Campaign, bounded by the `define` quota (40/day). Lessons, podcast transcripts and web are still to do.

**Save-any-word on iOS, Hector replies (2026-10-05, BACKLOG §0.0-ac #4; in no build yet).** Tap a word in Hector's reply and save it with its sentence: the AI-written meaning shows at once and a multiple-choice card joins the Review queue (first due the next day). Kit: `WordSegmenter` (tap segmentation and whole-word sentence selection that matches the server's rule), `WordLink`, `SavedWordError`, `AIConversationClient.defineWord`, `ReviewItem.isSelfContained`. App: `TappableText`, `SaveWordSheet`, adopted in Hector bubbles only; `ReviewQueueView` renders any self-contained item. Sentences are clamped in UTF-16 units to match the server's limit, and the save sheet refreshes its token like every other AI screen. The web review page now renders `saved_word` rows too (it used to drop them while still counting them), and the two temporary type casts in `define-word.ts` are gone now that the generated types know the columns. Phases 2-4 (Practice/Campaign, lessons and transcripts, web save UI) are not done. Spec and plan: `docs/archive/2026-10/2026-10-05-save-any-word-*`.

**Save-any-word backend (2026-10-05, BACKLOG §0.0-ac #4; inert until the iOS client ships).** New `POST /api/define-word`: one NVIDIA call turns a tapped word plus its sentence into a stored multiple-choice review item (new `review_items.source = 'saved_word'`, columns `saved_word`/`saved_context`), with its own `define` AI quota (40/day, 10/minute), a 500-word-per-course cap, and a free no-AI path for a word already saved. `grade-review` (Edge) and web `gradeReview` grade saved words from the stored choices. The quota migration restates every existing limit as it is live; basing it on the older translate migration would have silently reverted the STT daily cap from 300 to 60, so a test now pins them. Spec: `docs/archive/2026-10/2026-10-05-save-any-word-design.md`; plan: `docs/archive/2026-10/2026-10-05-save-any-word-phase1.md`.

**iOS review polish (2026-10-05, BACKLOG §0.0-z #4/#5; open PR, not yet in a build).** The review sheet only closed by swiping down; it now has a Done button. The Learn tab badge stayed at 2, then 3, after the queue was cleared, for two reasons: an online grade never updated the cached due list (only the offline path did), and `SyncQueueStore` was not observable, so SwiftUI could not see cache changes made through a SwiftData fetch inside `body`. `ReviewGradeOutcome.isStillDue(on:)` (Kit, unit-tested) now decides from the server's own answer whether a graded item leaves the count (a wrong answer stays due today), and `SyncQueueStore` is `@Observable` with a revision counter read through `dueReviewCount`. Not done: the clipped "Continue to next lesson" button on the lesson-complete screen (§0.0-z #6), which needs a device look rather than a blind layout change.

**Declining AI consent no longer blocks lessons (2026-10-05, iOS, BACKLOG §0.0-z #2; open PR, not yet in a build).** `.aiDisclosureGate()` wrapped all of `LessonPlayerView`, so "Not now" popped the learner out of every lesson, including ones with no AI question, which Apple dislikes for a core feature. Consent is now enforced where an answer actually leaves the device: `TranslationGradingPolicy` (Kit, unit-tested) allows the server/NVIDIA second opinion on a written translation only with network, token AND consent, so without consent the curated-phrasing verdict stands and nothing is sent; `SpeakQuestionCard` shows its existing typing fallback (no AI) until the learner taps "Use your voice instead", which presents the disclosure on demand (new `aiDisclosureSheet` modifier). The Practice, Hector, Campaign and Review screens keep the full-screen gate. Not verified locally: the Kit test runner is blocked by a Windows application-control policy and the app target needs macOS, so CI's `ios-swift-tests` and `ios-app-build` are the evidence.

**CI no longer prints the demo account's tokens (2026-10-05, BACKLOG §0.0-aa).** `capture-app-store-screenshots.yml` appended `mint-demo-session.ts`'s output straight to `$GITHUB_ENV`; values added that way are not secrets to GitHub, so `UI_TEST_REFRESH_TOKEN` printed in the clear in every later step's env dump of this public repo's job logs (only the access token was masked). The backlog named one workflow; `maestro-e2e.yml` had the identical leak. Both now pipe through the new `scripts/export-masked-env.sh`, which masks each value before exporting it (7 tests, mutation-checked on both the bare-secret and unset-`GITHUB_ENV` cases). Tokens already printed in old logs stay readable until the demo user is signed out in Supabase Auth (owner step, BACKLOG §0.0-aa).

**AI-route latency is now measurable (2026-10-05, BACKLOG §0.0-z #3).** The demo recording showed Practice/Hector replies taking 16-36 s and one never arriving, but nothing logged where the time went. `/api/hector-respond` and `/api/chat` now time each stage (auth, entitlement, quota, llm, tts) with a small injectable-clock helper (`src/lib/stage-timer.server.ts`), return a `Server-Timing` response header and write one `[ai-timing] route=... status=... total=...ms stage=...ms` line per request to the Vercel runtime logs. Response bodies are unchanged. No speed-up is claimed: reading the code, a Hector turn makes about six sequential network calls before the LLM even starts (two of them `getUser`) but those are on the order of a second; the NVIDIA call has no `max_tokens`, no streaming and no timeout, and earlier production logs show that same call taking 4 s once and hitting a 20 s timeout on retry. The real fix needs a measured run on a real device, then a decision (cheaper model, hedged request, streaming).

**Vercel builds fixed again, CI deploy deadlock removed (2026-10-05).** Vercel had started refusing every build of `main` (it flagged `@tanstack/react-start` 1.168.56 as vulnerable). PR #202 bumped it to 1.168.60 and, to keep `tsc` passing, also `@tanstack/react-router` to 1.170.41 and `@tanstack/router-plugin` to 1.168.42: the start bump had pulled a second copy of `@tanstack/router-core`, so the `server` route-option type augmentation landed on the wrong copy and every `src/routes/api/*` file failed to typecheck. PR #203 added the Instagram Reel upload script. The Supabase generated-types freshness check moved out of `lint-and-typecheck` into its own `types-fresh` job, which `deploy-supabase` does not depend on, so a PR that adds a table can no longer block the deploy that would make the check pass (BACKLOG §0.0h/§0.0i).

**SUBMITTED for App Review, 2026-09-30 ~1:20am EDT -- "Waiting for Review".** One submission: iOS App 1.0 (build 49) + Alphonso Pro Monthly + the Alphonso Pro subscription group (a first subscription must be submitted together with its group). Expedited Review requested for the Shipaton deadline. **Build 49 (PR #196)**: Add for Review demanded 13-inch iPad screenshots; unzipping build 48's `.ipa` showed `UIDeviceFamily [1, 2]` -- XcodeGen's target preset had overridden the project-level `TARGETED_DEVICE_FAMILY "1"` for every build so far. Set per target; `ios-release.yml` now fails any `.ipa` not exactly `[1]` (build 49 confirmed `[1]`). **PRs #194/#195**: `update-app-review-info.ts` proves the reviewer sign-in end to end before writing notes (passed live), and keeps the demo-password hint under Apple's 100-char cap. The reviewer signs in with a dedicated demo account that has seeded progress and lifetime Pro. The support, privacy and report mailboxes on the product domain now forward (the domain previously had no MX, so they bounced).

**Last audit before App Store submission (2026-09-29) -> build 48 + metadata fixes (PR #193).** A cold-context, all-angles review against the App Review Guidelines found four likely rejections and several smaller risks. Code (build 48): access tokens now refresh proactively (`Session.refreshIfNeeded`, timer + every foreground) -- ~47 call sites used a token that expired an hour into a session, so account deletion, export, reporting and sync failed until relaunch; delete/export also retry once after a 401, and offline/rate-limited refreshes no longer sign anyone out. Teams gets Report/Block on member rows and "Report Team Name" on the public list (Guideline 1.2). The AI consent sheet names Deepgram and NVIDIA and offers "Not now" (5.1.2(i)). The paywall states the free trial and the price after it, for StoreKit-eligible users only (3.1.2). iPhone is portrait-only. Server: `/api/review-demo-code` gives App Review a fresh sign-in code for the configured demo account (off unless its env key is set). Metadata: the description gains the Terms of Use / Privacy links and auto-renewal terms; the review notes drop the "can't load options is expected" excuse and explain how to reach the paywall.

**Android push fan-out landed on the backend (2026-09-30, additive, no-op until configured).** `device_tokens.platform` now accepts `'android'`, and `sendPushToUser` sends iOS rows to APNs and Android rows to Firebase Cloud Messaging through a new `_shared/fcm.ts` (service-account JWT signed with WebCrypto, HTTP v1 `messages:send`, dead tokens pruned only on FCM's `UNREGISTERED` code, every call bounded by a 10 s deadline). Nothing changes for iOS; the FCM path stays silent until the owner sets `FCM_SERVICE_ACCOUNT_JSON` and `FCM_PROJECT_ID`. The one backend change the Android app (branch `android`, Plan 4) needs from `main`.

**A real hands-on QA pass on build 46 found 2 more real bugs (fixed) and confirmed 2 real iOS-parity gaps deliberately deferred to a post-submission feature build, per the account owner's own call.** Fixed: (1) "Generate more practice" -- confirmed via real Vercel logs from the account owner's own attempts (`0 questions in 4172ms`, then a genuine 20s timeout on retry) that the `max_tokens: 800` cap from an earlier fix was likely truncating real completions; raised to 2048. (2) The review due-count badge showed 0 while the Review screen itself showed 11 due items -- the cache both read from was only ever populated by opening that screen once; now also refreshed during `RootView.triggerSync()`. Confirmed real but deferred: iOS never gates lesson starts on 0 hearts anywhere (web already does), and "buy a heart/streak freeze with XP" has zero UI on iOS (web already has one) -- both real screens to build, not one-line fixes. Also investigated and resolved as NOT bugs, with real evidence: hearts refill scheduling is genuinely correct server-side (the account owner's own exported data confirms `hearts_refill_at` was set correctly) -- iOS just has no live countdown UI; and a real GDPR data export was reviewed by hand and found clean (no leaked credentials, no cross-user data). Full writeup in `docs/BACKLOG.md` §0.0-v.

**Pre-submission readiness sweep found one real blocker.** Checked live, not trusted from prior session notes: the PREPARE_FOR_SUBMISSION version had `relationships.build.data: null` -- no build attached at all, despite builds 43-47 all showing `processingState: VALID`. Fixed with a new read-only-first `readiness` check plus an `attach-latest-build` SAVE-ONLY command (both extend `scripts/check-subscription-status.ts`); build 47 is now attached, confirmed via read-back. Everything else was already correct: listing localization, appInfo, App Review Information all set. Full writeup in `docs/BACKLOG.md` §0.0-w.

**Build 47** ships the two fixes from the account owner's first real hands-on QA pass on build 46 (generate-practice's `max_tokens`, the review due-count badge staleness) -- `CURRENT_PROJECT_VERSION` bumped 46 → 47, CI green, uploaded via `ios-release.yml` with `upload_to_testflight=true`, confirmed by `altool`'s own output ("UPLOAD SUCCEEDED with no errors"). Two real, confirmed iOS-parity gaps (the 0-hearts lesson gate, "buy heart/streak freeze with XP" UI) remain deliberately deferred to a feature build after submission. The hold-to-talk race fixes from build 46 are still unverified on a real device.

**Build 46** ships everything below (both audit rounds, 12 real findings total) -- `CURRENT_PROJECT_VERSION` bumped 45 → 46, CI green, uploaded via `ios-release.yml` with `upload_to_testflight=true`, confirmed by `altool`'s own output ("UPLOAD SUCCEEDED with no errors"). No real device was available to test either hold-to-talk race fix in this environment -- recommend a rapid-double-tap pass on all four recording screens once installable from TestFlight. Full writeup in `docs/BACKLOG.md` §0.0-u.

**A fresh-context pre-ship audit of everything above found 2 more real, high-severity bugs -- both fixed and deployed.** (1) Friend-invite codes contained URL-unsafe base64 characters (`/`, `+`) spliced unencoded into a URL path segment on both platforms -- roughly 22% of generated invite links would 404 instead of reaching the invite-accept screen, a bug nothing in the test suite could ever have caught since every fixture uses a hand-picked alphanumeric string. Fixed by switching to hex encoding, no client change needed. (2) The hold-to-talk fix above still left a second race in the same code: all four recording screens share one `recorder` instance across every press, and a rapid second press during the first press's own minimum-duration sleep could start a new recording on that shared instance -- the first press's delayed stop() then finalizes the SECOND press's recording early (mislabeled as the first turn) while the second press's own real release finds a cleared recorder and silently drops. Fixed with a per-screen generation counter so a stale delayed stop() can tell it's been superseded and no-ops instead. Full writeup in `docs/BACKLOG.md` §0.0-s.

**Four independent third-party audits after build 45 (ChatGPT 5.6 Astra, Fable 5, Codex #3, Codex #4) — 15+ findings triaged, 10 fixed and deployed to production.** Every finding re-verified against live code/DB before acting, per this session's standing discipline. Fixed: (1) an XP-mint exploit where `buy_heart_with_xp`/`buy_streak_freeze_with_xp` trusted a client-supplied `_cost` parameter -- dropped it, hardcoded the real costs server-side; (2) the UGC content filter's false-positive fix had itself introduced a regex bug rejecting real names (`Dickson`, `Draper`); (3) the demo account's real email and the owner's real phone number were hardcoded in a script committed to this PUBLIC repo -- self-caught, moved to repo secrets (the already-committed values remain in git history, a rotate/scrub decision left to the account owner); (4) web lesson-completion translate grading had no AI-quota gate at all, unlike every other AI-cost path in the app; (5) the AI-processing disclosure sheet only ever covered the four voice screens, never the written-translation grading paths (`LessonPlayerView`, `ReviewQueueView`) that also send learner text to NVIDIA; (6) a friend-forcing exploit -- `accept_friend_invite` took any uuid with zero consent verification, and uuids are already incidentally exposed via leaderboard/team/duel rows, so any authenticated user could force a friendship on anyone. Fixed by replacing the uuid-keyed invite with an opaque per-user code in its own table with no client-facing read policy at all, mirroring the existing team `join_code` pattern; (7) an iOS hold-to-talk race across all four recording screens -- a DragGesture's repeated `.onChanged` during a hold could call `startRecording()` more than once before the async permission callback resolved, and a tap shorter than that same hop could leave a recording with no way left to stop it; fixed with two new synchronous guard flags per screen; (8) a kicked team member could rejoin their old team instantly, since kicking only deleted the membership row that also held the only switch-lock information -- fixed by recording the kick separately and treating it like the existing switch-lock; (9) `/api/chat` accepted an arbitrary client-controlled system prompt with no server-side check, letting a caller who bypassed the app UI turn a quota-gated route into a general-purpose LLM proxy funded by the app's own NVIDIA key -- fixed by whitelisting against the real scenario/campaign personas; (10) none of the five batched gamification writes in lesson completion (web and iOS) ever checked their own `{ error }`, so a failed upsert silently reported success -- now throws on a partial failure instead. **Deliberately deferred, not attempted under deadline pressure**: fixing the underlying lack of atomicity across those same gamification writes needs a real SECURITY DEFINER RPC with row locking, a larger rewrite of the app's most central write path -- flagged as honest unstarted follow-up work rather than rushed. Full writeup in `docs/BACKLOG.md` §0.0-r.

**Native Android app started (2026-09-29, `android` branch, Plan 1 of 5).** Kotlin + Jetpack Compose against the same backend. Plan 1 ships the foundation and the learning loop: Google/email-code/password auth, Learn tab with status header and band picker, the lesson player with all six question types (speak via a typing fallback until the recorder lands), reinforcement questions, hearts and XP and streak, review queue with offline optimistic grading, adaptive placement, four themes with dark variants, settings with export and account deletion, Room offline queue and sync. `core` carries the logic ports with the same vectors as their TS test files (157 core and 22 app JVM tests green locally, debug APK builds); `android-ci.yml` runs them plus an API 34 emulator job. Spec: `docs/archive/2026-09/2026-09-29-android-app-design.md`.

**Android: a fresh-eyes review of the whole branch found and fixed three real defects (2026-09-30).** (1) Rotating the phone on a speak question, in Practice or in Hector killed the microphone for the rest of the screen, because the composable's dispose tore the shared turn engine down permanently while the view model that owns it survived the rotation; the engine now distinguishes a compose leave (cancel, stay usable) from the view model's clear (tear down), and weakness analysis moved to the clear. (2) A system pause (audio focus lost, headphones unplugged) left the podcast mini bar showing "playing", so the next tap paused an already-paused player; the player port now reports the player's own play state. (3) Any failed token refresh signed the learner out, including a plain network failure, so opening the app offline with an expired token logged people out, the exact bug Session.swift fixed on 2026-09-29 that this port had copied from before that fix; only a 400/401/403 from the token endpoint ends the session now. The automated reviewer's findings on the two backend PRs (#192: bounded FCM calls, prune only on `UNREGISTERED`; #198: least-privilege token, branch guard, a folded emulator command that never reached Gradle, screenshots pulled before a failing test propagates) were all valid and fixed before merging. Also on `main` now: `public/.well-known/assetlinks.json` for Android App Links and the release workflow registration.

**Android Plan 5 (release) landed on `android` (2026-09-30).** `android-release.yml` builds a signed bundle from secrets only, validates the produced `.aab` with bundletool rather than trusting the source, optionally uploads to a Play track, and captures the store screenshots on the emulator as the demo account; the Play listing copy, data-safety answers and review notes are adapted from the App Store material; `DEVICE-CHECKLIST.md` names what CI cannot prove and gates the first upload. Everything past the artifact waits on the owner's Play, RevenueCat and Firebase setup (`OWNER-SETUP.md`).

**Android Plan 4 (podcasts, notifications, push, widget) landed on `android` (2026-09-30).** The Listen tab with the folder tree, search, resume, transcripts, offline downloads behind a budget that refuses and names candidates rather than deleting, one ExoPlayer in a Media3 `MediaSessionService` with lock-screen controls and a next-episode control, and the mini bar on every screen; the four local reminders as unique WorkManager jobs with the iOS copy and times; FCM token registration gated on the notification permission (backend fan-out in PR #192); a Glance streak widget fed by the same progress funnel the iOS widget uses. Found while porting: the iOS podcast client's first position save omits `user_id` on a table whose column has no default, so it can only ever fail; the Android client sends it (the web upsert always did). Core 225 JVM tests.

**Android Plan 3 (audio, AI and Pro) landed on `android` the same day.** Hold-to-talk recording through a shared core state machine (one press at a time, minimum press and capture sizes, the per-screen generation guard iOS needed two audits to get right is a single engine here), spoken answers graded from `/api/stt`, Practice scenarios and Campaigns with TTS replies, Hector with the tutor memory priming turn sent once at the head of the history, the AI disclosure gate on every AI path including the written translation grading gap carried from Plan 2, generated practice on the finish screen with a real timeout, and the RevenueCat paywall behind a `BillingPort` so a build without a store key says so instead of crashing. RevenueCat 10.23.4 added.

**Android Plan 2 (social and gamification) landed on `android` the same day.** Profile hub with leaderboard (overtake toast, weekly recap), teams, season, friends over the new opaque invite codes with an App Link, nudges, activity feed, duels, achievements with the weakness trend, block and report on every row, display name and avatar editing, weekly challenges and streak-freeze purchase. Core 176 and app 50 JVM tests green; CI green including the API 34 emulator job for Plan 1.

**More real TestFlight feedback on build 44, fixed same-day, pending a fresh audit before shipping as build 45.** (1) "Generate more practice" erroring after ~30s -- real Vercel logs for the actual attempts show the route always returning 200, never throwing server-side; bounded the previously-unbounded `max_tokens`, added a real 20s fetch timeout, and log duration on every outcome so a recurrence gives an exact number instead of another guess. (2) Built "Continue to next lesson" -- `LessonPlayerView.lesson` is now `@State` rather than `let` so the same view instance can transform itself into the next lesson in place (within the unit, then the next unit at the same CEFR band) instead of needing a bindable `NavigationPath` threaded down just to push one stack entry per lesson. (3) A screenshotted bug: a lesson's primary button could land exactly where the podcast mini-bar sits -- `LessonPlayerView` is pushed via `NavigationStack` and doesn't inherit the tab root's safe-area reservation for the bar; applied it again directly to the pushed destination, fixing every lesson phase at once. (4) Confirmed Practice tab's "Hold to talk" label already shipped identically to Hector's in build 44 -- no code change needed, just re-verification. Full writeup in `docs/BACKLOG.md` §0.0-p.

**A third whole-codebase audit (cold context, scope expanded mid-run to the full codebase) found and fixed 5 more real issues, folded into build 45.** (1) HIGH: iOS never spent a heart on a wrong lesson answer, ever -- `recordAnswer()` only ever queued a reinforcement question, confirmed by grepping the entire app target for `loseHeart` (zero call sites outside its own definition/tests); `complete-lesson` only ever grants hearts, never deducts, so nothing else was covering for it. Fixed with the same fire-and-forget pattern web already uses, plus an optimistic local cache update. (2) HIGH: `getMyTeam()`/`getTeamMembers()` parsed real `timestamptz` fields with plain `ISO8601DateFormatter()`, which fails on PostgREST's actual fractional-second precision -- the exact bug `parsePostgresTimestamp` already exists to fix, just invisible across files since Swift's `private` is file-scoped. Likely made teams invisible to real users (`getMyTeam()` returning nil for someone who has one; `getTeamMembers()` silently dropping every row). Fixed, widened the helper's access, and updated the tests' fixtures to realistic timestamps that actually exercise the bug. (3) A stale doc comment in `PodcastMiniBar.swift`, already false when found. (4) A reinforcement-question id collision risk across lessons (ids are only unique within a lesson) that could leak reorder-question tap state across a main/reinforcement transition -- fixed by folding `isReinforcing` into the view's `.id()`. (5) A doc/code mismatch on `attemptSeed`'s reset. Full writeup in `docs/BACKLOG.md` §0.0-q.

**Also closed out both open items from build 44**: App Store listing screenshots were confirmed genuinely at zero via a direct API check (a real submission blocker) -- found and fixed two real bugs in the screenshot-capture CI pipeline by actually looking at the captured PNGs (`captureHector()` never dismissed the first-run AI-disclosure sheet, silently blocking every capture after it; `captureLessonPlayer()` hardcoded an A1-only lesson title invisible once the test correctly waits for the demo account's real B2 level), then wrote and fixed a real endpoint-path bug in the upload script -- all 7 screenshots now confirmed live (`assetDeliveryState: COMPLETE`).

**Build 45** ships all of the above -- TestFlight feedback fixes, all 5 audit fixes, and the screenshot pipeline. CI fully green (including new regression tests proving the timestamp fix) before triggering the upload.

**Real TestFlight feedback on build 43, investigated and fixed same-day, shipped as build 44.** Every item checked against real code and real production logs before touching anything: (1/2) Practice and Hector's "mic doesn't catch anything" reports were NOT a regression of build 41's gesture fix -- real `debugTiming` data showed presses consistently under 0.3s across ten attempts, and neither screen had ever shown any "hold to talk" text (unlike `SpeakQuestionCard`, which does) -- added it to both. (3) "Generate more practice" showing endless buffering -- the one real log for it shows the request actually succeeded server-side with no error, most likely just a slow LLM call with zero "this can take a moment" messaging -- added a 45s client-side timeout plus clearer loading text. (2/4) The Learn tab's lesson-completion dot never reflected real completion (`index == 0 ? ember : moss`, unconditionally) -- wired to a new `fetchCompletedLessonIds`, and the list now auto-scrolls to where the learner left off. (5) Removed a podcast episode published twice, once outside its correct folder -- a content mistake, not a code bug. (6) Teams had no way to actually share a join code (plain text only) -- added a native share sheet. (7) Teams had no owner authority at all, not even a visible member list -- added `get_team_members`/`kick_team_member` (owner-only) and `get_my_team` now reports `is_owner`. (8) Added a "Next episode" button to the podcast mini-bar -- no queue concept existed anywhere in the player before this.

**Build 44** ships all seven fixes above. CI fully green before triggering the TestFlight upload.

**A second, cold-context whole-codebase audit found four more real issues; all fixed, two shipped as build 43.** A fresh subagent this time given zero briefing on what the first audit (below) already found, to avoid anchoring on the same ground. Most notable: `HeartsEconomy.resolveHeartsRefill` (added 2026-09-18) had never been wired into any iOS path, so a user who ran out of hearts and waited out the 30-minute window saw "0 Hearts" indefinitely on reopening the app -- fixed by having `fetchProgress()` call the already-deployed `restore_hearts_if_due` RPC when a read-back refill time has elapsed, mirroring the web client exactly. Also fixed: all four recording screens could leak `RecordingState`'s counter if torn down mid-hold (SwiftUI doesn't guarantee a drag gesture's `.onEnded` fires on teardown), permanently suppressing the podcast player's post-interruption resume -- each screen's `onDisappear` now balances it (`SpeakQuestionCard` had no `onDisappear` at all). Two backend-only fixes, deployed via the normal CI pipeline: `normalize_for_moderation` deleted unmapped non-ASCII characters instead of folding them, letting a single Cyrillic/Greek homoglyph (e.g. Cyrillic "і" for Latin "i") slip a slur past the UGC filter -- fixed by extending the translit table with the standard Latin-lookalike set, not a blanket non-Latin-script ban that would also reject legitimate international names; and `respond_to_duel` never checked `blocked_users`, unlike `create_duel` and the queue-join path, so a blocked user could still accept a pending duel from someone who'd blocked them. Full writeup in `docs/BACKLOG.md` §0.0-n.

**Build 43** ships the two iOS-side fixes above (hearts-refill resolution, RecordingState leak). CI fully green before triggering the TestFlight upload.

**Build 42: ships the SRS lapse-interval fix (audit finding #3) to a real device.** The fix itself was committed and CI-verified as part of the whole-codebase audit above, but a Windows Application Control policy blocked local `swift test` for the whole task, so it had only ever run through CI, never on a real phone. Bumped `CURRENT_PROJECT_VERSION` 41 → 42 (app + widget in lockstep) and triggered the release pipeline. No other behavior change.

**The real cause of a signed archive's missing `aps-environment` entitlement, found after two wrong fixes.** `ios-release.yml`'s post-archive check kept failing "Signed app's aps-environment is 'MISSING'" across three separate real signed-archive runs. First fix (deprecated `codesign --entitlements :PATH` syntax, missing `--xml`) was real and necessary but didn't resolve it. Second fix (regenerating the Distribution provisioning profile) also looked necessary — the regeneration script's own diagnostic print seemed to confirm the new profile was missing the capability too, which turned out to be a bug in that print's own filter (`.includes("com.apple")` silently drops `aps-environment`, which has no such prefix; confirmed by decoding the profile's raw CMS payload directly with `openssl smime -verify -noverify`, which showed the capability was there all along — fixed the filter). A diagnostic step added straight to the workflow, comparing the archived `.app`'s own signature against its embedded provisioning profile before export ever runs, finally isolated it: the profile had the capability, the signed app did not. Root cause: `project.yml`'s `entitlements.properties` block — what XcodeGen uses to register a target's capabilities into the generated `.pbxproj`, consulted separately from and before whatever `CODE_SIGN_ENTITLEMENTS` override file is set — only listed App Groups and Sign in with Apple. Without a matching `aps-environment` entry there, `xcodebuild archive` doesn't know Push Notifications is a capability this target has, so it silently drops it from the real signed binary regardless of what the hand-written `.entitlements` files or the profile say. Unlike App Groups or Sign-in-with-Apple, which fail codesigning outright when missing, this fails silently — which is why it took three attempts. Fixed by adding the missing property; confirmed with a full real signed archive run that finally printed "All post-archive checks passed."

**Build 29 hung on launch on a real device -- watchdog-killed before the first frame ever rendered. Found and fixed.** Confirmed via the device's own crash log (`.ips`, pulled from Settings -> Privacy & Security -> Analytics Data, no Mac available): `EXC_CRASH`/`SIGKILL`, termination reason `0x8BADF00D` (FRONTBOARD watchdog), `WatchdogEvent: "scene-create"`, "exhausted real (wall clock) time allowance of 19.76 seconds" -- not a real crash, a hang the OS kills. Ruled out via source review before touching anything: the `test_` RevenueCat key crash (confirmed real production key), `AppDelegate` (no `didFinishLaunching` override exists), semaphore/blocking-wait patterns (none found), and `ContentStore`'s JSON decode. Predates this session's other fixes entirely -- happened identically on builds 27, 28 and 29.

Neither a console log (no Mac to read it) nor on-screen debug text (nothing ever renders long enough to show it) could localize this, so build 30 added `LaunchBreadcrumbs.swift`: a timestamped checkpoint written to a file in the app's Documents directory, `fsync`ed after every line, at every `@State` singleton's `init` and the top of `RootView.body` -- readable from the Files app regardless of whether the app ever successfully launches, since Files reads the directory from disk rather than through the running process. The resulting log was the answer on its own: 106,630 lines, the last ~100,000 of them the single line `RootView.body evaluating, isRestoring=true`, repeating in a tight loop for the full ~20s before the kill -- an infinite re-render, not a one-time slow step.

Root cause: `AlphonsoThemeManager.updateSystemColorScheme(_:)` unconditionally reassigned `systemColorScheme` on every call, with no equality guard -- unlike the very next method, `setTheme`, which already guards for exactly this reason (`guard id != themeID else { return }`). `@Observable`'s generated setter fires a change notification on *any* assignment, even to an identical value (unlike `@Published`, it doesn't gate on equality). `RootView.body` reads that same property (via `AlphonsoColor.surface` and `.preferredColorScheme`), so every redundant reassignment re-triggered a re-render, which re-fired `.onChange(of: systemColorScheme, initial: true)`, which reassigned again -- a tight synchronous loop with no fixed point, pinning the main thread and starving `session.restoreSession()`'s task of any chance to run (which is also why `isRestoring` never flipped to `false`). Fixed with a one-line equality guard, matching `setTheme`'s existing pattern. `LaunchBreadcrumbs.swift` and its call sites removed again in build 31, the fix.

**Builds 32-35: "Empty or missing audio" on Practice and Hector -- three real fixes that didn't touch the actual bug, then the one that did.** Testing the fixed build 31 immediately surfaced a new, unrelated issue: holding the mic button and releasing produced a raw server error (`api/stt.ts`'s own 400 when the uploaded file is under 512 bytes). Build 32 guaranteed a real minimum recording duration and, on a sweep, fixed two more copy-pasted instances of the same recorder pattern (`CampaignView`, `SpeakQuestionCard`). Build 33 fixed a real permission-request gap in three of the four screens. Build 34, a systematic sweep using the codebase knowledge graph rather than continued ad-hoc grep, fixed a `RecordingState` desync and an identically-shaped bug on the *reply* audio's `AVAudioPlayer.play()`. **All three rounds were real, correct fixes for real bugs -- and none of them could have ever fixed the reported symptom**, which is exactly why the identical error kept recurring after each one. The actual cause, found in build 35 after the error persisted on 34: `AIConversationClient.transcribe()` sent the recorded audio as a raw binary POST body, but `api/stt.ts` expects `multipart/form-data` with a field literally named `"file"` -- exactly what the web app's own caller already correctly sends. A raw-body POST isn't multipart, so the server found nothing and returned the error unconditionally, on literally every call, regardless of recording duration, permission, or audio content. Web was never affected. Rewrote the client to build the same multipart body the web client sends, and fixed the test that had been asserting the wrong wire format as correct (a fully mocked response that never exercised the server's real parsing). Also fixed, found while re-verifying the server's full logic: none of the four iOS callers ever sent the optional `course` field, so French/Spanish speaking questions were always transcribed with the English model -- wired through where a real course context exists (`SpeakQuestionCard`). Full writeup, including the earlier layers and the explicit self-correction of a wrong "checked, found clean" claim from build 34, in `docs/BACKLOG.md` §0.0-h.

**Build 37: the actual cause of build 35's follow-on symptom -- Hector working once, then going silent.** Build 35's fix confirmed the hard "Empty or missing audio" error was gone, but a live test found a new symptom: it took several tries for Hector's voice to come through, and even then the mic button sometimes just reset with no error. Added `console.error` logging to `api/stt.ts` and read real production logs via the Vercel MCP tools rather than guessing: `file.type` was always correct, but Deepgram's own reported audio duration was consistently ~0.5s regardless of the file being 60-61KB -- proof the file itself, not the wire format, was the problem this time. Root cause theory: `AVAudioRecorder.stop()`'s synchronous return doesn't guarantee the file is finalized on disk; reading it immediately after, as every recorder did, could catch it mid-finalization -- audio bytes flushed, but duration metadata still stale, so Deepgram only recognized a fraction of a second as real audio. Fixed by making `stop()` `async` in all four recorders and awaiting `AVAudioRecorderDelegate.audioRecorderDidFinishRecording` -- the actual "file is done" signal -- before reading the file. **Correction, confirmed live on a real build-37 device (superseded the "not yet confirmed" note this entry originally had): this did NOT fix it.** The identical failure signature recurred minutes after the build shipped. See `docs/BACKLOG.md` §0.0-j for the new evidence and the three other real bugs found investigating this (a session-refresh gap in Hector/Speak, a silent-failure UX regression, and STT quota exhaustion from the debugging itself).

**Build 38: the moov/mdat theory was also wrong -- the recording genuinely only captures ~0.5s of real audio.** `api/stt.ts` now walks the actual MPEG-4 box structure instead of a raw hex dump; the real output was `ftyp(28) moov(637) free(56671) mdat(3722)` -- `mdat`, the real audio, is only ~3.5-4KB, matching Deepgram's own reported duration exactly. No corruption, no mismatch: the file is short because the recording is short, matching the account owner's own description ("buffers for a couple seconds then goes back to mic, doesn't record anything practically"). ~0.5s lands suspiciously close to the client's own `minimumDuration` safety floor (0.4s), suggesting the recording is being stopped almost immediately after it starts. Two mechanisms could explain that and neither is distinguishable from server logs alone: the button gesture's `onEnded` firing almost immediately regardless of real hold time, or `record()` itself (an `AVAudioSession` category switch away from Hector's own just-finished TTS playback) taking nearly the full press just to actually start capturing. Rather than guess a third time, all four recorders now measure both spans independently (true press-to-release, and actual `record()`-to-`stop()` duration) and report them via a new `debugTiming` field on `AIConversationClient.transcribe`, logged server-side on the next empty-transcript case. Root cause still open, but the next real test should settle it with data instead of another guess.

**Build 39: build 38 hung on launch -- the SAME watchdog signature as build 29's, from a different cause.** Confirmed via two real device crash logs (`.ips`, pulled from Settings -> Privacy & Security -> Analytics Data): `EXC_CRASH`/`SIGKILL`, `0x8BADF00D` FRONTBOARD watchdog, `WatchdogEvent: "scene-create"`, ~20s over the allowance -- identical shape to build 29's hang. But `AlphonsoThemeManager.updateSystemColorScheme`'s equality guard (that fix) is confirmed still present and unchanged in the current code, and no theme-related file has changed since it shipped, ruling out a simple regression/revert. One of the two crash logs' stack trace is richer than build 29's: real CPU time (not just blocked wall-clock) spent in `EnvironmentValues._set`/Swift generic metadata instantiation, reached via `_UIHostingView.updateEnvironment()` and `_systemUserInterfaceStyle`/trait-collection resolution -- the same environment-propagation machinery the original bug looped through, now apparently triggered by something else. Rather than guess a fourth time on a launch-blocking crash, re-added `LaunchBreadcrumbs.swift` (the exact mechanism that found build 29's cause), reinstrumented the same five checkpoints (`App.init()`'s five `@State` singletons, `Session.init`, `PodcastAudioPlayer.init`, `RootView.body`), plus a new one around the `systemColorScheme` `onChange` handler specifically. TEMPORARY -- remove once this hang is found and fixed. Sentry is planned as the durable answer to needing crash diagnosis at all; not yet added; needs a DSN from the account owner.

**Build 40: the real cause, found in the breadcrumb log.** The account owner reproduced the hang; `launch-breadcrumbs.log` (132,547 lines) showed it in the first dozen lines -- `systemColorScheme` alternating `dark`/`light` on literally every single render, from the very first frame, at sub-millisecond intervals. Root cause: `RootView`'s `@Environment(\.colorScheme)` read, combined with `.preferredColorScheme(...)` applied to that same view's content, formed a feedback loop -- `.preferredColorScheme` can write back into the hosting window's own trait collection, which the environment then re-reports as a "new" system change on the very next render, forever. (Checked and ruled out first: every theme's palette data is internally self-consistent -- this was never a data-tagging bug.) Fixed by replacing the reactive environment read with an imperative read of `UIScreen.main.traitCollection.userInterfaceStyle` at two controlled points (launch, and returning to foreground) -- `UIScreen` is never affected by this app's own `.preferredColorScheme` override, so there's no reactive binding left to feed back into. Trade-off: a Dark Mode toggle via Control Center while the app is already open won't be picked up live anymore, only on next foreground -- accepted, given the alternative was the app not launching at all. **Confirmed fixed 2026-09-29** -- the account owner updated and reported no more crashes. `LaunchBreadcrumbs.swift` and the two temporary `Info.plist` keys it needed removed again in build 41.

**The audio saga's real root cause, found via live user feedback and real timing data, not another guess.** Reports made it unmistakable: a full sentence in, one word out; "can you help me prepare for a job interview" heard as "could you"; "yes yes" transcribed as "Sorry." Pulled the `debugTiming` field (build 38) from real Vercel logs across ~15 attempts: real press-to-release duration was almost always under 0.3s (as low as 0.05s) while captured audio duration sat right at the 0.4s safety floor regardless -- the floor was the *only* reason any audio ever existed. Root cause: the mic button was one `Circle` whose own fill color changed with `isRecording`, with the drag gesture attached directly to that same view -- a view mutating its own appearance in response to state a gesture attached to it just set can reset the in-flight gesture recognizer, firing a false release almost instantly no matter how long the button was actually held. Fixed across all four recording screens by moving the gesture to a stable outer container whose appearance never changes, with the color-changing circle now purely visual and nested inside. Shipped in build 41, bundled with the confirmed launch-hang fix above. Not yet confirmed working on a real device. Full writeup in `docs/BACKLOG.md` §0.0-h.

**A third-party (Codex) audit correctly flagged a real, currently-live production regression: `create_team` was broken again.** `20260930030000_ugc_content_filter.sql` re-published `create_team` (to add a blocked-content check) by copying its body from before an earlier migration schema-qualified its one `gen_random_bytes(6)` call -- silently reintroducing the exact "function gen_random_bytes(integer) does not exist" bug that migration fixed, since the UGC migration sorts after it. Verified live before fixing anything: queried the deployed function's source directly and confirmed the unqualified call was live in production, `auto_join_team` (the sibling function) was unaffected. Fixed via a new migration re-qualifying the one call site; applied directly to the live DB and verified working. Full writeup in `docs/BACKLOG.md` §0.0-l.

**A fresh-context whole-codebase audit ("in case we forgot something"), five confirmed findings, all fixed.** Given full history of everything already audited/fixed this session so it wouldn't waste time re-finding it. Most severe: the 2026-09-22 SRS lapse-interval fix (`src/lib/srs.ts`) was never ported to the Deno `grade-review` function -- iOS's *sole* authoritative grader -- or the Swift `SRSEngine` port, so every iOS lapse on a well-established item was silently getting the disowned, more punishing fixed-step behavior for a week; both ports' own "parity guard" tests never actually diffed against the TS source of truth, so they stayed green through the whole divergence. Also fixed: unbounded NVIDIA cost exposure on translate AI grading (no quota enforcement at all on either the web or Deno grading paths -- the one AI-cost path in the app missing it); `/api/grade-translation` returning real verdicts with no auth check on two early-return paths; a real push-notification harassment vector (`nudges_push_after_insert` fires a real APNs push on every insert with no server-side rate limit, so any accepted friend could bypass the client's cooldown button and spam a real person's lock screen indefinitely); and the same silent-revert pattern as the `create_team` bug above, this time in `get_leaderboard`. All five independently re-verified against the live code/DB before fixing. Full writeup in `docs/BACKLOG.md` §0.0-m.

**Apple revocation: closed the observability and manual-fallback gaps a second-opinion audit correctly flagged.** The revocation pipeline itself was already real and working end-to-end (verified by tracing the whole chain), but had no way to notice a silent failure and no fallback for the user when automatic revocation can't be guaranteed. Verified one claim directly against the live deployment rather than trusting the audit: probed `/api/apple-link` with a bogus-but-present Bearer token and got `{"linked":false,"reason":"unauthorized"}`, not `"not-configured"` -- proof all four Apple secrets are genuinely live in production. Added server-side `console.error` on every failure branch in `apple-link.ts` (checkable from Vercel's dashboard, no Mac needed) and a matching client-side log for the one failure mode server logging can't see. Added Apple's own recommended manual-revocation fallback to `privacy.tsx` and a pointer to it in the iOS delete-account alert. Deliberately did not build a durable retry queue -- already explicitly scoped out as the wrong architecture for a synchronous inline deletion request.

**Two independent second-opinion audits (Kimi, Genspark), verified against the live repo and API before fixing anything.** Kimi's claim that Apple grant revocation "doesn't exist yet" was false — the pipeline is fully wired end-to-end — but the code that made it look true was real: three stale doc comments (`Session.swift`, `SettingsView.swift`, `AppleSignInPresenter.swift`) describing a design that predated the actual implementation, plus a dead `appleAuthorizationCodeForRevocation` stored property nothing ever reads. Removed the dead property, corrected the comments. Genspark correctly flagged `PodcastDownloadManager.swift`'s `attributesOfItem(atPath:)` call as an undeclared Required Reason API — added `NSPrivacyAccessedAPICategoryFileTimestamp` (reason `3B52.1`) to `PrivacyInfo.xcprivacy`. Also fixed a stale `project.yml` comment (Genspark quoted it directly) still calling the bundle identifier "a placeholder pending a real decision" years after it was registered and baked into App Store Connect, RevenueCat, entitlements and every provisioning profile — comment only, value untouched. Both audits' remaining claims either didn't hold up against the live repo (an "empty RevenueCat key is silently accepted" guard that was already hardened in an earlier commit; a claimed "search history" data-type gap with no corresponding code) or are real but outside code's reach: a live, read-only App Store Connect API check confirms the "Alphonso Pro Monthly" subscription is still `MISSING_METADATA` (no localization/price/review screenshot) and the app version is still `PREPARE_FOR_SUBMISSION` — neither fixable except by the account owner, in App Store Connect.

**A third-opinion (ChatGPT) audit, verified and fixed — 8 findings.**
Confirmed zero pre-publication content filtering existed anywhere for
public display names/team names (Guideline 1.2 needs it on top of the
report/block this project already ships) — added a Postgres trigger on
`profiles.display_name` (the one write path with no server function to
validate in) plus an inline check in `create_team`, sharing one
blocklist. Confirmed Apple-grant revocation failures were silent
end-to-end — `revokeAppleGrantForUser` now returns a 3-state result
instead of a boolean, logged on failure, decoded by the iOS client too.
Completed the privacy manifest fix from the last audit round — it only
had the required-reason API section filled in, `NSPrivacyCollectedDataTypes`
was still empty. Hardened `ios-release.yml`: rejects a misconfigured
`test_` RevenueCat key before archiving and re-checks the actual
exported `.ipa` after, asserts the resolved Xcode version meets
Apple's current 26+ floor, and inspects the unzipped `.ipa` for the
embedded widget/privacy manifest/entitlements instead of trusting
source-level checks alone. Added a persistent Privacy/Terms link to
Settings (previously only on the paywall and AI-disclosure sheet) and
a native "Manage Subscription" button next to Restore Purchases.

**Documentation accuracy pass.** ARCHITECTURE.md and AGENTS.md still
described Hector as running on AlphonsoCompanion's separate "Cloud
Voice" backend with its own Supabase project and sign-in — true before
the 2026-09-27 decouple, false since, and two of the files it named
(`HectorSession.swift`, `DeviceEnrollmentClient.swift`) no longer exist.
Both docs also still said RevenueCat had "no real Offering/Package
yet," which has been confirmed live and working for days. Corrected
both, plus the same claim in README.md, plus a stale `appleRevoked`
field-name reference superseded by the audit above.

**A second-opinion (ChatGPT) audit, verified and fixed.** The App
Group entitlement the widget needs was missing from both Debug and
Release's hand-written entitlements — confirmed missing, fixed, and
proven with a real signed archive run rather than just a code read.
`support.tsx` still said Hector needed a separate, manual-email
deletion, directly contradicting `privacy.tsx`'s already-correct
"deletes with the account" — fixed, with a regression test added since
none existed. The paywall had no Terms of Use / Privacy Policy links
(Guideline 3.1.2 requires them directly on the subscription screen);
added. The delete-account confirmation now says deleting the account
does not cancel an active Apple-billed subscription. Separately, a live
App Store Connect check found the subscription sitting at
`MISSING_METADATA` because its review screenshot is genuinely absent —
left as a deliberate, documented gap, since a real non-error paywall
screenshot can't exist until the app is actually submitted for review.

**Admin: a "New episode" upload form.** Until now, publishing a brand
new podcast episode's first MP3 had no UI at all — only
`scripts/podcast-tool.ts add` could do it. Added
`adminCreateEpisodeUploadUrl`/`adminCreateEpisode`, reusing the CLI's
own `validateEpisodeDraft`/`storagePathFor` so the two paths can't
disagree about what's valid or where the audio lands, plus a new
`slugPathFor` helper (folder id → root-to-leaf slug path). Because
`podcast_episodes.duration_seconds` is `NOT NULL CHECK (> 0)`, the
audio has to be uploaded and verified *before* the row can be
inserted — there's no "create a draft row, fill in the file later"
order available the way replacing an existing episode's audio has.

**Practice and Hector both showed a misleading generic error.**
`ConversationView`/`HectorView`'s catch blocks unconditionally said
"Something went wrong. Try again." even when the server had sent back
something specific and useful — most importantly
`ai-quota.server.ts`'s real "Daily CHAT limit reached (60/day). Try
again tomorrow." A learner who'd simply used up today's AI quota saw
the exact same message as an actual crash. Both screens now surface
the server's own message when it sent one.

**App Store submission-readiness fixes**, from a 2026-09-28 audit: added
the `PrivacyInfo.xcprivacy` privacy manifest to both the app and widget
targets (missing entirely; Apple's mandatory since May 2024 for the
`NSUserDefaults` required-reason API this app uses) — verified green in
CI before landing. Removed stale "Link Hector Account" text from the
delete-account alert (dead since the Hector decouple, #189). Confirmed
live, not just in code, that Sign in with Apple's App ID capability
(`APPLE_ID_AUTH`) is actually enabled, and that all 4 Apple ID
revocation secrets are set in Vercel production — both had been sitting
as "not yet confirmed" for a while. Applied docs/BACKLOG.md sec 0.0y's
age-rating fix (`userGeneratedContent`/`messagingAndChat`/`socialMedia`/
`contests`, with the account owner's go-ahead) — confirmed live, though
the *displayed* `appStoreAgeRating` tier still shows 4+ and is expected
to only recompute at actual App Store submission time, not on every API
write (a real, if under-documented, quirk of Apple's API). The actual
App Store submission itself is still a deliberate, separate decision,
not yet made.

**Three small fixes** (#191): `complete-lesson` and `start-lesson-session`
were both missing `"es"` from their course schema, predating Spanish's
launch — the latter is the more serious half, since it issues the token
`complete-lesson` verifies, so a Spanish-course iOS lesson could never
even start a completion attempt. The GDPR export's `user_progress`
selection was widened past just `xp`: `cefr_level`, `league_tier` and
all three `placement_*` columns are also duplicated on
`language_progress` and frozen since the multi-course migration, so a
downloaded "your data" file was showing disagreeing values with no way
to tell which was real — now excludes all five. `podcast_playback` had
an RLS policy already permitting a user to delete their own listening
history, but the `GRANT` alongside it never listed `DELETE`; one-line
fix. Found but left alone: `mergeGuestProgress` writes into the same
frozen `user_progress.xp` column and has no course parameter at all —
a real latent bug, but dead code with no caller anywhere in the app.

**`complete-lesson` now re-grades every answer server-side** (closes
docs/BACKLOG.md §0.1-d #6, found by the 2026-09-26 red-team pass).
Previously the trust boundary only checked that a client-claimed
`missedQuestionIds` list named real questions in the lesson — it never
verified any answer was actually graded, so a forged client could report
a perfect score regardless of what it submitted. The request contract
changed on both platforms: the client now sends `answers: { questionId,
answer }[]`, one raw submission per real question, and the server
derives correctness itself against the real answer key (reusing
`grade-review`'s existing per-question grading, now shared via
`supabase/functions/_shared/`). Touches web (`sync.functions.ts`,
`lesson.$id.tsx`), the `complete-lesson` Edge Function, and iOS
(`ProgressSyncClient.swift`, `LessonPlayerView.swift`, the offline sync
queue). Full web suite green (153 files / 1,369 tests) and the Kit
verified locally (`swift test`, 410/410) — the iOS app-target half is
CI-only (SwiftData/SwiftUI need macOS). Also closed in the same pass:
the homepage's stale English-only copy (§0.1d), a podcast grants
cleanup migration, and `podcast-tool.ts` rejecting non-MP3 uploads by
magic bytes instead of silently mislabeling them.

**Hector decoupled from Alphonso Companion** (#189). The Pro AI tutor
moved off the separate Cloud Voice backend and account onto our own
backend and the main Supabase account: a new `/api/hector-respond` route
(NVIDIA reply + Deepgram audio, stateless, Pro-gated and fail-closed),
the iOS client repointed to it, and the whole cross-project bridge
deleted — the `hector_links` table, the link/shadow/revocation routes,
and the separate Hector sign-in UI. Net roughly -900 lines. This closes
the audits' one real P0: deleting an account now removes all Hector data
by construction, because there is no separate account and nothing is
persisted, and the privacy policy drops its "separate system" caveat.
Also: leaked-password protection (HaveIBeenPwned) was enabled for the
password-based web sign-in.

**Submission-readiness pass** (build 24, build 25, #183 and the
supporting CI). Two things only a person opening the app could catch,
both found by the account owner on a real device and neither visible to
any audit, test or CI job: three "distinct" screenshots that were the
same screen with a different clock (the capture pipeline was leaving a
sheet open and re-photographing it -- fixed so navigation is verified,
not assumed), and the Hector paywall rendering a raw RevenueCat SDK
error to users (#183 -- debug instrumentation from 2026-09-23 whose own
comment said to remove it once diagnosed; it was). Also: the screenshot
pipeline's demo-account email moved off a public workflow input onto a
secret, the seed marks placement as taken so a seeded account is a
coherent established learner rather than one dropped onto the placement
gate, a read-only check confirms RevenueCat's current offering contains
the exact product id the App Store subscription must match, and
`/accessibility` and `/support` pages were added for the App Store
Connect URLs they require.

**Accessibility, from nothing to four features** (#179, #180, #181,
#182). App Store Connect's Accessibility section had to be answered
**No** on every count: text locked at fixed sizes across 219 call sites,
VoiceOver labelling in 6 of 49 files, no reduced-motion handling, and a
dark theme that `RootView` overrode with `.preferredColorScheme` so the
system setting did nothing. Dynamic Type now scales at the single
`AlphonsoFont` chokepoint, every theme has a computed dark variant and
follows the system, correct/incorrect state is announced to VoiceOver
(it was previously never exposed at all), and every animation site
honours Reduce Motion. Still unverified by use -- nothing in the build
environment runs a simulator -- so the App Store answers stay No until
someone completes a lesson with VoiceOver on at the largest text size.

**Let people rename themselves and create a team** (#178). Leaderboards
published whatever Google supplied, usually a real name, with no way to
change it on iOS. Teams could be joined and never created. Both closed
-- and building the second surfaced a latent hole: `create_team` is the
first path that can produce a _private_ team, and `teams`' blanket
`SELECT USING (true)` would have let any authenticated user read its
`join_code`. Fixed with column-level grants, since RLS is row-level.

**The iOS app caught up with the web app** (#169, #172/#175, #174).
The Learn tab had lost its CEFR bands and was one endless scroll; the
placement exam existed only on the web, so a new iOS user was assigned a
default level and never asked. Both closed, the placement port verified
against `scorePlacement`'s actual rules rather than self-consistency --
pass at two of three, break at the first failure, place into the band
after the last passed, cap at C1. `/support` was a 404 while every other
legal page resolved, and App Store Connect requires it.

**Screenshot automation, and a test hook that ran nowhere** (#171). The
UI-test pipeline drove a signed-out app for several runs: the CI step's
shell environment never reached the simulator-hosted xctest process, so
the bootstrap never fired and the screenshots went to the simulator's
own sandbox. Fixed with a scheme-level Test-action variable. The hook
itself is `#if DEBUG` and cannot ship in Release.

**A PR with no CI at all** (#172 -> #175). GitHub silently withheld every
Actions run because the stale branch appeared to modify
`.github/workflows/`. No red X, no queued job -- just absence, which
reads as "unchecked" rather than "unverified". Two compile errors rode
in behind it. Worth knowing as a failure mode: with no branch
protection, a PR that has never run is indistinguishable at a glance
from one that passed.

**Hector re-parenting, and the defect the fix introduced** (#157, #159,
#160, #163). Phase 0 linked each account to its separate Cloud Voice
account so deletion can revoke it; Phase 1 added a server-side Pro gate
that fails closed on every "we could not tell". Phase 0 also shipped an
endpoint that accepted a Cloud Voice user id as a client-supplied claim
— anyone who knew a victim's id could plant it and later revoke their
Hector. #163 made the server derive that id from a verified token
instead, mirroring `/api/apple-link`. Phase 2 remains open.

**The Practice tab was broken by a stale base URL, not a stale token**
(#170). `AppConfig.apiBaseURL` still pointed at the old Vercel alias,
which now 308-redirects cross-origin — and URLSession drops
`Authorization` across an origin change, so every authenticated call
arrived anonymous. Session token refresh (#168) landed alongside it and
is a real fix for a real bug; it just wasn't this one.

**Signup email was broken in two ways only an inbox could see** (2026-09-26).
`site_url` was still `http://localhost:3000`, so every signup mail's
fallback link was dead, and the code was eight digits while the app asked
for six. Found by receiving the mail, not by reading the code; fixed and
re-verified the same way.

**CI guards that could not fail** (#161, #162). A sweep found that
`deploy-supabase` didn't depend on the only job validating the Edge
Function code it deploys, and that `main` has no branch protection at all
— every check in this repo is advisory. The GDPR export also silently
omitted the account's own email address.

**App Store compliance: the blockers an external audit found, closed in a
day** (#144–#151). An audit of the public repo flagged ten P0s. Every
claim in it was verified against the code before acting — all held, and
the Hector finding was worse than described.

**Sign in with Apple** (#146), mandatory under Guideline 4.8 once an app
offers Google. Built as a sibling to the Google presenter rather than a
shared abstraction, since Apple's is a native controller and Google's is
a web session. The nonce is the detail that matters: SHA-256 hash to
Apple, **raw** string to GoTrue — reversed, it still authenticates and is
a replay hole. The entitlement went to **three** files, because
`project.yml`'s generated one is not what either build config signs
with; adding it only to the obvious place compiles and fails at runtime.

**Apple token revocation** (#149). Apple requires revoking the grant on
account deletion. Server-side, because the `client_secret` is an ES256
JWT signed with the team's `.p8` and that key cannot ship in a binary.
We store the **refresh token**, not the authorization code, which is
single-use and does not survive app relaunch. **Deletion never fails on
it** — a user's right to delete their account cannot depend on Apple
being reachable.

**Native account deletion and data export** (#147), calling the _same_
server functions the web uses rather than a second implementation.
Apple requires deletion to be initiated in the app; linking out to a web
profile is what gets rejected.

**AI data disclosure** (#144), gating all four AI entry points through
one shared modifier — not four copies, because four copies is how one
gets missed and the missed one ships.

**Block and report** (#150). Apple's UGC rules require both once an app
carries social features. **The table was the easy half:** a block is
enforced at seven paths — friends, activity, leaderboards, duel
matchmaking, duel creation, invites and nudges — because a block that
stores a row and still shows the user on a leaderboard is a guard that
cannot act.

**Paywall pricing** (#148). A hard-coded "$9.99/month" sat next to a
button rendering `localizedPriceString`, so every non-US storefront
disagreed with itself. StoreKit is now the only source of price and
period.

**Legal pages** (#145, #151). Contact addresses were still
a pre-rebrand contact address — leftovers on pages the product is
legally held to — **and a test was pinning the wrong one**, so the guard
protected the stale branding. The privacy policy now discloses that
**Hector is a second account in a separate Supabase project that
deleting the main account does not remove**, and names Deepgram and
NVIDIA as processors. Four new assertions guard all of it.

**Also fixed: new-user signup was broken.** The app asked for a 6-digit
code Supabase never sends to a first-time address — it sends the
Confirm-signup template, which shipped without `{{ .Token }}`. A 2026-09-21
fix had patched only the magic-link template and was "confirmed working"
by a test run from an account that already existed. Both templates now
render from one shared constant. Found on a clean simulator by signing
up as a genuinely new user — the one thing nobody with the app already
installed can do.

**Podcast admin subsystem, and offline download** (#140, which carried
#136). A second TanStack Start build from the same repo —
`vite.admin.config.ts` sets `srcDirectory: "admin"` — so no admin route
can reach the learner bundle, checked in both directions by a test,
because losing that override silently turns the admin app into a copy of
the learner app and is invisible in review. **Code-complete and
deliberately undeployed**: it needs a second Vercel project and a
hand-inserted first admin row, and episode uploads continue through
`scripts/podcast-tool.ts` until then.

Authorization is `admin_users` — **RLS enabled with zero policies** plus
`REVOKE ALL FROM anon, authenticated`, so only `service_role` can read
it. The first row is inserted by hand because every self-bootstrapping
admin mechanism is an authentication bypass waiting for a
misconfiguration. `requireAdmin` throws a message **identical** to an
ordinary auth failure; the achievable property is "a non-admin cannot be
distinguished from a bad token", not "reveals nothing", since endpoint
existence still leaks through HTTP status.

Review caught a Critical before it shipped. **"Replace audio" signed an
upload URL at the live object** with upsert, so the browser overwrote
published audio _before_ the server sniffed it — and on a sniff failure
the server then deleted it. One mislabelled file would have 404'd every
learner on a published episode, with no bucket versioning and no backup,
leaving the row `published=true` pointing at nothing. Fixed with a
staging key promoted only on success, holding the same invariant the iOS
cache already does: **a file at the final path always means a finished,
verified object.**

It also corrected a claim rather than defending it: the `admin_users`
RLS test was documented as running in CI and **ran nowhere**, because
`bun run test` executes in a job that sets no Supabase env. It now runs
in `deploy-supabase` with `ADMIN_RLS_TEST_REQUIRED=1` so it fails rather
than skips — post-merge on main, not on the PR.

**Spanish reaches question-type parity** (#134, #137, #138, #139),
closing the audit's step 7 and making it the first time all three
courses have carried the same set. Spanish gains `translate`,
`listening` and `speak` — 375 questions, 15 packs — taking it to **583
lessons / 2,915 questions**. `speak` is backed by `spoken-answer-es.ts`
across TypeScript, Deno and Swift with mirrored, mutation-tested
vectors and a CI step, and wiring `es` through every grading call site
exposed a real gap: `grade-review/index.ts`'s schema did not permit
`"es"` at all. Every speak line was round-tripped through the real
normaliser before shipping.

Spanish needed no generator change — `bank-engine.ts` had learned all
five pack kinds during French's phase 2, which was the point of putting
that work in the shared engine rather than a French-only file, and PR 1
verified it against real Spanish content rather than inferring it from
French's passing tests.

The three content PRs all appended to the same five arrays, and
reconciling them is where the interesting failure lived: two locations
had **independently made the identical edit by the same delta from the
same base**, so git saw "same change on both sides" and kept one `+5`
instead of summing. No conflict marker, clean type-check, wrong answer.
Caught by recomputing every count from the merged content rather than
trusting the arithmetic. Resolving those conflicts as text also
destroyed content twice in review — once eating an object boundary so
125 questions vanished while the file still type-checked, once
mojibaking every accented character — so the merges were rebuilt
structurally and verified on four independent axes.

**Spanish content audit — 57 duplicate prompts to 0, and the 95% nobody
had measured** (#122, #127, #130, #132). Spanish had no
`.audit-baseline/spanish-ids.json` at all, so an inserted line would have
silently repointed real learners' review items with nothing to catch it;
that baseline exists now. Of the 57 cross-pack duplicates the newly-gated
check surfaced, **40 were true repeats** and **17 were contradictory** —
the same prompt with different correct answers, which marks a correct
learner wrong: `"nurse"` accepted `enfermero` in one pack and `enfermera`
in another, and `yo ___ (hacer) mi tarea.` wanted `hago` in one and
`he hecho` in another with no tense cue in the prompt to choose between
them. All fixed by 1:1 in-place replacement, so no question id moved.

Two decisions were recorded rather than left implicit. **Variety: Latin
American** — measured, not preferred: `vosotros` and `vos` each appear
**zero** times across the existing 2,540 questions, so anything else
would have introduced the first Spain/Latin-America split into shipped
content. **Short packs: accepted and documented, not filled** — 83 of 130
packs carry fewer than 25 lines, and filling them means authoring ~710
unreviewed lines under audit cover.

And a measurement worth more than a fix: **95.0% of resolvable distractors
in Spanish verb-conjugation drills come from a different verb** (1,611 of
1,695), so `Yo ___ (hablar) español.` is answerable by matching the stem
rather than knowing the conjugation. **This is not a ranking defect** — a
conjugation pack holds one form each of several different verbs, so the
pool contains almost no same-verb alternatives to rank, and porting
`orderDistractorCandidates` would look like a fix and change nothing.
Closing it is structural, and separately scoped.

**Podcast library gets transcripts, search, and three guards** (#114,
#118, #119, #120, #123, #125, #126, #129). Episode 1 ("Ordering Coffee",
English A1, 2:52) is published — the first real audio behind the Listen
tab. **Phase 2a adds transcripts on web and iOS**, an accessibility
obligation rather than a feature: the players carry no captions, so
without text on screen an episode is unavailable to deaf and
hard-of-hearing learners. `--transcript` **rejects markup**, because a
TTS script is not a transcript — episode 1's script carries ElevenLabs
SSML that would otherwise have rendered to exactly those readers. Flat
search escapes both LIKE wildcards and PostgREST `or=()` syntax, each
mutation-tested separately, since both return plausible results for the
wrong query. `podcast-tool` stopped silently dry-running on a mistyped
`--confirm`; `validate` exits non-zero when it reports problems instead
of printing `[ERROR]` lines and returning 0; `music-metadata` is imported
lazily so commands that never read audio no longer die at import; and the
iOS mini bar docks inside each tab rather than on the `TabView`, which
had left it overlapping the tab bar on device.

**The admin app is live** at `admin.alphonsoecosystem.app` (since #702 the admin address is `admin.learnwithalphonso.com`; the old host still works), on its own
Vercel project built with `bun run build:admin`. Vercel Auth stays at
`all_except_custom_domains`, which means the `*.vercel.app` URLs answer
with an SSO redirect before the app loads and only the custom domain
reaches it -- so the custom domain is the only place a "non-admin is
refused" check exercises the allowlist rather than Vercel. The
service-role and publishable keys are scoped to production only, so
previews build but cannot reach Supabase; a preview URL of a
service-role-holding app is a liability rather than a convenience.

**Four follow-ups from the branch review.** No admin write reports a
success it did not have: a PostgREST update or delete against a vanished
id succeeds with zero rows touched, and every mutation returned
`{ ok: true }` for it, so deleting an already-deleted folder was reported
as done -- this repo's recurring defect in its plainest form. The folder
move refusal now **names the cycle** (`findCycle` always returned the
path and the caller discarded it), and a **parent picker** finally makes
that move reachable: it was gated, counted and tested but callable from
nowhere, so the cycle guard protected nothing a person could do. Two CI
comments were corrected rather than left to mislead -- `admin-build`
catches a _missing_ route tree, not a stale one, and the allowlist RLS
check runs in `deploy-supabase`, which is `push && ref == main`, so it
fires **post-merge, not on the PR**: a regression alarm, not a merge gate.

**A podcast admin app, separately deployed** (Phase 4). The account
owner can now manage the library from a browser instead of a terminal:
folders, episode metadata, audio upload, publish/unlist and transcripts.
It is a **second TanStack Start build from the same repo** pointed at
`admin/routes`, so no admin code reaches the learner bundle, and a test
checks that in both directions.

Access is an allowlist table with **RLS enabled and zero policies**, plus
a revoked grant, so only the service role can read it — an allowlist the
guarded app can read is one an attacker can enumerate. The first admin is
inserted by hand; there is deliberately no bootstrap endpoint. Every
admin server function lives in one file so a single test can enumerate
them and fail if any lacks the gate, and that test reads the source,
because TanStack does not expose its middleware chain at runtime.

Audio uploads go straight to Storage through a signed URL — a serverless
body is capped near 4.5 MB and base64 inflates by a third, so an ordinary
3 MB episode would have failed at the platform — and the server then
verifies the stored object by **signature rather than extension**,
deleting it when it is not audio. Validation reuses the CLI's tested
functions throughout, so the two publishing paths cannot drift.

Two defects found by mutation rather than by reading: a sniff test that
passed with its guard removed (`bytes(0xff)` returns null either way),
and the plan's assumption that `normalizeTranscript` returns null for
markup when it actually throws — a handler built on that would have saved
an empty transcript and reported success.

**Offline download for podcasts on iOS** (#133, #136). Listening happens
on trains and planes, which is where the Listen tab previously stopped
working. Downloaded episodes live in **Application Support** rather than
Caches (the system purges Caches; a deliberate download should not
evaporate) and are excluded from iCloud backup. Staging name → byte-count
verification → atomic move → _then_ the database row, so a file at the
final path always means a finished download; launch reconciles both
directions, since being killed mid-transfer is ordinary on iOS.

**Nothing is ever deleted automatically** — exceeding the budget names
what could be removed and waits. The first design evicted automatically
while exempting explicit downloads, and with automatic downloading out of
scope every download is explicit, so that policy could never have run.
The budget is injectable at every level for the same reason the old one
was unreachable: at the 500 MB default, a library this small can never
reach the refusal path, and a guard that cannot execute is the defect,
not the test. Republish detection rides on Supabase's `ETag`, probed and
confirmed to be the **MD5 of the object's content** and stable through
Cloudflare — so it needed no migration. Offline browsing is flat and
title-ordered rather than the folder tree, and "offline with nothing
downloaded" is its own state.

Every rule lives in the Kit and none in the app target, because
`ios-swift-tests` covers the Kit and nothing covers the app target;
`ios-app-build` compiles it and runs nothing. **The app-target half is
compile-checked only** and carries seven device checks in #136, plus two
still outstanding from earlier phases.

**`maxWorkers` pinned in `vitest.config.ts`** (#116). A starved run had
been printing `124 passed (124)` beside `Errors 6 errors` — six files
that never executed, next to a line that reads as success. Three sessions
lost time to it in a single day. Suite is now **137 files / 1,189 tests**.
The pin fixed CPU contention and cannot fix memory: a starved run on this
machine can still fake a _named_ test failure.

**French reaches question-type parity with English** (#115). `speak`
joins `listening` and `translate`, backed by `spoken-answer-fr.ts` ported
across TypeScript, Deno and Swift with mirrored vectors and a CI step, and
5 packs authored against the real normaliser. French: 115 packs, 575
lessons, 2,875 questions, six question types. The generator work landed in
`bank-engine.ts` rather than a French-only file, so **Spanish inherits all
five pack kinds for free**.

**Placement exam stops reusing lesson questions** (#128) — the exam decides which
band a learner starts in, and **25 of English's 60 placement questions were also
lesson questions**, so anyone who had met one was scored on recall of that item
rather than on level. The error only ran upward, and a learner placed a band too
high starts on content they cannot do. All ten listening questions were the worst
of it: their sentences were lifted verbatim from the course's own listening packs
when the exam learned that question type. French was clean; Spanish had 2.

No existing check could see this, structurally: one suite compares lesson
questions with each other and never reads the placement pool, the other compares
placement questions with each other and never reads the banks.
`placement-lesson-overlap.test.ts` now covers that pair, gated at zero for all
three courses, plus a repeats-within-one-pool check (the pool is sampled three per
band, so the same content in two bands can be drawn twice in one sitting). All 27
questions were re-authored on the placement side, keeping band and construct —
placement ids are not review keys, so no learner's saved review state was touched.

**English content quality — 8 repeated questions removed, and the check that
found them stops whispering** (#121) — `curriculum-consistency.test.ts` looks for
the same sentence appearing in two packs, which a learner experiences as a
repeat. For English and Spanish it was report-only and printed via `console.log`,
which vitest intercepts: every run showed 46/46 passed and printed nothing while
holding 7 English and 57 Spanish findings. Two sessions independently recorded
that check as "already clean" on the strength of a quiet run.

The reported 7 was itself understated. A hand-written question's id is `q7`, so
the check's pack-id derivation produced `""` and collapsed every hand-written
question into one pseudo-pack, making duplicates _between_ hand-written units
invisible — that hid two more, including an identical question with an identical
answer in two units. A third bug rendered `listening` and `translate` answers as
`(undefined)`, so three real findings looked like reporting artifacts. All three
are fixed, and the check now asserts against a recorded per-course count
(`{ en: 0, fr: 0, es: 57 }`) so a new duplicate fails the run with the findings in
the message. English content: 8 duplicates fixed in place, no question id moved.
The two worst put an identical A1 task in the A2 translation pack.

**English content quality — a1p15's distractors stop crossing word classes**
(#117) — closes the content audit's one deferred defect. Multiple-choice
distractors are drawn from a pack's own answers and ranked by part of speech, but
tags are read from each answer's own cloze sentence and a "pair" pack line has
none. So a1p15 "Shapes & Sizes", which mixes shape nouns with size adjectives,
had no tags and no ranking: **23 of its 25 questions** offered a distractor from
the other class, and "is a perfect cube shape" offered [cube, huge, narrow,
average] — three of four size adjectives, answerable with no geometry. Now **0 of
25**, via 25 hand labels held in a per-pack override map. No pack data changed, so
no question id moved, and a1p15's 25 questions are the only ones in the course
whose choices changed.

The interesting part is what was tried first and withdrawn, because both looked
like the careful option. Reading each pair pack's prompt template as a
declaration of its answers' class ("Which verb goes with …?" cannot be answered
by a noun) is true but **inert** — ranking is relative within a pool, so a class
shared by every candidate expresses no preference — while its side effects were
real: 43 questions degraded across 11 packs, 0 improved. And that damage came
from assuming a dropped tag is a neutral abstention. It is not: `rank()` resolves
an untagged candidate to the answer's own class, so **dropping a tag promotes the
word**. Both were caught by whole-branch review, and the audit log records the
measurements.

**Podcast library Phase 1b — the iOS Listen client** — browse the folder tree, play an
episode, keep playing with the screen locked, and resume across devices. **This lifts the
Phase 0/1b release constraint**: Listen is no longer a placeholder.

`PodcastClient` is the first time the iOS app fetches _content_ from the server rather than
its bundle — `ContentStore` is explicitly "No network calls, no async" because curriculum
ships in the binary, which podcast content cannot do if the library is to grow without an
App Store release. Models, folder-tree logic, resume clamping and URL building are ported
into `LearnWithAlphonsoKit`, where they are actually tested; each port names its TypeScript
original and that file's tests so drift is visible in review.

Three decisions worth knowing:

- **Play events go through `record_podcast_play_event`**, never a direct insert. iOS was
  new code walking toward a hole just closed on web, and it would have failed silently
  inside a fire-and-forget call. Mutation-tested.
- **Resume uses optimistic concurrency on `updated_at`.** Guarding on position magnitude
  would reject a deliberate rewind; guarding on `now()` would accept the stale write it is
  meant to reject, since `now()` is evaluated when the write lands. Only observation
  recency separates them.
- **Interruptions are handled by type.** `.shouldResume` is honoured for a call, an alarm
  or Siri — never resuming would make a podcast silently die after a phone call — and
  suppressed only when one of the app's own mic screens took the session. The four
  recorders now mark `RecordingState`, read at interruption-_began_ because a recorder's
  `stop()` is itself what makes iOS send `.shouldResume`.

`UIBackgroundModes=audio` is new and App Store review-visible. The audio layer has no
automated coverage and cannot have any here, so it is device-verified or not at all.

**Podcast play events are written through a validating function** — `podcast_play_events`
shipped with a direct INSERT grant to `authenticated`, so any signed-in client could write
arbitrary `seconds_listened`, arbitrary `started_at`, and any episode id including
unpublished ones (foreign keys do not consult RLS). It is the one table Phase 2's XP and
SRS wiring is meant to trust, and Phase 1a was already live and accumulating rows, so this
bounds how much data of uncertain provenance exists rather than only protecting future
rows. Same shape as the gamification hardening in `20260920050000`. The web client moved
to the function in the same change — revoking the grant alone would have failed silently
inside a fire-and-forget call, stopping play recording with no error anywhere.

**Podcast library Phase 0 — iOS tab consolidation** — five tabs (**Learn · Listen ·
Practice · Hector · Profile**), down from seven. This fixed a live defect rather than
only making room for Listen: iPhone renders five tabs and collapses the rest into the
system "More" list, so Achievements was already buried, and League and Achievements were
both using `trophy.fill`.

League, Friends and Achievements moved behind a new `ProfileHubView`. They are presented
rather than pushed, because each owns its own `NavigationStack` (and two of them push
Teams/Season/Duels through it) — nesting stacks compiles cleanly and gives two navigation
bars on a real screen.

The review queue needed an entry point built, not moved. The Phase 1 spec had claimed
Learn already carried a due-count badge; that is true on web and was false on iOS, where
`ReviewQueueView` was instantiated in exactly one place — the tab bar. Learn now has a
review row (visible even at zero, so the queue is never unreachable) and a tab badge that
hides at zero. The badge rule lives in `LearnWithAlphonsoKit` so it is unit-tested; the
app target has no test coverage anywhere in this repo, only `xcodebuild` in CI.

**Listen shipped as a placeholder here and was filled by Phase 1b above, so the release constraint this entry originally carried is lifted.**

**Podcast/audio library, Phase 1a (web)** — a Listen tab: a folder tree of
short audio episodes, browsable at any depth through one splat route, with a
mini-player mounted in the app shell so playback survives navigation between
folders, and a per-user resume position that syncs across devices.

Four new tables (`podcast_folders`, `podcast_episodes`, `podcast_playback`,
`podcast_play_events`) plus a public-read `podcast-audio` Storage bucket — the
first binary-media subsystem in the app; everything before this was live
Deepgram TTS and stock-image URLs. Content is published by the account owner
via `scripts/podcast-tool.ts`, which takes either a recorded MP3 or a script it
has Deepgram speak, so the library grows without a deploy or an App Store
release.

Two things this work turned up elsewhere: the GDPR export list had to learn the
two new per-user tables (`account.functions.test.ts` caught it, which is exactly
the drift that test was added for), and mounting a component in `AppShell` that
statically imports server functions pulls the Supabase auth middleware into
every page's import graph — now imported lazily.

Live since the migration applied on merge (`deploy-supabase` ran green); the bucket
and its read-only policy are created by that same migration. iOS landed in Phase 1b
above; transcripts, questions, XP and SRS are Phase 2. Spec:
`docs/archive/2026-09/2026-09-24-podcast-library-phase1-design.md`.

V5 work runs as parallel isolated worktrees, one per feature, kicked off
from `docs/v5-kickoffs/` (gitignored). Three PRs merged 2026-09-24 in
one sitting (#84 → #83 → #85, in that order and for a reason — see
"Merge sequencing" below).

**Canopy theme (#83, iOS)** — a fourth, iOS-only theme (emerald/coral,
mascot-forward), now the default for installs/accounts with no saved
theme preference, rolled out across all ~17 already-styled screens.
Prompted by direct feedback that the original three themes read "too
much like a book and wordish", plus a real usage gap (mascot art was
bundled but barely used). Meadow/Studio Ink/Manuscript are unchanged.
`canopy` is a deliberate exception to the "themes stay in sync with the
web's `THEME_NAMES`" rule — it is in `AlphonsoThemeID` and the
`profiles.theme` CHECK constraint but absent from `THEME_NAMES`, since
web has no CSS for it; `resolveInitialTheme` already falls back to
`meadow` for unknown values, so web is unaffected. A subagent review
caught a Critical bug pre-merge: `profiles.theme`'s `NOT NULL DEFAULT
'meadow'` silently defeated the new default for every signed-in user,
fixed by a follow-up migration making the column nullable.

**English content quality (#84)** — plausible-distractor fix plus an
audit of all 534 English lessons. Adds `src/data/answer-pos.ts`
(part-of-speech data), `src/lib/distractor-affinity.ts`, an audit
baseline (`.audit-baseline/english-ids.json`) and scanning tooling
(`scripts/audit-scan.ts`, `snapshot-english-ids.ts`,
`gen-answer-pos.ts`), with ID-parity and distractor-quality tests.
Lesson _counts_ are unchanged — this changed question quality, not
structure.

**GDPR export fix + lint scope (#85)** — `exportMyData` had been
returning **incomplete** data. It listed 9 tables keyed by `user_id`
while the migrations define 18: the gamification (#64–67) and push
(#59) batches each added user-scoped tables that were never registered,
so every "download my data" file had been missing 9 tables since those
landed. It also missed `nudges`/`duels`, which are user-owned but keyed
by `sender_id`/`challenger_id`. **Account deletion was never affected** —
all of them cascade from `auth.users`. The one list became three
(`USER_ID_EXPORT_TABLES`, `OTHER_OWNED_EXPORT_TABLES`,
`USER_DELETE_TABLES`), because export and deletion genuinely need
different sets: deletion runs as the caller and only `device_tokens`
among the new tables grants DELETE to `authenticated`. Since this list
had now drifted four times, always silently, a test parses
`supabase/migrations/` and fails the build on drift.

Same PR scoped ESLint to the live tree: the nested worktree directories (full
checkouts of other branches, inside the repo) was never ignored,
so `eslint .` linted all 15 of them — 3,632 problems, of which 3,630
were other branches' code and 2 were real.

**Merge sequencing** — worth remembering, because the symptom was
misleading. #83 and #85 both showed `lint-and-typecheck` failing, which
looked like two broken PRs. Neither was: a pre-existing
`prettier/prettier` break in `scripts/upload-review-screenshot.ts`
(landed in `566b71c`) was failing CI on _every_ PR, and #84 happened to
contain the fix. Merging #84 first turned both others green with no
work. #83 and #85 both touched `ARCHITECTURE.md` but in different
sections, so they auto-merged with zero conflicts (verified by
`git merge-tree` dry-run before merging, rather than discovering it
mid-merge). #83/#84's branches were updated via `gh pr update-branch`
rather than a rebase force-push, since live sessions were still working
in those worktrees.

**Placement covers the new question types (#107)** — the exam now assesses
`listening` (10 questions, two per band) and `translate` (5, one per band)
alongside multiple choice. Before this it tested only multiple choice, then
placed learners into a course where roughly one question in eight is listening,
speaking or translation.

`speak` is left out on purpose: asking for microphone permission during
onboarding, where a denial makes the question unanswerable and the typing
fallback would assess writing while claiming to assess speaking, is a worse
trade than not asking. Argued in the plan so it can be overturned knowingly.

The shape change underneath is that `PlacementQuestion` became a union and
grading moved behind one helper that takes the submitted **text** — the exam
previously compared an option index, which only multiple choice can express.
`/api/grade-translation` also learned to resolve placement ids: that pool lives
outside the curriculum's question index, so without it every placement
translation would have 400ed, and since the client reads a 400 as "no verdict",
it would have failed silently and mis-placed people rather than erroring. Same
shape as the `consume_ai_quota` bug in phase 4 — a refusal read as an absent
opinion.

Two testing notes came out of it and are now in AGENTS.md, because two other
sessions write React tests against controlled inputs: `user.type` can leave
only the last character in a controlled field (it read as "grading is broken"
and cost three wrong hypotheses about the scoring rules), and running two
vitest or two build processes at once produces failures that look exactly like
real regressions.

**Free-form translation question type (#107)** — a sixth question type,
`translate`: the learner is shown an idea to express ("Ask someone their name")
and writes it in English themselves. 125 questions across all five CEFR bands
(one pack each), taking English to 609 lessons / 3,096 questions.

Grading is hybrid and local-first. A curated list of acceptable wordings settles
most answers for free and works offline; only what it rejects is put to an AI
grader (NVIDIA NIM), which can upgrade a local miss but never the reverse. The
web paths resolve the model through `resolveNvidiaChatModel`; the Edge Function
cannot import from `src/`, so it mirrors that constant — and is now listed
alongside the other hardcodes in `nvidia-chat-model.server.ts`'s doc comment,
which exists because four of them broke at once when NVIDIA retired a model. The AI verdict is never written back
into the content — what counts as correct stays a content decision rather than a
side effect of someone's answer.

The design decision that shaped everything else: **a translate answer is graded
in three places**, and they have to agree. `/api/grade-translation` serves the
lesson player, `gradeReview` serves web review, and the `grade-review` Edge
Function serves iOS review. Putting the AI half in only one of them would
recreate the bug the speaking type was already bitten by — a wording accepted on
screen and re-derived by string comparison in the scheduler, so the learner
reads "Still got it" on an item that was just lapsed. The review players now
**display the verdict from the call that scheduled the item** instead of
grading a second time, which is what makes that disagreement impossible rather
than merely unlikely. An independent review caught the first attempt getting
this exactly wrong on iOS — displaying `/api/grade-translation`'s answer while
`grade-review` independently decided the schedule.

Two rules the whole feature rests on:

- **`null` is not `false`.** Vendor down, key missing, quota spent, model
  replying in prose — all mean "no opinion", and the local verdict stands. A
  learner is never marked wrong because a vendor was unavailable.
- **Offline still grades.** The acceptable wordings are bundled content, so a
  translation resolves with no network — stricter, but resolvable. The spec had
  said to skip speaking and translation questions when offline; that would break
  `deriveLessonCompletion`'s count check, which is how a learner finishes a
  lesson and silently receives no XP, no streak and no unlock.

Also in this phase: the deploy pipeline was repaired (see above), CI's
never-executed curriculum-seed step was switched from `bunx tsx` to `bun` so its
first real run is not also the first test of its command, and AGENTS.md stopped
claiming three-course parity — English is now 609 lessons to French's 500 and
Spanish's 508, with three English-only question types.

**Deploy pipeline repair (2026-09-24)** — `supabase db push` started failing on
every push to `main` (the `#93` and `#94` merges both show it), with "Remote
migration versions not found in local migrations directory". Cause: the
speaking migration was applied to the live project through the Supabase
management API rather than by the CLI, which recorded it in
`supabase_migrations.schema_migrations` under a generated version
(`20260924081755`) that no local filename matched. The local file has been
renamed to that version, which is what `supabase migration repair` would have
achieved from the other direction.

Worth knowing because of what else that job does: it is the step that deploys
the Edge Functions. While it was red, **no function redeployed** — so a
`grade-review` change merged during that window was live in the repo and not on
the server.

**Speaking practice question type (#107)** — a fifth question type, `speak`:
the learner is shown a phrase, records themselves saying it, and the
speech-to-text transcript is graded. 125 questions across all five CEFR bands
(one pack each), taking English to 584 lessons / 2,971 questions.

Grading a transcript strictly does not work: the same utterance comes back
spelled differently run to run ("She's a doctor", "she is a doctor", "shes a
doctor", "um, she's a doctor"). `src/lib/spoken-answer.ts` normalises
contractions, apostrophe-less spellings, fillers and punctuation and then
compares exactly — deliberately **not** edit distance, since a threshold loose
enough to forgive "she's"/"she is" also accepts "he is a driver" for "she is a
doctor".

The rule lives in `deriveAnswerCorrectness`, not in the players, because
`grade-review` re-derives correctness server-side; a client-only rule would show
"Still got it" and lapse the item anyway. It therefore exists in three
hand-kept copies (TypeScript, the Deno mirror, `SpokenAnswer.swift`) with the
same vectors in all three test suites.

Three things found while building it that tests could not have caught on their
own:

- Deepgram is called with `smart_format=true`, which returns spoken numbers as
  **numerals**. "The bus leaves at nine" transcribes as "…at 9", so a learner
  saying it perfectly was marked wrong — and that phrase was already in the
  authored A1 pack. Number words now collapse onto digits in all three copies.
- Nothing captured must never be graded. A denied microphone, a too-short clip
  and silence all reach the player looking identical to a wrong answer, so the
  capture layer reports **only** a real non-empty transcript and every failure
  path surfaces an error instead. Otherwise the learner loses a heart for a
  microphone problem.
- Where speech cannot be captured, the control degrades to typing the phrase —
  driven by actual failure, not only by feature detection. A denied microphone,
  a dead network, a failing `/api/stt`, silence, and (on iOS) being offline all
  reach it. A question the learner cannot answer is a lesson they cannot
  complete, which means no XP, no streak and no unlock, with nothing on screen
  explaining why.

Also: the capture flow was extracted from the conversation route into
`use-speech-capture.ts` rather than copied, both web players now grade through
`deriveAnswerCorrectness` instead of their own inline copies of the rule, and
`20260924081755_v5_speaking_question_type.sql` adds a **fourth** allowed row
shape to `question_shape_matches_type` (answer text, no choices, no bank, no
answer index) — without it every speaking row would be rejected.

**Listening comprehension question type (#88)** — a fourth question type
(`mc`/`fill`/`reorder`/`listening`), replacing the hidden `audioText`-on-`mc`
format that only 3 questions used. 125 questions across all five CEFR bands
(one pack each), taking English to 559 lessons / 2,846 questions.

Its `answer` is the correct choice's **text**, not an index like `mc`'s. That
was chosen on evidence — a probe of both shapes against `tsc` gave 14 errors
across 6 files for an index versus 8 across 4 for text — and it means **no
grading code changed on either platform**, since `srs.ts` and both web players
already compare `answer.trim()` for non-`mc` types.

Two things it forced that were not obvious up front. A new question type has to
be wired into _both_ players on _both_ platforms plus three Kit switches — six
exhaustive switches on iOS, including `ReviewQueueView.swift`, a second iOS
player; a type handled only in the lesson player renders a blank card in spaced
review (silently on web, as a compile error on iOS). And it needed a migration:
`questions.question_shape_matches_type` allowed exactly two row shapes, and
listening is a third (`choices` like mc, `answer_text` like fill), so every row
would have been rejected — `20260924010000_v5_listening_question_type.sql`,
following the same widening done for `reorder`.

iOS `Question` decoding was made lenient (an unknown `type` decoding to a
filtered `.unsupported` case) and then **reverted to throwing** before the PR
landed — this entry described the wrong end state until 2026-09-24. Skipping an
unknown question leaves the lesson with fewer questions than the server's copy,
and `deriveLessonCompletion` throws on that mismatch, so the learner would have
finished the lesson and silently received no XP, no streak credit and no error.
Content ships inside the same binary and CI fails the build if the exported JSON
drifts from source, so the version skew leniency was protecting against cannot
happen yet.

## V4 — Spanish course, remote push, placement, campaigns, content tooling, widget, deeper gamification (2026-09-21 – in progress)

Batch of independent V4 candidates from `docs/v4-kickoffs/00-INDEX.md`,
each its own worktree/branch/PR with real CI verification before merge
(PR #59 for the first five; V4 #7's four sub-plans below merged
separately, PRs #64-#67).

**Spanish course (#1)** — third course, full parity with English/French:
130 packs, 508 lessons, same CEFR A1-C1 structure via the existing
bank-engine pipeline. `Course` type widened to `"en" | "fr" | "es"`
across all ~22 call sites (web + iOS).

**Real push notifications (#2)** — see `send-push` Edge Function in
`ARCHITECTURE.md`. Upgrades nudge-a-friend and leaderboard-overtake from
polling/in-app-toast to real APNs push. Built end-to-end but gated on a
human-created APNs Auth Key (an interactive Apple Developer portal
action no agent can perform) — no-ops gracefully until that key and its
four secrets are set, same precedent as `REVENUECAT_API_KEY`.

**Placement test / smarter onboarding (#3)**, **multi-turn conversation
campaigns (#4)**, **content authoring tooling (#5)** — done, no
blockers; see `docs/BACKLOG.md` §1 for what each actually shipped.

**iOS widget (#6)** — home-screen streak widget (not a Live Activity —
scoped down from the index's either/or framing), signed and shipped in
TestFlight build 8. Needed a real App Group + second provisioning
profile, extending `ios-release.yml`'s manual-signing pipeline (see
that workflow's own comments) — the same signing-cert saga V4's
handoff doc flagged as "fully resolved" for the main app target turned
out to need a second round for the widget extension target.

**Deeper gamification (#7)** — three systems (a fourth, themed content
events, explicitly deferred — see
`docs/archive/2026-09/2026-09-22-deeper-gamification-design.md`'s
own "Deferred" section for whoever picks it up):

- _Teams_ — persistent groups (invite code, public discovery,
  auto-assign, 7-day switch lock), weekly-XP-sum leaderboard, a lazy-
  resolved weekly win bonus (+100 XP to last week's #1 team, no cron).
- _Challenges_ — fixed weekly solo goals (6 DB-seeded templates, same
  pattern as `achievements`) plus open/stranger duel matchmaking
  (`join_open_duel_queue`, `FOR UPDATE SKIP LOCKED`). Also shipped the
  first duel UI on either platform (web `/duels`, iOS `DuelsView`) —
  the `duels` table and its RPCs existed since V3 but nothing had ever
  surfaced them, an unplanned-but-approved scope addition. Along the
  way, fixed a real bug live since the V4 #1 Spanish launch: `duels`'
  `course` CHECK constraint only allowed `('en','fr')`.
- _Season ladder_ — Duolingo-style weekly promotion/demotion cohorts
  (~30 members, 5 divisions, `floor(size/3)` promote / `floor(size/6)`
  demote), distinct from the permanent `league_tier` badge. The one
  system complex enough to be an Edge Function (`get-season-status`)
  rather than a PL/pgSQL RPC — its ranking/promotion math is pure,
  unit-tested TypeScript.

All four V4 #7 migrations/Edge Function merged to `main` in dependency
order (`weekly_xp` shared helper first, since Teams' and Season
Ladder's migrations both call it) — see `ARCHITECTURE.md`'s database
table for the new schema and `docs/BACKLOG.md` §1 item 7 for the merge
history, including which PRs needed a real rebase (not just a
fast-forward) against an already-merged sibling.

**iOS design system** — not one of the original V4 kickoff candidates;
prompted directly by the user opening the TestFlight build and finding
it had essentially no visual design (stock SwiftUI throughout, zero
design-system files, `Assets.xcassets` with only the app icon). Ports
the web app's default Meadow theme (`src/styles.css`) to a real SwiftUI
design system (`ios/LearnWithAlphonso/Sources/DesignSystem/` — color/
spacing/radius tokens computed from the CSS's oklch values, Fraunces/
Geist bundled as variable fonts and resolved via CoreText, the
`.hard-shadow` pressed-button effect) and applies it to every screen,
including Season/Teams/Duels once that work merged (see `ARCHITECTURE.md`'s
"Native iOS app" section for the full breakdown). Meadow only — no
in-app theme switcher, dark mode, or the CSS grain-texture effect, all
deliberately deferred. Built in its own worktree/branch off `main`
throughout to stay clear of V4 #7's concurrent work; `ios-app-build` CI
green on every commit, including a real bug it caught (see
`ARCHITECTURE.md`'s "Known rough edges" for the `Section`/`header:`
brace-nesting gotcha that caused it).

**iOS theme system + real-device bug fixes** — direct follow-up once
the user actually tested the design-system build on their phone via
TestFlight. Found two things: (1) almost every screen was near-illegible
— white text on a light background — because the device was in system
Dark Mode and the app's fixed-light palette didn't account for that;
(2) the sign-in screen had a real layout bug (a `Divider()` in an
`HStack` stretching to fill the screen) and looked sparse. Root-cause
fix for (1): the design system became a real _theme system_ (Meadow +
the web's other two themes, Studio Ink and Manuscript, all three now on
iOS) with `.preferredColorScheme` pinned to whichever theme is active,
so system-styled chrome resolves colors against the theme's own
light-or-dark-ness instead of the device's setting — this is also what
makes Studio Ink (legitimately dark by design) render correctly, not
just a Dark Mode workaround. New in-app theme picker (`SettingsView.swift`,
the app's first settings screen) syncs the choice to `profiles.theme`
in the background, round-tripping with the web app's own theme picker
on the same account. Sign-in screen got a real visual pass, not just
the bug fix. See `ARCHITECTURE.md`'s "Native iOS app" and "Known rough
edges" sections for the full breakdown.

**iOS liveliness pass + mascots** — two more rounds of direct real-device
feedback. First: the course-language picker showed only a single
truncated letter per option ("E/F/E" — English and Español
indistinguishable), and the app "didn't feel alive" — fixed with a
compact flag-based `CoursePicker`, a new `StatusHeaderView` (streak/
hearts/XP/league tier, with a continuously pulsing flame) on the Learn
tab, a gradient primary button instead of flat fill, and staggered
spring-entrance on lesson/leaderboard rows as they scroll into view.
Second: the user pointed out the app has two named personas — Alphonso
(its own namesake/host) and Hector (the Pro AI tutor) — with zero visual
form anywhere, and generated real character portraits for both
(user-provided, not AI-generated by this session — Higgsfield was out of
credits). Alphonso now shows up for wrong-answer help in the Lesson
Player and Review Queue (a portrait + explanation card sliding in on a
wrong answer) and greets the user on the sign-in screen; Hector has his
own portrait on his sign-in step and a small avatar beside his chat
bubbles. Alphonso does wrong-answer help rather than Hector deliberately
— Hector is Pro-gated ($9.99/mo), and giving him away for free in the
ordinary lesson flow would undercut the subscription. See
`ARCHITECTURE.md`'s "Native iOS app" section for the full breakdown.

**`AlphonsoTipCard` speech-bubble redesign** — same-day follow-up: the
user sent a mockup wanting Alphonso bigger and speaking through a real
speech bubble rather than the small circular-avatar card, explicitly
asking for one version, not both. New `SpeechBubbleShape`, a larger
88×112pt portrait, kept deliberately in-flow (not an overlay) so it
can never cover the Check/Continue button the way the user's own
reference mockup did. Merged PR #72 — real CI caught a genuine bug
before merge: `SpeechBubbleShape` needed `InsettableShape` conformance
(not just `Shape`) for `.strokeBorder` to compile.

**Course picker still unreadable — root-cause fix** — real device
screenshot on build 12 showed item 13's flag+2-letter-code fix wasn't
enough: `.pickerStyle(.segmented)` itself is too narrow a control for a
`.topBarLeading` slot competing with a large `navigationTitle`, so
segments still clipped to unreadable slivers. Switched to
`.pickerStyle(.menu)` — a menu picker only ever renders one selection +
a chevron, so it always has room regardless of screen size. Merged
PR #73, no conflict with PR #72 despite both touching
`AlphonsoComponents.swift`/`ARCHITECTURE.md`. This is the third
consecutive iOS UI PR where CI-green and looks-right-on-device
diverged at least once (see `docs/BACKLOG.md` items 11/13/15).

**SM-2 audit + lapse-interval fix** — a read-only audit of
`src/lib/srs.ts` (prompted by "can these deferred items be tackled?")
found the post-lapse interval formula's third branch was dead code:
`RETIRE_AFTER_REPETITIONS=4` caps live repetitions at 3, so
`floor(repetitions * 0.5)` can only ever be 0 or 1, meaning every lapse
collapsed to the same fixed 1-or-3-day interval regardless of how much
progress the item had earned — defeating the "halving, not zeroing"
softening the code's own comments already described. Fixed: interval
now scales proportionally off the item's real prior interval (a
40-day item and a 3-day item both halve to the same repetitions
bucket, but now land on 20 days vs. 2 days, not the same fixed step).
No telemetry exists to check lapse/retention rates against real usage
— flagged as a gap, not fixed. Merged PR #74.

**Content-generator case-bug fix + automated consistency scan** — a
new `src/data/curriculum-consistency.test.ts` (CI-enforced going
forward) scans all 3 course content banks for structural bugs
(duplicate ids, out-of-range answers, duplicate MC choices, fill
answers missing from their own bank, orphaned vocab-image keys). On
its first run it found 5 real questions across all 3 languages with
duplicate-looking answer choices (e.g. English "may"/"May", French
"est"/"Est") — traced to `pickDistractors` (duplicated in both
`lesson-bank.ts` and `bank-engine.ts`) deduping candidates
case-_sensitively_, so a cloze pack reusing the same word as the
correct answer for two differently-capitalized lines could surface
both casings as separate choices. One logic fix in both duplicated
copies, not 5 content edits, since content regenerates from packs on
every load. Merged PR #75.

**Generative sentence-template content (pilot, English-only)** — new
`generate` subcommand on `scripts/pack-tool.ts`: an LLM proposes
candidate vocabulary for a topic, a real morphological library
(`compromise`) — queried via a verified derivation strategy that works
around two confirmed bugs in the library's own subject-agreement
detection — is the sole authority that conjugates verbs and compiles
final sentences. Grammar templates are hand-authored, never
LLM-proposed. Output feeds the _existing_, unmodified
`validate`/`preview`/`apply --confirm` pipeline. Built via
brainstorming → spec → 11-task TDD implementation plan → a fresh
whole-branch review (dispatched on a separate model, not
self-reviewed) → a fix pass on 3 Critical + 6 Important findings the
review caught (sampler skew that silently omitted 3rd-person subjects
from generated packs; ambiguous/duplicate-answer questions; missing
capitalization and articles). One suggested review fix was
investigated and _declined_ after verification showed it would be a
regression. Full detail: `docs/archive/2026-09/
2026-09-22-generative-sentence-content-design.md`'s "Final-review
fixes" section. English-only; French/Spanish, and the residual
cross-verb-distractor and unverified-new-verb risks, are explicitly
open follow-ups, not silently solved. Merged PR #76.

## V3 — Feature depth expansion (2026-09-20 – in progress)

Six-package initiative adding depth to existing features rather than new
surface area, sequenced by risk (self-contained/algorithmic first, the
largest product initiative in the middle, the most exploratory pieces
last): SRS scheduling, gamification engagement mechanics, conversation
experience, tutor/weakness system, curriculum formats, generative/adaptive
content.

**Smarter SRS scheduling** — two targeted, low-risk improvements to the
existing SM-2-style algorithm (not a full replacement — see
`src/lib/srs.ts`'s doc comments for why a novel stability-based model was
considered and deliberately not chosen): a lapse now halves repetitions
instead of resetting to zero, and a successful review well past its due
date grows the interval further (capped 1.5x), rewarding the real
spacing-effect finding from memory research. No schema change. Ported to
`supabase/functions/grade-review/srs.ts` (Deno) and
`ios/LearnWithAlphonsoKit/.../SRSEngine.swift` (Swift) with matching
parity tests in all three.

**Engagement mechanics** — four independent additions, all RPC-first from
day one (no direct-write debt like the original gamification tables had):
expanded achievement catalog (6 new diamond/gold tiers on existing
categories); `buy_streak_freeze_with_xp` RPC, mirroring the existing
hearts-purchase RPC, no cap unlike hearts; friend duels (`duels` table +
`create_duel`/`respond_to_duel`/`get_my_duels` RPCs, head-to-head XP
competition over a friend-accepted window, lazily resolved on read rather
than needing cron infrastructure this project doesn't have yet); weekly
quests (`weekly_quests` catalog + `user_weekly_quest_claims` +
`claim_weekly_quest` RPC, progress computed from already-durable
activity_days/lesson_completions data rather than a new counter). Caught
and fixed a real trust-boundary bug in review during this package's own
build: an early draft of `claim_weekly_quest` took metric/target/xp_reward
as caller-supplied RPC parameters, which would have let any caller invoke
it directly via PostgREST with an arbitrary reward -- fixed before it
shipped by moving the catalog server-side. Web server functions + Kit
client methods shipped and tested on both platforms; new UI surfacing
(making these reachable in the actual app, not just callable) is the
immediate next fast-follow, same "backend/client-method complete, UI
wiring follows" precedent this codebase already established for
`acceptFriendInvite`.

**Conversation experience** — three additions to the free-conversation
roleplay feature (web `/converse` and iOS's free mode; Hector/Pro is
untouched except a compile fix for a shared client method's changed
signature): 6 new scenarios (12 total, added a couple of Advanced-level
ones -- salary negotiation, friendly debate -- since all 6 originals were
Beginner/Intermediate); adaptive difficulty (`/api/chat` now takes an
optional `cefrLevel` and appends a vocabulary/complexity hint to the
scenario's system prompt -- a prompt-shaping hint, not a trust boundary,
so client-supplied without validation); pronunciation feedback via a
heuristic, not real phoneme scoring (Deepgram's own utterance-level STT
confidence, already present in the `/api/stt` response, surfaced as a
clear/okay/unclear badge -- zero new vendor, zero new cost). iOS had no
way to read a user's own current CEFR level at all before this --
`ProgressSyncClient.fetchCefrLevel` (a plain RLS-scoped read) is a small
new addition specifically to unlock adaptive difficulty there too.

**Tutor & weakness system (in progress)** — a weakness trend log
(`weakness_events`: 'detected'/'resolved' rows, plain RLS insert/select-own
since it's a non-value-bearing signal, not RPC-gated) now records every
time `/api/analyze-weaknesses` classifies a gap and every time a
weakness-sourced review item retires (mirrored in both
`review.functions.ts`'s `gradeReview` and the `grade-review` Edge
Function). The NVIDIA classification + parsing logic used by
`analyze-weaknesses` was extracted into a shared
`src/lib/weakness-detection.server.ts` module so a second call site could
reuse it without duplicating the taxonomy/prompt/Zod-parsing; that second
call site is new: `completeLessonRemote` now also runs weakness detection
directly against a lesson's own missed questions (previously this only
ran from free-conversation transcripts), so a learner gets weakness
tracking from graded lesson mistakes even if they never use `/converse`.
Best-effort and fully isolated behind a try/catch — a classification
failure never fails the lesson-completion response. Caught and fixed a
real, pre-existing production bug while exploring this area:
`analyze-weaknesses.ts`'s insert into `review_items` never included
`user_id` (a NOT NULL column with no default), meaning the route had
likely never successfully written a row in production; it also had zero
test coverage, which is how that went unnoticed. Fixed with proper
`user_id` resolution + `supabaseAdmin`, and given 7 new tests. A
weakness-trend read now surfaces that log: `getWeaknessTrend` aggregates
`weakness_events` into per-category detected/resolved counts, shown as a
"Weakness trend" section on web's `/profile` (still-working-on-it vs.
mastered) and iOS's Achievements screen (`ProgressSyncClient.
fetchWeaknessTrend`), with matching test coverage on both platforms. No
`course` param anywhere in this pipeline: weakness detection itself is
English-only today (`analyze-weaknesses.ts` hardcodes `language: "en"`),
so there's nothing to filter by yet. Tutor persona memory (Hector) is
also live: `TutorMemoryContext.buildPrimingMessage` (Kit, pure/tested)
turns a learner's current CEFR level + open weakness categories into one
priming history entry, prepended to every `TutorConversationClient.
respond()` call in `HectorView.swift` but never appended to the visible
`turns` transcript itself. This is _not_ Hector recalling actual past
conversation -- that transcript lives entirely on AlphonsoEcosystem's
Cloud Voice backend, which this repo can't read (see the Hector
weakness-detection design doc's "what this does NOT change" section);
it's durable facts this repo already tracks, replayed as continuity each
new session. Proactive tutor nudges close out the package: a new
`weakness-practice-nudge` local notification kind (`NotificationLogic.
swift`'s `weaknessPracticeNudgeCopy`/`nextWeaknessPracticeNudgeDate`,
same pure-logic-in-the-Kit split as the existing streak/due-review/
weekly-recap nudges), scheduled from `AchievementsView.load()` reusing
its existing weakness-trend fetch -- no second network round trip, same
precedent as the due-review nudge reusing `ReviewQueueView`'s fetch.
Fires at a fixed 10am (distinct from the streak reminder's 8pm and the
due-review nudge's fixed hours-out, so the three kinds don't compete for
the same moment), named for the single most-open category to stay
concrete rather than a generic nag, and cancelled automatically once no
category is open. This closes out package 3b (tutor & weakness system);
curriculum formats and generative/adaptive content (packages 4a/4b)
remain.

**Curriculum formats** — two new question formats layered
onto the existing `mc` type rather than new discriminated cases (`imageKey`
shows a stock photo above the prompt for "image matching"; `audioText`
speaks via on-device TTS -- `src/lib/speech.ts` on web, `AVSpeechSynthesizer`
on iOS -- for "listening comprehension"; zero new grading/regrade logic
either way, since both are still plain `mc` questions underneath), plus a
genuinely new `reorder` type (tap a shuffled word pool into the correct
sentence order) with its own grading branch mirrored across
`srs.ts`/`bank-engine.ts`/`review.tsx`/`lesson.$id.tsx` and their iOS Kit
equivalents (`CurriculumModels.Question.Reorder`, `QuestionGrading.swift`,
`LessonPlayerView`/`ReviewQueueView`'s tap-to-assemble UI). A new migration
widens the curriculum-data tables' `question_shape_matches_type` CHECK to
accept `reorder` (same row shape as `fill`: `bank` holds the token pool,
`answer_text` the correct sentence) -- `grade-review`'s Deno function
needed no code change, since it already treats any non-`mc` row as a plain
text comparison. Three example questions (one of each new format) added to
the real `u1l2` lesson to exercise this live, both in tests and in prod.
Also added a `deploy-supabase` CI step that runs `scripts/
seed-curriculum-db.ts` automatically (no-ops until `SUPABASE_URL`/
`SUPABASE_SERVICE_ROLE_KEY` repo secrets are added -- see that job's
comment), closing the same class of "manual script, easy to forget" gap
that already motivated the job's migration/function auto-deploy. Caught a
real instance of exactly that gap while regenerating `scripts/
export-ios-content.ts`'s bundled JSON for this work: package 2's
18->24 achievement catalog expansion, _and_ package 3a's 6 new
conversation scenarios, had never been re-exported -- iOS had silently
been stuck on 18 achievements and the original 6 scenarios (missing
hotel/directions/apartment/returns/negotiation/debate entirely) since
those packages shipped. Fixed, and documented in ARCHITECTURE.md's "Known
rough edges" since `export-ios-content.ts` still has no equivalent
automated step (its output is committed JSON, not a DB write, so it can't
be a silent CI step the same way). Closes with the French course's
lesson-count gap: 75 new content packs (15 per CEFR level, A1-C1) added to
`lesson-bank-fr.ts` in the same compact pair/cloze format as the existing
25, taking French from 125 to exactly 500 lessons -- matching English's
534-lesson depth for the first time. New topics per level: A1 gets
everyday-life vocabulary (body parts, house, jobs, food service, tech,
transport, etc); A2 moves into applied grammar in context (reflexive
verbs, near future, negation, question formation) alongside more
vocabulary; B1-B2 add intermediate/upper-intermediate grammar (relative
pronouns, object pronouns, y/en, passive voice, plus-que-parfait,
conditionnel passé, the causative, double object pronouns) and register-
specific vocabulary (politics, law, economy, arts); C1 adds literary and
formal register (passé simple recognition, subjunctive past, false
friends, register shifts, academic writing phrases, nuanced modal
expressions). No new question types were needed -- all 75 packs reuse the
existing pair/cloze pack engine, which already auto-generates mc/fill
questions with distractors and shuffling. This closes out package 4a.

**Adaptive difficulty** — in-lesson reinforcement: missing a
question now queues one extra practice question testing the same concept
(pulled from a sibling lesson in the same unit/pack) right there in the
lesson, not just later in spaced review. Shown as its own "Quick practice"
interstitial _after_ the missed question's own feedback (never replacing
it), and never affects correct/missed/hearts/XP regardless of its own
outcome -- purely supplementary. No difficulty metadata exists on
individual questions, so "skew toward easier or harder based on how
you're doing this session" is implemented as a _pool_ skew instead:
`pickReinforcementQuestion` (mirrored in `bank-engine.ts` and a new
`LessonReinforcement.swift` in the Kit) draws from the tightly-scaffolded
same-unit pool by default, or the wider same-CEFR-level pool once recent
accuracy this attempt is high, falling back to the other pool if the
preferred one is empty. Ships on both web (`lesson.$id.tsx`) and iOS
(`LessonPlayerView`), reusing 100% existing curriculum data.

**Generative sentence content** — a "Generate more practice" option on the
lesson finish screen: NVIDIA NIM (same integration as weakness detection
and free conversation) writes 3-5 fresh multiple-choice questions on that
specific lesson's topic, using the lesson's own questions as grounding
examples so the model stays on-topic and doesn't just repeat them
verbatim. New `src/lib/practice-generation.server.ts` (same defensive-
parse-never-throw design as `weakness-detection.server.ts`) backs a new
raw HTTP route, `api/generate-practice.ts` (reuses the existing `chat`
quota bucket, same precedent as `analyze-weaknesses.ts`). Entirely
ephemeral on both platforms -- generated questions live only in
component-local state (web) / view-local `@State` (iOS,
`AIConversationClient.generatePractice`), never persisted, never counted
toward XP/hearts/review scheduling, same posture as in-lesson
reinforcement above. This closes out package 4b, and with it, all six V3
packages.

## V2 — Native iOS feature expansion (2026-09-19 – 2026-09-20)

Built as a batch of independent, parallel-safe feature slices against
the already-shipped V1 iOS app, following kickoff docs in
`docs/v2-kickoffs/` (gitignored, local-only — the pattern is
preserved for `docs/v3-kickoffs/`, see below).

**Design docs** (#47) — `docs/archive/2026-09/2026-09-17-native-ios-app-design.md`
follow-ups scoped as five parallel-safe V2 slices, plus two decision
docs (offline-first, Hector weakness-detection) needing more thought
before implementation.

**Base features batch** (#48–#52, one PR each): local notification
scheduling infrastructure; leaderboards screen (global/friends/country,
weekly/all-time via the existing `get_leaderboard` RPC); friends screen
(invite-link based, via `get_friends_progress`); achievements/leagues
browse screen with unlock celebrations; vocab stock-photo images in the
lesson overview.

**Offline-first** (#53) — lesson completion and review grading both
queue locally (SwiftData: `PendingLessonCompletionRecord`,
`PendingReviewGradeRecord`, `CachedDueReviewRecord`) and sync when
connectivity returns (`NetworkMonitor`). The drain logic itself
(`SyncEngine.swift`) lives in the Kit, not the app target, specifically
to stay Windows-testable. Two known, deliberately-unsolved edge cases
(concurrent-device grading, offline streak-continuity) — see
`ARCHITECTURE.md`.

**Leaderboards + friends, deepened** (#54) — overtake detection (in-app
toast) and a weekly recap sheet for leaderboards; an activity feed
(`friend_activity_events`, written by `complete-lesson`) and
nudge-a-friend (`nudges` table, deliberately the weaker polling-based
V2 version, not real push) for friends. Extracted a shared `ToastBanner`
after noticing the overtake toast and nudge banner were near-duplicates.

**Hector/free-conversation weakness detection** (#55) — after either
AI-conversation mode ends (4+ turns), NVIDIA NIM identifies up to 3
weaknesses from a fixed taxonomy and inserts them as gradable
multiple-choice `review_items` rows (`source` column discriminates
lesson-derived vs. synthetic weakness items). New `/api/analyze-weaknesses`
TanStack Start route (deliberately not a fourth Edge Function).
`grade-review` and its web mirror (`review.functions.ts`) both branch
on `source`; the web `/review` page renders weakness items too (a gap
found and fixed mid-implementation — without it, a weakness item would
have been an invisible-but-still-due phantom on web).

**Test coverage** (#46) — from near-zero to 502 tests across 72 files
(data layer, lib utilities, components, hooks, Supabase integration,
route components), 90.55% statement / 91.56% line coverage. Added
`vitest.setup.ts` (React Testing Library + jsdom).

**Infrastructure fixes made along the way:**

- Repo transferred from a personal GitHub account to the `obsidian-media`
  org (fixed a GitHub Actions billing block) — broke Vercel's GitHub
  integration in the process; still needs manual reconnection (see
  `ARCHITECTURE.md`'s "Known rough edges").
- Manual Vercel production deploy (2026-09-20) to catch production up
  on everything merged since PR #49, which had gone undeployed. Added
  `.vercelignore`.
- `review_items` schema extended with `source`/`weakness_label`/
  `weakness_display`/`prompt`/`choices`/`answer_index`/`explanation`
  columns (migration `20260920040000`).

## V2 kickoff (2026-09-17 – 2026-09-19)

**Native iOS app, ground-up build** (#24, #27–#45): design spec, curriculum
DB schema + seed script, `complete-lesson`/`start-lesson-session`/
`grade-review` Edge Functions, app scaffold, lesson player (overview →
vocab → quiz → finish), SM-2 review queue, two AI-conversation modes
(free via this repo's own `/api/chat`/`/api/tts`/`/api/stt`, and Pro
"Hector" via AlphonsoCompanion's Cloud Voice + RevenueCat gating), app
icon, CI (`ios-app-build`, `ios-swift-tests`), signed release pipeline
with an optional TestFlight upload step, App Store orientation-
validation fix, `SupabaseSession.userID`.

## V1 — Web app (through 2026-09-18)

- **Lovable decoupling** (#1): moved off Lovable-hosted AI gateway/tooling
  — AI calls go straight to NVIDIA NIM/Deepgram, deploy targets Vercel
  directly.
- **Content buildout** (#3–#9, #14, #18, #21, #23): full 5-CEFR-level
  English curriculum (534 lessons), vocab-card images for 1,161+ terms
  (English + French), lesson-bank generator packs.
- **Rebrand** (#8, #10, #13, #20): Lingua → Alphonso across all
  user-facing text and the app icon.
- **French course** (#11, #12, #14, #16): full second course (125
  lessons across 5 levels), course switcher, course-aware SRS.
- **Placement test** (#15): randomized adaptive placement with seeded
  lesson-replay variation.
- **Friends v1** (#17): invite-link based friends feature.
- **Voice** (#19): TTS/STT swapped from OpenAI to Deepgram.
- **Themes** (#30, #33): 3 user-selectable themes (Meadow, Studio Ink,
  Manuscript).
- **Hardening** (#22, #29, #31, #34): security/a11y/testing-infra audit
  follow-up, hearts-economy fixes, gamification-table CHECK constraints,
  XP/hearts farming exploits closed.
- **Curriculum DB + iOS groundwork** (#24–#28): design spec and schema
  work that V2's native iOS app was built on top of.

## Phase 0 — Origins

Started as a Lovable-generated TanStack Start scaffold; Phase 1 (#1)
decoupled it from Lovable's hosted infrastructure while keeping the
generated code as the foundation. Everything above is original work on
top of that foundation.
