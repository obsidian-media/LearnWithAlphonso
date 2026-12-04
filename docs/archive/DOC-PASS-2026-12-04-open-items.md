# Doc pass 2026-12-04, workstream C: docs/OPEN-ITEMS.md

Verified against origin/main 090e954d (build 79 cut, #902). Method: docs/archive/DOC-PASS-2026-11-22-open-items.md. Read-only production SELECTs (project qhcjpfbxfcltjbiuknyt), `gh secret list` names only, `gh` for PRs, the marketing repository on `gh api` and curl of live URLs.

State: UPDATED.

| Item | Result | Evidence |
| --- | --- | --- |
| Header, current facts, counts | updated | main 090e954d; questions 13,429, lessons 1,830, stories 47 of 47 published, 108 published episodes (SELECT 2026-12-04) |
| 1, 91, 92, 93, 72a, 10 | updated | build 79 = #902; `gh secret list` still lacks `REVENUECAT_ANDROID_PUBLIC_KEY` and `PLAY_SERVICE_ACCOUNT_JSON`; nine new screenshots in #733/#734 predate night mode; owner facts for Resend, GST |
| 35 push delivery | closed | owner confirmed on a real iPhone 2026-12-03 |
| 88 GitHub secrets | closed | `SEND_PUSH_SECRET`, `SENTRY_AUTH_TOKEN` in `gh secret list` (created 2026-12-02) |
| 29a podcast/video privatising | closed | migrations 20261128120000 and 20261128140000 applied; unpublished audio only in `podcast-audio-drafts` (3 objects), none in `podcast-audio`; `videos` bucket 9 objects for 3 published |
| 85 referral links | closed (device check stays as 42d) | #738 |
| 106 flaky test | closed | #854 (prune test compares to the claimed instant), #823 (UTC) |
| 103(b) FR/ES weak spots | closed | #765, `src/lib/learning-path.server.ts:159-166` |
| 99a placement offer | merged, device check open | #750 |
| 107 notifications | updated | gate row `enabled=false` (SELECT); #812, #817 merged; push confirmed 2026-12-03 |
| 105 rehearsals | updated | #769-#792, #871 added; switch state is a Vercel setting, not re-read |
| 108 journeys | updated | three approved journeys (`src/data/journeys/*.ts`), #857, #858, #860, #882, #887 |
| 52 marketing site | updated | marketing repo main 83dc971 (2026-12-04), live page: TryQuestion exists, Android copy "soon/planned", discover redirects (marketing #10) |
| 72, 90 | updated | both old hosts still 200 (curl 2026-12-04); entitlements and manifest lines re-read |
| 86a, 98 | updated | ci.yml:953; hector-conversation.ts:149,181; Swift and Kotlin line refs re-read |
| 89, 81 | still true | backup tables exist; 1,421 of 1,421 vocab_images rows on the raw host (SELECT) |
| 59 | still true | #620 open draft |
| 11 | still true | `src/routes/api/review-demo-code.ts` exists |
| 109-112 | new | night mode, hands-free one-shot, build 79 polish and Pro-state device checks (#859-#900), podcast dropped-paragraph episode and #903 |
| Others (2 to 7, 9, 12 to 17, 20, 27, 53, 57, 63, 66, 70, 74, 76, 77, 79 to 83, 94, 96, 97, 102, 104) | unchanged | owner-only or device-only; not verifiable from code. Items 7 and 63 stay "unverified" |
