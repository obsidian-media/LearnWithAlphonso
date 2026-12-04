# Routes

TanStack Start uses **file-based routing**. Every `.tsx` file in this directory
defines a route. Do **not** create `src/pages/`, `src/routes/_app/index.tsx`, or
`app/layout.tsx` — those are Next.js / Remix conventions. The only root layout
is `src/routes/__root.tsx`.

## Conventions

| File                     | URL                                                     |
| ------------------------ | ------------------------------------------------------- |
| `index.tsx`              | `/`                                                     |
| `about.tsx`              | `/about`                                                |
| `users/index.tsx`        | `/users`                                                |
| `users/$id.tsx`          | `/users/:id` (dynamic — bare `$`, no curly braces)      |
| `posts/{-$category}.tsx` | `/posts/:category?` (optional segment)                  |
| `files/$.tsx`            | `/files/*` (splat — read via `_splat` param, never `*`) |
| `_layout.tsx`            | layout route (renders children via `<Outlet />`)        |
| `__root.tsx`             | app shell — wraps every page; preserve `<Outlet />`     |

`routeTree.gen.ts` is auto-generated. Don't edit it by hand.

## What lives here

- `_authenticated/` holds the signed-in pages (learn, lesson, review, profile, league, converse, campaign, friends, listen and so on); the layout route there redirects signed-out visitors.
- `api/` holds server routes, not pages: the AI endpoints (`chat`, `tts`, `stt`, `hector-respond`, `define-word`, `generate-practice`, `grade-translation`, `analyze-weaknesses`, `call-recap`, `explain`), `hector-greeting` and `hector-call-end` (Hector's memory of past calls, #745), `rehearsal`, `rehearsal-presets` and `journey` (Rehearsals and Journeys, both OFF behind server switches), `app-config` (public switches and limits), `learning-goal`, `learning-path`, `subscription-login`, `pro-status` and `pro-offering` (web Alphonso Pro), `practice`, `learner-profile`, `tutor-memory`, `account-export`, `account-delete`, `apple-link`, `review-demo-code`, `support/` (the learner's Help conversation: `conversation`, `message`, `handoff`) and `internal/` (called only by the database: `report-notify`, `support-notify`, `maintenance`). Every AI route runs auth, then the owner's AI switch, then the account's AI consent, then quota, in that order, except `generate-practice`, which skips the consent check because it sends only lesson text. `tts` with a `?turn=<token>&part=<n>` query is the web's split Hector reply (#717): it checks the signed turn token instead of spending a second quota unit (`deferQuota`), and each (token, part) may be spoken twice (`hector_turn_token_uses`). `chat`, `hector-respond`, `stt`, `tts` and `call-recap` log `[ai-timing]` and send `Server-Timing`.
- `j.$token.tsx` is the public journey summary page (`/j/<token>`, server-rendered HTML with its own privacy headers, no app shell, never in the apps' link files) and `r.$code.tsx` is the short referral invite link (`/r/<code>`: the apps open it as an app link; in a browser it keeps the code and sends the visitor to the landing page).
- The public legal pages are `terms.tsx`, `privacy.tsx`, `cookies.tsx`, `support.tsx` and `accessibility.tsx`. They must render their full text in the server response (a plain GET with no JavaScript is what App Review and crawlers see); `legal-content.test.tsx` and `scripts/check-legal-live.ts` enforce it.
- Tests sit beside the route they cover (`*.test.ts`/`*.test.tsx`).
