import { createFileRoute } from "@tanstack/react-router";
import { noStoreJson } from "@/lib/api-json";
import { isCourse, type Course } from "@/data/course-meta";
import { timedRoute } from "@/lib/stage-timer.server";

/**
 * Journeys (a hand-written list of rehearsals planned against one real date). Off unless JOURNEYS_ENABLED is "true" (or the
 * account is on JOURNEYS_PREVIEW_USER_IDS), and always off where rehearsals are off. Draft journeys are served to preview
 * accounts only, so the global switch alone shows a learner nothing until a journey is approved.
 *
 * GET  /api/journey?course=fr|es|en -> JourneyState { enabled, pro: true|false|null, otherCourseJourney, available,
 *   journey }. Reading is always allowed (a learner sees, and can end or delete, what they have even when journeys are
 *   off). `pro` is null when it cannot be told: null is UNKNOWN and is never treated as free. Never the share token or
 *   its hash. A read that cannot be answered is 503 `retry` with NO `journey` key: it is never `journey: null`.
 * POST /api/journey { action, ... }: start { templateId, anchorDate? } | set_date { id, anchorDate } | start_step { id,
 *   stepKey } | skip / unskip { id, stepKey } | end { id } | delete { id }. 200 state (start_step: { rehearsal }).
 *   | share_create { id, label, include: { stages, phrases, dates } } -> 200 { url, expiresAt } (the ONLY response that
 *   ever holds the share token) | share_revoke { id }.
 *   400 invalid_action | invalid_id | invalid_step | invalid_date | invalid_label | invalid_include | blocked_text, 402 { error: "paywall", reason: journey_pro |
 *   journey_free_used }, 404 not_enabled | unknown_template | not_found, 409 journey_exists | step_not_next |
 *   step_already_open | unfinished_step, 503 retry. `end`, `delete`, `skip`, `unskip` and `share_revoke` ignore the switches.
 *
 * No AI call is made here (a step's brief is hand-written content), so there is no consent or quota gate; the session
 * check is the existing one.
 */
const bad = (error: string) => noStoreJson({ error }, { status: 400 });

async function handlePost(
  request: Request,
  timer: Parameters<Parameters<typeof timedRoute>[1]>[0],
) {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
      return bad("invalid_body");
    body = parsed as Record<string, unknown>;
  } catch {
    return bad("invalid_json");
  }
  const { verifyAuth } = await import("@/lib/ai-quota.server");
  const auth = await timer.time("auth", () => verifyAuth(request));
  if (!auth.ok) return noStoreJson({ error: auth.message }, { status: auth.status });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { handleJourneyAction } = await import("@/lib/journeys.server");
  const result = await handleJourneyAction(
    supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient,
    auth.userId,
    body,
    new URL(request.url).origin,
  );
  return noStoreJson(result.body, { status: result.status });
}

export const Route = createFileRoute("/api/journey")({
  server: {
    handlers: {
      GET: ({ request }) =>
        timedRoute("journey-get", async (timer) => {
          const course = new URL(request.url).searchParams.get("course");
          if (!course || !isCourse(course)) return bad("invalid_course");
          const { verifyAuth } = await import("@/lib/ai-quota.server");
          const auth = await timer.time("auth", () => verifyAuth(request));
          if (!auth.ok) return noStoreJson({ error: auth.message }, { status: auth.status });
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { loadJourneyState } = await import("@/lib/journeys.server");
          try {
            const state = await loadJourneyState(
              supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient,
              auth.userId,
              course as Course,
            );
            return noStoreJson(state);
          } catch {
            // Unknown is not "none": a failed read is a retry, with no `journey` in the body.
            return noStoreJson({ error: "retry" }, { status: 503 });
          }
        }),
      POST: ({ request }) =>
        timedRoute("journey", async (timer) => {
          return handlePost(request, timer);
        }),
    },
  },
});
