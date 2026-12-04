# Your learning path (2026-11-12)

## Update 2026-12-04 (main 090e954d): path v2 and rehearsals

Since this file was checked the path gained (read from `src/data/path-config.ts` and `src/lib/path-plan.ts`; the PRs are #752, #765 and, for rehearsals, #762): a suggested path for a learner with no saved goal (next level, `SUGGESTED_GOAL_DAYS = 90`, moved out in steps of `SUGGESTED_GOAL_STEP_DAYS = 7` to fit their minutes; nothing is saved until "Looks good"); a separate "Fix before it sticks" card that offers "Fix your weak spots" (a `review` item, shown with at least `WEAK_SPOTS_MIN_ITEMS = 3` due Review items plus recent call mistakes, at most `WEAK_SPOTS_MAX_MINUTES = 8` minutes) and one refresher lesson (the same weakness category `REFRESHER_MIN_EVENTS = 3` times in `REFRESHER_WINDOW_DAYS = 14`, or once when the skill is already weak; `REFRESHER_COOLDOWN_DAYS = 3` after one is done), with a switch in Build my path (`fixOff`); and, outside the mix, at most one rehearsal item for today (the first active rehearsal; `rehearsals` input of `planPath`). `ItemRef.kind` can now be `review` as well as a `PathType`. `PATH_TYPES` is unchanged (lesson, podcast, talk, campaign, video). The rules list below describes the mix and is unchanged. Not re-read: the screens on the three platforms.

## Status (verified 2026-11-22 against d8350542)

Delivered in #490 (merged 2026-11-13), with #493 (rest day, iOS stop routing), #497 (local day) and #499 (the `video` type, via the Library Watch shelf). LIVING because this file is the only description of the planning rules the learner sees on "Why this mix", and three items are open (listed under "Open work"). Corrected here since the 2026-11-13 version: `video` is now a shipped path type (it was "in progress"), and the planner reads the learner's local day.

Checked in code: `PATH_TYPES = lesson, podcast, talk, campaign, video` in `src/lib/path-plan.ts`; `STUDY_DAYS_PER_WEEK = 6` and `STUDY_DAYS_NO_REST = 7` in `src/data/path-config.ts`; `pathOff`, `pathTrimUntil`, `pathRestDay` in `src/lib/learner-profile.ts`; `src/routes/api/learning-path.ts`, `learning-path-data.ts`, `learning-path.server.ts`, `learning-path.fixtures.json` and the Swift and Kotlin fixture tests (`learning-path-native-fixtures.test.ts`); `PathStopRouting` (iOS Kit) routing a podcast or video stop to the Listen tab; the `path_built` event in `src/lib/analytics-events.ts`.

Open work:
- Calibrate `TALK_MINUTES` (4), `CAMPAIGN_SCENE_MINUTES` (6) and `QUIZ_MINUTES` (2) in `src/data/path-config.ts`. The 2026-11-16 production check found too few finished calls (3 and 5) and no quiz start or end time recorded, so they stay estimates; re-run once each kind has 30 finished calls, and record quiz start and end times first.
- Owner review of `src/data/path-tags.ts` (goal to item map; last changed in #574, campaigns added in #495). (unverified: no record of an owner review exists in the repo.)
- Device checks of the path screens on iOS and Android (unverified: owner-run).

Owner-approved mock: mocks-r8 Feature 2, layout A "the road", plus layout B's week view and "Why this mix", plus the Profile "My path" card and per-type tiles.

## Shape

- **One engine, run once.** `planPath` (`src/lib/path-plan.ts`) is pure: `now` and every list come in. The server (`/api/learning-path`) builds its input from the database (`src/lib/learning-path-data.ts`, `learning-path.server.ts`) and returns the plan. Web, iOS and Android only render it, as they do the goal planner, so the three can never disagree. `src/lib/learning-path.fixtures.json` is the contract: the web test regenerates it from the engine, the Swift and Kotlin tests decode byte-for-byte copies.
- **Builds on the goal planner.** `planGoal` still owns "lessons a week" and the status; the path adds the mix, items, road and recovery around it.
- **Types.** lesson, podcast, talk, campaign and video (Alphonso tutor videos from Library > Watch, added in #499 by extending `PATH_TYPES`, `PATH_TYPE_INFO` and the candidates; a learner with no video activity gets no empty Videos tile).
- **No migration.** Streaks and minutes derive from existing tables; the learner's type switches and "lessons first until" date are `pathOff` and `pathTrimUntil` in `user_metadata.learner_profile` (zod-checked: lessons can never be switched off).

## The rules (shown to the learner on "Why this mix")

1. The week is daily minutes x 6 study days; one day is a rest day: default Sunday, configurable via `pathRestDay` (the learner's local day; #493, #497).
2. Lessons are at least half the week, and as many minutes as the goal planner's lessons a week need (capped at the week). A weak lesson-trained skill raises the floor.
3. The rest is split among the enabled optional types: equal weight, plus a boost for the types that train the weakest skill (listening to podcasts, speaking to talks and, at half weight, campaigns), half of it for the second weakest, plus a boost to campaigns when one is tagged with the learner's goal.
4. Items are ranked by level fit, goal tag, interest tags and weak skills, and never above the learner's level.
5. Behind: three choices, each with its own number: lessons first for 14 days (the trimmed mix keeps one podcast), move the date (the planner's suggested date), add minutes (next first-run step).

## Minutes

Lessons: `lesson-timing.json` through `estimateLessonMinutes`. Podcasts: the episode's real `duration_seconds` plus the quiz. Finished-day lesson minutes come from `learning_days`; call minutes from `practice_calls` start to last reply (capped). Talk, campaign scene and quiz minutes are estimates in `path-config.ts` (production had only 8 finished calls on 2026-11-12): calibrate them from production.

## Implementation status (carried from 2026-11-13; re-verified 2026-11-22)

| Part | State | Notes |
| --- | --- | --- |
| Engine `planPath`, `/api/learning-path`, shared fixtures | **Done** (#490) | fixtures decoded byte for byte by Swift and Kotlin tests |
| Web, iOS, Android: Learn path card, the road, behind and its three recovery choices, week view, Why this mix, Build my path, Profile My path card | **Done** (#490) | (unverified: no device check on record) |
| Rest day (Sun to Sat or none) | **Done** (#493) | `pathRestDay`, `set_rest_day` |
| iOS: every stop opens (`PathStopRouting`) | **Done** (#493) | a podcast stop opens the Listen tab, not the episode |
| Days are the learner's local day | **Done** (#497) | the engine's today and week use `localDay` |
| Calibration of `TALK_MINUTES`, `CAMPAIGN_SCENE_MINUTES`, `QUIZ_MINUTES` | **Open** | estimates in `src/data/path-config.ts`; the 2026-11-16 check found too little production data |
| Review of `src/data/path-tags.ts` (goal to campaign map; four campaigns added in #495) | **Open, owner** | |
| PostHog `path_built` event | **Done** (round 14) | fires the first time a goal is saved for a course; course only; web, iOS, Android |
| `video` path type (Alphonso tutor videos as path stops) | **Done** (#499) | `PATH_TYPES` includes `video` |
