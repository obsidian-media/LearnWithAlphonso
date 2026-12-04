# Sentry crash and error reporting

Org `obsidian-media`, three projects: `learnwithalphonso-web`, `-ios`, `-android`. Added 2026-11-04 (#368). Checked
against main d8350542 on 2026-11-22 and re-checked against main 090e954d on 2026-12-04 (package versions, `project.yml`, `libs.versions.toml`, workflows, GitHub secret names). (unverified: the Sentry org and project names themselves, which need a Sentry login;
they match the `SENTRY_ORG` / `SENTRY_PROJECT` settings and the code defaults.)
PostHog product analytics is separate (opt-in; see `docs/privacy-and-data.md`).

## What each platform does

|            | Where                                                                                                                           | On when                              | DSN                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------- |
| Web client | `src/lib/sentry-client.ts` (started from `getRouter` in `src/router.tsx`; fed by `reportError` in `src/lib/error-reporting.ts`) | production build on Vercel production | `src/lib/sentry-config.ts` |
| Web server | `src/lib/sentry-server.ts`, called from `src/start.ts` and `src/server.ts`                                                      | `NODE_ENV=production`                | same                       |
| iOS        | `ios/LearnWithAlphonso/Sources/CrashReporting.swift`, first line of the app's `init`                                            | Release builds (`#if DEBUG` returns) | in that file               |
| Android    | `android/.../CrashReporting.kt`, from `AlphonsoApplication.onCreate`                                                            | non-debug builds                     | in that file               |

The DSNs are the public client DSNs (they can only submit events), so they are committed. Never commit an auth token.
`VITE_SENTRY_DSN` / `SENTRY_DSN` can override the web DSN; empty or non-production means off.

## Privacy contract (pinned by tests)

- No default PII, no user identity, no Session Replay, no screenshots or view hierarchy, no tracing (rate 0), no sessions.
- Web: `beforeSend` and `beforeBreadcrumb` (`src/lib/sentry-scrub.ts`) remove emails, JWTs, bearer tokens, sensitive URL
  parameters, request headers, cookies and bodies; console breadcrumbs are dropped.
  Tests: `sentry-scrub.test.ts`, `sentry-wiring.test.ts` (fail if the scrubber is removed or replay/PII turned on).
- iOS: `src/lib/ios-crash-reporting-guards.test.ts` (start call, release-only, DSN, PII/replay/screenshot off, SDK pin) and
  `ios-privacy-manifest.test.ts` (Crash Data, not linked, not tracking, App Functionality).
- Android: `CrashReportingTest` (JVM): the same settings and scrubbing.
- CSP: the Sentry ingest origin is in `connect-src` (`src/lib/security-policy.ts`).
- Versions pinned: `@sentry/react` 10.76.2, sentry-cocoa 9.30.2 (`project.yml`), sentry-android 8.61.0 (`libs.versions.toml`).

## Owner steps (not done by the agent)

1. (Done by the owner) In each of the three Sentry projects: Data Scrubber and Prevent Storing of IP Addresses on; Replay off.
2. For the native symbol uploads: create an organization auth token (scopes `project:releases`, `org:read`,
   `project:write`) and store it as the GitHub secret `SENTRY_AUTH_TOKEN` (the name now exists in the repository's secret list, 2026-12-04; (unverified: which scopes it has)). The upload steps
   below are still not wired: no workflow references Sentry. (Web source maps already use a token set on Vercel.)
3. App Store Connect App Privacy and Play data safety answers: the iOS privacy manifest and `android/LearnWithAlphonso/play/data-safety.md` already declare crash data (#368); the App Store Connect answers are the owner's.

## Source maps and symbols

- Web source maps: wired and, as of 2026-11-22, configured: `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` exist
  as Production environment variables on the web Vercel project (names listed with `vercel env ls production`; values not
  read, so (unverified: that the token is valid and the maps arrive in Sentry)). `vite.config.ts` runs
  `@sentry/vite-plugin` (11.10.0) with hidden source maps only when all three are set. It uploads the maps under the
  release name `VERCEL_GIT_COMMIT_SHA`, then deletes every `.map` before the deploy, so none is served. Without the three
  variables the build makes no maps and no upload. Web events (client and server) carry that release. The admin Vercel
  project holds the same three names plus `SENTRY_API_TOKEN` (the Numbers page reads Sentry through that one).

Documented, not wired: no workflow under `.github/workflows` mentions Sentry (checked 2026-12-04), although the GitHub secret `SENTRY_AUTH_TOKEN` now exists:

- iOS dSYMs: a step in `.github/workflows/ios-release.yml` after archive, `sentry-cli debug-files upload --org obsidian-media
--project learnwithalphonso-ios <path to .xcarchive/dSYMs>`.
- Android mapping file: the `io.sentry.android.gradle` plugin, or `sentry-cli upload-proguard` with
  `app/build/outputs/mapping/release/mapping.txt`, in `android-release.yml`.

Until then iOS and Android stack traces are symbol-less (web has source maps); the reports still carry the error, device and app version.

## Environments and identifiers

- Web reports only from Vercel production (`VERCEL_ENV=production`, exposed to the client as `VITE_VERCEL_ENV` in `vite.config.ts`); Preview deploys are production builds but stay silent.
- fetch and XHR breadcrumbs are off (Supabase URLs carry `user_id=eq.<uuid>`); query strings and UUIDs are stripped as well.
- Mobile reports drop the install id, device name and app hash (`device_app_hash`), so a report is not linkable to one device.
