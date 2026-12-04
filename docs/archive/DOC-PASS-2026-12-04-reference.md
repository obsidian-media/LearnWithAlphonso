# Doc pass 2026-12-04, workstream B (runbooks and reference docs): ledger

Verified against origin/main 090e954d (#902, build 79 being cut). Changes since the last pass: `git log 7fecee42..origin/main` (185 commits, #709 to #902). Production checks were read-only SELECTs (project qhcjpfbxfcltjbiuknyt: cron jobs, `app_switches`, `notification_gate_settings`, published stories, Vault secret names, table and `anon` grant counts, client grants on the new tables, probe-leak check), read-only curl of live URLs, and `gh secret list` (names only). No secrets or key files were read. Method: DOC-PASS-METHOD.

Counts (28 files in scope; the two files named in the brief, `market-decision-2026-10-24.md` and `OPEN-ITEMS-2026-11-06.md`, no longer exist under `docs/`, so there was nothing to decide for them): UPDATED 22, VERIFIED 6, ARCHIVED 0, DELETED 0, MERGED 0. Nothing was archived: the two superpowers specs and the referral spec are still the only description of their behaviour (the explain spec says so itself), and the two content-review reports are referenced by journey data (`review.report`).

| File | State | What changed / evidence |
| --- | --- | --- |
| docs/operations.md | UPDATED | Sweep body is now `20261128110000` (14-day prune of `cron.job_run_details`); five cron jobs in production incl. `journey-shares-prune` (SELECT on `cron.job`); trial-reminder and settlement passes named (`maintenance.server.ts:480-490`); `rehearsal_brief` 5 a day (`ai-quota.server.ts`); marketing site is get.learnwithalphonso.com; switches ON and the push gate still OFF re-read in production 2026-12-04; 47 published stories re-counted |
| docs/ENV-SETUP.md | UPDATED | Env var names in `src`, `supabase/functions` and `admin` all appear in the doc except tooling-only ones (`LESSON_MIX_LEDGER_MIRROR_DIR`, `NODE_ENV`, `VERCEL_GIT_COMMIT_SHA`, `VITE_SENTRY_RELEASE`, `VITE_VERCEL_ENV`); marketing host; Vault now holds `send_push_secret` and GitHub has `SEND_PUSH_SECRET` (`ci.yml:719`); `journey-shares-prune` job |
| docs/security.md | UPDATED | Push secret status (was "not among the GitHub secrets") |
| docs/privacy-and-data.md | UPDATED | Delta header; trial-reminder section added; journeys, shares, notification and rehearsal sections re-checked against `account.functions.ts` (export lists), `prune_journey_shares` (60 days), migrations; `privacy@` stays unpublished on purpose (`legal-required-phrases.ts:124-151` forbids it on Terms, Privacy, Cookies, Support) |
| docs/database-privileges.md | UPDATED | 125 public tables, 0 without RLS, `anon` SELECT on the same nine, 0 `anon` writes (SQL 2026-12-04); trial reminders and rehearsals section; "not probed" headings now probed (client privileges on the 16 new tables read back: only SELECT on `rehearsals`, `rehearsal_runs`, `rehearsal_free_used`, `notification_prefs`, `notification_local_plan`, `journeys`, `journey_free_used`) |
| docs/support-chat.md | UPDATED | Header, sender default line `:441`, the open item (sender is set, push confirmed by the owner 2026-12-03, forms unverified); persona and limits re-read in code |
| docs/ios-notes.md | UPDATED | Section 1 rewritten for the policy-driven planner (#798); first-launch screen (#859); all section 3 and podcast line numbers re-pinned against current files |
| docs/sentry-crash-reporting.md | UPDATED | Versions re-checked (`package.json`, `project.yml`, `libs.versions.toml`); `SENTRY_AUTH_TOKEN` GitHub secret exists but no workflow uses Sentry |
| docs/sql-probes.md | UPDATED | Leak check and sampled functions re-run read-only |
| docs/CONTENT-PLAYBOOK.md | UPDATED | Section 12 on goal variants (#754, #757 to #761; entry counts 57/79/88 from the side files); section 10 still not built (`reviewed.json` absent) |
| docs/VIDEO-PLAYBOOK.md | UPDATED | Private `video-drafts` bucket flow (#743, migration `20261128140000`, `scripts/video-tool.ts`) replaces "bucket is public, unpublish hides only the row" |
| docs/attribution.md | UPDATED (note only) | Table, export and domain re-checked; queries not re-run |
| docs/distractor-policy.md | VERIFIED | Files, budgets (0 and 17), empty allow-list re-checked (one-line note added) |
| docs/mascot-provenance.md | UPDATED | Art added since 11-22 (three poses #837, two practice photos #711); origin of other art not traced (marked) |
| docs/app-store/app-privacy.md | UPDATED | Delta check; `PrivacyInfo.xcprivacy` unchanged since 7fecee42; URLs curl 200; flags that `listing-copy.ts` `marketingUrl` still points to the old discover host (308 to get.) |
| docs/app-store/device-qa-checklist.md | UPDATED | Build 79; rows for first-launch notification screen, notification settings, manage subscription, night mode |
| docs/content-review/job-interview-en-ai-panel.md | VERIFIED | Generated report, referenced by `job-interview-en.ts`; left as is |
| docs/content-review/journeys-notification-ai-panel.md | VERIFIED | Same (journeys registry) |
| docs/superpowers/specs/2026-11-12-explain-in-my-language-design.md | VERIFIED | No code change since 11-22 (one-line note added) |
| docs/superpowers/specs/2026-11-12-learning-path-design.md | UPDATED | Path v2 update block (#752, #765, #762) |
| docs/superpowers/specs/2026-11-17-referral-design.md | UPDATED | `/r/<code>` links (#738) done; open item closed |
| android/LearnWithAlphonso/README.md | UPDATED | Planner replaced fixed reminder times; "Ported since 2026-11-22" paragraph |
| android/LearnWithAlphonso/DEVICE-CHECKLIST.md | UPDATED | Notification rows follow the planner and the first-launch screen |
| android/LearnWithAlphonso/OWNER-SETUP.md | UPDATED | Secrets re-listed (names), still missing: `REVENUECAT_ANDROID_PUBLIC_KEY`, `PLAY_SERVICE_ACCOUNT_JSON` |
| android/LearnWithAlphonso/TOOLING.md | VERIFIED | Pins re-read (date line only) |
| android/LearnWithAlphonso/play/listing.md | UPDATED | Pro paragraph corrected (Alphonso's memory is free since 2026-11-26; Hector's notes are Pro); URLs checked |
| android/LearnWithAlphonso/play/data-safety.md | UPDATED | Removed the claim that Android has no notification settings (it does since #802) |
| android/LearnWithAlphonso/play/review-notes.md, screenshots.md | VERIFIED | Re-checked, status line dates only |

Open for the owner or the coordinator (not fixed here): `src/lib/app-store/listing-copy.ts` `marketingUrl` still `https://discover.alphonsoecosystem.app`; its promotional text and description advertise Rehearsals while the server switch is off; the maintenance sweep still posts to the old host; whether the notification gate should now be turned on (owner decision).
