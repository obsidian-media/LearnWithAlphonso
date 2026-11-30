import type { SupabaseClient } from "@supabase/supabase-js";
import {
  renderBusyPage,
  renderRetryPage,
  renderSharedJourney,
  renderUnavailablePage,
} from "@/components/journey/SharedJourneyPage";
import { rehearsalsEnabled } from "./rehearsals-flag";
import { JOURNEYS_PREVIEW_FLAG, journeysFlagOn } from "./journeys-flag";
import { SHARE_TOKEN_PATTERN, readSharedJourney } from "./journey-share.server";
import { clientKey, createWindowLimiter, type WindowLimiter } from "./public-read-limit";

/**
 * The public journey link page, `GET /j/<token>` (rehearsals v4, spec 12). A plain server handler with no React route
 * and no app shell: every response is a finished HTML document built here, so nothing in the app (analytics, error
 * reporting, sign-in code, fonts) can load on it.
 *
 * The promises, each enforced below and pinned in src/routes/j.token.test.tsx:
 *  - Every answer says `no-store`, `noindex, nofollow` and `no-referrer`, sets no cookie and allows no script, font or
 *    image (its own Content-Security-Policy, which the server keeps: see addSecurityHeaders).
 *  - A link that is not live (malformed, unknown, expired, stopped, journey ended, template gone, journeys switched off)
 *    gets ONE answer: the same status and the same bytes. The three database cases are one RPC returning the same
 *    empty result, so they also cost the same. A malformed token is turned away without the RPC (its shape is public, so
 *    that tells a guesser nothing, and it keeps junk requests off the database).
 *  - The token is never logged, recorded, put in an error message or echoed in a page. This module logs one fixed line
 *    on a failure and nothing about the request. (The platform's own request log still names the path; see the
 *    release notes for the owner-side setting.)
 *  - The only record of a view is a count (`journey_share{viewed}`): no address, no user agent, no token.
 *
 * Switch: the page answers only while journeys are in use at all (JOURNEYS_ENABLED is "true" or at least one preview
 * account is listed). With both off no link can have been made, so the page is the not-available answer without touching
 * the database; switching journeys off later is also the way to take every link down at once.
 */
export const PUBLIC_PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  // No script, font, image, frame or form: the page is text and an inline stylesheet.
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
} as const;

const page = (body: string, status: number, extra: Record<string, string> = {}): Response =>
  new Response(body, { status, headers: { ...PUBLIC_PAGE_HEADERS, ...extra } });

const UNAVAILABLE = renderUnavailablePage();
/** The answer for any link that is not live. A fresh Response each time (a body is read once), always the same bytes. */
export const unavailableResponse = (): Response => page(UNAVAILABLE, 404);

/** 60 pages a minute for one address is far above a person opening a link and far below a flood. */
export const SHARE_PAGE_LIMIT = { max: 60, windowMs: 60_000 } as const;
const defaultLimiter = createWindowLimiter(SHARE_PAGE_LIMIT);

export function journeysInUse(): boolean {
  // Rehearsals are the master switch (a journey step is a rehearsal), as for the API: off takes every link down.
  if (!rehearsalsEnabled()) return false;
  if (journeysFlagOn()) return true;
  return (process.env[JOURNEYS_PREVIEW_FLAG] ?? "").split(",").some((s) => s.trim() !== "");
}

type Deps = {
  limiter?: WindowLimiter;
  /** The service-role client; loaded on demand so a malformed or switched-off request never imports it. */
  db?: () => Promise<SupabaseClient>;
};

async function serviceClient(): Promise<SupabaseClient> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}

export async function handleSharePage(
  request: Request,
  token: string,
  deps: Deps = {},
): Promise<Response> {
  const limiter = deps.limiter ?? defaultLimiter;
  const key = clientKey(request.headers);
  if (!limiter.allow(key)) {
    return page(renderBusyPage(), 429, { "Retry-After": String(limiter.retryAfter(key)) });
  }
  if (!journeysInUse()) return unavailableResponse();
  if (typeof token !== "string" || !SHARE_TOKEN_PATTERN.test(token)) return unavailableResponse();
  try {
    const db = await (deps.db ?? serviceClient)();
    const view = await readSharedJourney(db, token);
    return view ? page(renderSharedJourney(view), 200) : unavailableResponse();
  } catch {
    // The database could not answer: say so (503), which is not the same as "not available". Nothing about the request
    // is logged: the message is fixed, never the error (it could carry the request) and never the token.
    console.error("[journey-share] public read failed");
    return page(renderRetryPage(), 503, { "Retry-After": "30" });
  }
}
