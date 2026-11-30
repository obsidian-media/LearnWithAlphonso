import { createFileRoute } from "@tanstack/react-router";
import { noStoreJson } from "@/lib/api-json";
import { isCourse, type Course } from "@/data/course-meta";
import { filterModelOutputs, makeBlockedTermCheck } from "@/lib/ai-safety";
import { resolveLlmApiKey, resolveLlmChatModel } from "@/lib/llm-chat-model.server";
import {
  applyOutcome,
  MAX_ACTIVE_PRO,
  canCreateRehearsal,
  isCalendarDate,
  maxActiveFor,
  isRehearsalId,
  validateIntake,
  type Intake,
  type OutcomeChoice,
} from "@/lib/rehearsal-rules";
import type { RehearsalBrief } from "@/lib/rehearsal-brief";
import { isPresetId, presetBrief, presetIntake, type PresetId } from "@/lib/rehearsal-presets";
import { rehearsalsEnabled, rehearsalsEnabledFor } from "@/lib/rehearsals-flag";
import { timedRoute } from "@/lib/stage-timer.server";

/**
 * Rehearsals (the learner prepares one real upcoming conversation). Off unless REHEARSALS_ENABLED is set.
 *
 * GET  /api/rehearsal?course=en  -> { actives: [{ rehearsal, progress, nextStage, runs, hardModeDone }], maxActivePro, history,
 *   freeAvailable, hectorAvailable, and (for builds from before several-at-once) the FIRST active's `active`, `progress`,
 *   `nextStage`, `runs`, `hardModeDone` }. `actives` is in THE order (sortActives); clients never re-sort.
 * POST /api/rehearsal { action: "create" | "adjust" | "cancel" | "delete" | "outcome", ... } -> { rehearsal } (create,
 *   adjust, cancel, outcome) or { ok: true } (delete). Errors: 400 invalid_* / blocked_text, 402 paywall, 404
 *   not_found, 409 limit_reached { limit, active } (Pro at its cap, or a lost race) or active_exists (or closed, for an
 *   outcome on a closed rehearsal), 503 retry. 402 paywall carries `reason`: free_used (the free rehearsal is spent) or
 *   pro_needed (not Pro and one is already going, e.g. a lapsed Pro: what they have keeps working, nothing new).
 * create { course, preset, eventDate? } is a QUICK-START: one of the eight hand-written presets
 *   (src/data/rehearsal-presets.ts). No intake text, no model call and no brief quota; the brief is fixed content with
 *   the preset's id in it. Consent, the per-account switch, the free rule and the cap (Pro up to 3 active per course, everyone else 1) apply
 *   as for any create; the cap is checked before any brief is written, and again in the database under a per-learner lock. GET /api/rehearsal-presets lists them. An unknown preset is 400 invalid_preset.
 * adjust { id, eventDate } (no eventKind, counterpart or worries) is "Add a date": it moves the date (YYYY-MM-DD, or null
 *   to clear it) and nothing else: no model call, no quota, the brief stays.
 * outcome { id, choice: "well" | "ok" | "hard" | "moved", newDate? } is "How did it go?": taps only. The first three
 *   close the rehearsal with one fixed memory line; moved needs a date after the learner's local today.
 *
 * A rehearsal that is a step of a journey (rehearsals v4) carries `journey: { id, stepKey, position, total, title,
 * defaultVoice }` (absent on every other one; additive, older builds ignore it). It sits outside the cap, is listed after
 * the ordinary ones in `actives` (so it is never the "first active"), and its date and brief belong to the journey:
 * any adjust answers 409 journey_owned, a date-only adjust and the "moved" outcome answer 409 journey_dated; well, ok,
 * hard, cancel and delete work as for any rehearsal.
 *
 * The free rule is enforced here and in the database: one free rehearsal per account, ever, recorded in
 * rehearsal_free_used (which outlives the rehearsal). Pro state "unavailable" refuses creation with "retry" and never
 * uses the free one up. The learner's own words are filtered, then reach the model only as fenced, quoted data.
 */
const NOT_ENABLED = () => noStoreJson({ error: "not_enabled" }, { status: 404 });
const bad = (error: string) => noStoreJson({ error }, { status: 400 });

type RpcError = { message?: string; code?: string } | null;
const isFreeUsed = (e: RpcError) =>
  e?.code === "P0001" && /rehearsal_free_used/.test(e.message ?? "");
const isNotFound = (e: RpcError) => e?.code === "P0002";
const recordPaywall = async (reason: "free_used" | "pro_needed") => {
  const { recordRehearsalUsage } = await import("@/lib/rehearsal-usage.server");
  await recordRehearsalUsage("rehearsal_paywall", { reason });
};
const recordLimitReached = async (at: "pre_check" | "race") => {
  const { recordRehearsalUsage } = await import("@/lib/rehearsal-usage.server");
  await recordRehearsalUsage("rehearsal_limit_reached", { at });
};
// create_rehearsal raises 23505 with this message when the learner is at the cap the server passed; the old unique
// index raised a bare 23505. Both mean "no room for another".
const isLimitReached = (e: RpcError) =>
  e?.code === "23505" && /rehearsal_active_limit/.test(e.message ?? "");
const isActiveExists = (e: RpcError) => e?.code === "23505";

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
  const action = body.action;
  if (
    action !== "create" &&
    action !== "adjust" &&
    action !== "cancel" &&
    action !== "delete" &&
    action !== "outcome"
  )
    return bad("invalid_action");
  // Everything but cancel and delete needs rehearsals on globally (before any auth or read).
  if (action !== "cancel" && action !== "delete" && !rehearsalsEnabled()) return NOT_ENABLED();

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient;

  // "How did it go?": taps only (well, ok, hard, or moved with a new date). Not an AI call, a session is enough.
  if (action === "outcome") {
    const { verifyAuth } = await import("@/lib/ai-quota.server");
    const auth = await timer.time("auth", () => verifyAuth(request));
    if (!auth.ok) return noStoreJson({ error: auth.message }, { status: auth.status });
    if (!(await rehearsalsEnabledFor(admin, auth.userId))) return NOT_ENABLED();
    if (!isRehearsalId(body.id)) return bad("invalid_id");
    const server = await import("@/lib/rehearsals.server");
    let row: Awaited<ReturnType<typeof server.loadRehearsalById>>;
    try {
      row = await server.loadRehearsalById(admin, auth.userId, body.id);
    } catch {
      return noStoreJson({ error: "failed" }, { status: 500 });
    }
    if (!row) return noStoreJson({ error: "not_found" }, { status: 404 });
    // The date belongs to the journey: "moved" is refused for a journey step (the app opens the journey's date sheet).
    if (body.choice === "moved" && server.isJourneyRow(row))
      return noStoreJson({ error: "journey_dated" }, { status: 409 });
    // "Future" is the learner's own calendar day, not the server's UTC one.
    const { readLearnerTimeZone } = await import("@/lib/learner-time-zone.server");
    const { localDay } = await import("@/lib/local-day");
    const today = localDay(Date.now(), await readLearnerTimeZone(admin, auth.userId));
    const applied = applyOutcome(
      { status: row.status, eventKind: row.event_kind },
      body.choice,
      body.newDate,
      today,
    );
    if (!applied.ok) {
      if (applied.error === "closed") return noStoreJson({ error: "closed" }, { status: 409 });
      return bad(applied.error);
    }
    const { data, error } =
      applied.action === "move"
        ? await admin.rpc("move_rehearsal", {
            _user_id: auth.userId,
            _id: body.id,
            _event_date: applied.eventDate,
          })
        : await admin.rpc("close_rehearsal", {
            _user_id: auth.userId,
            _id: body.id,
            _outcome: applied.outcome,
            _memory_text: applied.memoryText,
          });
    if (error?.code === "P0001" && /rehearsal_closed/.test(error.message ?? ""))
      return noStoreJson({ error: "closed" }, { status: 409 });
    if (isNotFound(error)) return noStoreJson({ error: "not_found" }, { status: 404 });
    if (error) return noStoreJson({ error: "failed" }, { status: 500 });
    const { recordRehearsalUsage } = await import("@/lib/rehearsal-usage.server");
    await recordRehearsalUsage("rehearsal_outcome", { choice: body.choice as OutcomeChoice });
    try {
      return noStoreJson({
        rehearsal: await server.toRehearsalWithJourney(admin, auth.userId, data as never),
      });
    } catch {
      return noStoreJson({ error: "failed" }, { status: 500 });
    }
  }

  // "Add a date" after creation: an adjust that carries only { id, eventDate } (a date or null) moves the date and
  // nothing else. It is not an AI call (no consent, no quota, no new brief), so a quick-start brief stays as it is.
  if (
    action === "adjust" &&
    "eventDate" in body &&
    body.eventKind === undefined &&
    body.counterpart === undefined &&
    body.worries === undefined
  ) {
    const { verifyAuth } = await import("@/lib/ai-quota.server");
    const auth = await timer.time("auth", () => verifyAuth(request));
    if (!auth.ok) return noStoreJson({ error: auth.message }, { status: auth.status });
    if (!(await rehearsalsEnabledFor(admin, auth.userId))) return NOT_ENABLED();
    if (!isRehearsalId(body.id)) return bad("invalid_id");
    const date = body.eventDate === "" ? null : body.eventDate;
    if (date !== null && !isCalendarDate(date)) return bad("invalid_event_date");
    const { readLearnerTimeZone } = await import("@/lib/learner-time-zone.server");
    const { localDay } = await import("@/lib/local-day");
    const today = localDay(Date.now(), await readLearnerTimeZone(admin, auth.userId));
    if (date !== null && date < today) return bad("invalid_event_date");
    // A journey step's date belongs to the journey: refused, whatever the date (nothing is written).
    const { loadRehearsalById, isJourneyRow } = await import("@/lib/rehearsals.server");
    try {
      const current = await loadRehearsalById(admin, auth.userId, body.id);
      if (current && isJourneyRow(current))
        return noStoreJson({ error: "journey_dated" }, { status: 409 });
    } catch {
      // A failed read is not "an ordinary row": nothing is written.
      return noStoreJson({ error: "failed" }, { status: 500 });
    }
    // An overdue active rehearsal ends first, so moving its date cannot bring it back: move_rehearsal then finds
    // nothing active and the answer is 404.
    const { closeStaleRehearsals } = await import("@/lib/rehearsals.server");
    await closeStaleRehearsals(admin, auth.userId);
    const { data, error } = await admin.rpc("move_rehearsal", {
      _user_id: auth.userId,
      _id: body.id,
      _event_date: date,
    });
    if (isNotFound(error)) return noStoreJson({ error: "not_found" }, { status: 404 });
    if (error) return noStoreJson({ error: "failed" }, { status: 500 });
    const { toRehearsal } = await import("@/lib/rehearsals.server");
    return noStoreJson({ rehearsal: toRehearsal(data as never) });
  }

  // Cancel and delete are not AI calls: a session is enough, no consent or quota.
  if (action === "cancel" || action === "delete") {
    const { verifyAuth } = await import("@/lib/ai-quota.server");
    const auth = await timer.time("auth", () => verifyAuth(request));
    if (!auth.ok) return noStoreJson({ error: auth.message }, { status: auth.status });
    // No switch check here: a learner can always cancel or delete their own rehearsal, whatever the switches say.
    if (!isRehearsalId(body.id)) return bad("invalid_id");
    if (action === "cancel") {
      const { data, error } = await admin.rpc("cancel_rehearsal", {
        _user_id: auth.userId,
        _id: body.id,
      });
      if (isNotFound(error)) return noStoreJson({ error: "not_found" }, { status: 404 });
      if (error) return noStoreJson({ error: "failed" }, { status: 500 });
      const { toRehearsalWithJourney } = await import("@/lib/rehearsals.server");
      try {
        return noStoreJson({
          rehearsal: await toRehearsalWithJourney(admin, auth.userId, data as never),
        });
      } catch {
        return noStoreJson({ error: "failed" }, { status: 500 });
      }
    }
    // The one memory line "How did it go?" left for it goes first (its key is `rehearsal:<id>`; scoped to the caller,
    // so it is a no-op for an id that is not theirs). A failure here leaves the rehearsal in place to be retried.
    const memory = await admin
      .from("tutor_memory")
      .delete()
      .eq("user_id", auth.userId)
      .eq("memory_key", `rehearsal:${body.id}`);
    if (memory.error) return noStoreJson({ error: "failed" }, { status: 500 });
    // The learner's own row only. The free marker is a different table and stays.
    const { data, error } = await admin
      .from("rehearsals")
      .delete()
      .eq("id", body.id)
      .eq("user_id", auth.userId)
      .select("id");
    if (error) return noStoreJson({ error: "failed" }, { status: 500 });
    if (!data || data.length === 0) return noStoreJson({ error: "not_found" }, { status: 404 });
    return noStoreJson({ ok: true });
  }

  // create and adjust: auth, the AI switch and consent now; the brief's quota only once the request is accepted.
  const { authorizeAiRequest } = await import("@/lib/ai-consent.server");
  const access = await timer.time("auth", () =>
    authorizeAiRequest(request, "rehearsal_brief", { route: "rehearsal", deferQuota: true }),
  );
  if (!access.ok) return access.response;
  const { userId } = access;
  if (!(await rehearsalsEnabledFor(admin, userId))) return NOT_ENABLED();

  if (action === "adjust" && !isRehearsalId(body.id)) return bad("invalid_id");
  // A journey step's brief is hand-written and belongs to its journey: no adjust of any kind reaches the model, the
  // quota or the database (an adjust would replace the brief with a model-written one). Refused before any of them.
  if (action === "adjust") {
    const { loadRehearsalById, isJourneyRow } = await import("@/lib/rehearsals.server");
    try {
      const current = await loadRehearsalById(admin, userId, body.id as string);
      if (current && isJourneyRow(current))
        return noStoreJson({ error: "journey_owned" }, { status: 409 });
    } catch {
      return noStoreJson({ error: "failed" }, { status: 500 });
    }
  }
  // A quick-start names a preset instead of carrying intake text: its kind, counterpart and brief are all fixed content.
  const quickStart = action === "create" && body.preset !== undefined && body.preset !== null;
  let presetId: PresetId | null = null;
  let checked: ReturnType<typeof validateIntake>;
  if (quickStart) {
    if (!isPresetId(body.preset)) return bad("invalid_preset");
    presetId = body.preset;
    // The course and the date are the only learner input; the rest of the intake is the preset's.
    const fixed = presetIntake(presetId, "en", null);
    checked = validateIntake({
      course: body.course,
      eventKind: fixed.eventKind,
      eventDate: body.eventDate,
      counterpart: fixed.counterpart,
    });
  } else {
    checked = validateIntake(body);
  }
  if (!checked.ok) return bad(checked.error);
  const intake: Intake = checked.value;

  // The learner's own words go through the same blocked-term filter as the model's. It fails closed. A quick-start has
  // none: its counterpart and brief are our own fixed text.
  if (!quickStart) {
    const texts = [intake.counterpart, ...(intake.worries ? [intake.worries] : [])];
    const verdicts = await filterModelOutputs(texts, {
      check: makeBlockedTermCheck(supabaseAdmin),
      course: intake.course,
      route: "rehearsal",
    });
    if (verdicts.some(Boolean)) return bad("blocked_text");
  }

  const server = await import("@/lib/rehearsals.server");
  let decision: ReturnType<typeof canCreateRehearsal> = "ok_pro";
  if (action === "create") {
    const { proStateFor } = await import("@/lib/call-recap.server");
    const state = await proStateFor(userId);
    const proKind = state === "active" ? "pro" : state === "inactive" ? "free" : "unavailable";
    let freeUsed = false;
    try {
      freeUsed = state === "inactive" ? await server.hasUsedFreeRehearsal(admin, userId) : false;
      decision = canCreateRehearsal(proKind, freeUsed);
    } catch {
      decision = "retry";
    }
    if (decision === "retry") return noStoreJson({ error: "retry" }, { status: 503 });
    if (decision === "paywall") {
      await recordPaywall("free_used");
      return noStoreJson({ error: "paywall", reason: "free_used" }, { status: 402 });
    }
    // A rehearsal that ran out of time ends first, so it neither blocks this one nor counts as active.
    await server.closeStaleRehearsals(admin, userId);
    // The friendly pre-check, BEFORE any brief is written: a refused create costs no model call and no quota. The
    // database (create_rehearsal's count under a per-learner lock) stays the authority.
    let activeCount: number;
    try {
      // Journey steps sit outside the cap (create_rehearsal does the same count under its lock): only ordinary rows.
      activeCount = server.countsAgainstCap(
        await server.loadActiveRehearsals(admin, userId, intake.course),
      );
    } catch {
      return noStoreJson({ error: "failed" }, { status: 500 });
    }
    decision = canCreateRehearsal(proKind, freeUsed, activeCount);
    if (decision === "pro_needed") {
      await recordPaywall("pro_needed");
      return noStoreJson({ error: "paywall", reason: "pro_needed" }, { status: 402 });
    }
    if (decision === "limit_reached") {
      await recordLimitReached("pre_check");
      return noStoreJson(
        { error: "limit_reached", limit: MAX_ACTIVE_PRO, active: activeCount },
        { status: 409 },
      );
    }
    if (decision === "paywall") {
      await recordPaywall("free_used");
      return noStoreJson({ error: "paywall", reason: "free_used" }, { status: 402 });
    }
  } else {
    await server.closeStaleRehearsals(admin, userId);
  }

  // A quick-start writes no brief: no quota is spent and no model is called.
  let brief: RehearsalBrief;
  if (presetId) {
    brief = presetBrief(presetId, intake.course);
  } else {
    const refused = await access.chargeQuota?.();
    if (refused) return refused;
    brief = await timer.time("brief", () =>
      server.generateBrief(admin, {
        apiKey: resolveLlmApiKey() ?? null,
        model: resolveLlmChatModel(),
        userId,
        intake,
        signal: request.signal,
      }),
    );
  }

  const { data, error } =
    action === "create"
      ? await admin.rpc("create_rehearsal", {
          _user_id: userId,
          _course: intake.course,
          _event_kind: intake.eventKind,
          _event_date: intake.eventDate,
          _counterpart: intake.counterpart,
          _worries: intake.worries,
          _brief: brief,
          _free: decision === "ok_free",
          _max_active: maxActiveFor(decision as "ok_free" | "ok_pro"),
        })
      : await admin.rpc("adjust_rehearsal", {
          _user_id: userId,
          _id: body.id,
          _event_kind: intake.eventKind,
          _event_date: intake.eventDate,
          _counterpart: intake.counterpart,
          _worries: intake.worries,
          _brief: brief,
        });
  if (isFreeUsed(error)) {
    await recordPaywall("free_used");
    return noStoreJson({ error: "paywall", reason: "free_used" }, { status: 402 });
  }
  // Lost a race for the last slot (a double tap, or phone plus web): the pre-check passed for both, the database let one.
  if (isLimitReached(error)) {
    await recordLimitReached("race");
    const limit = maxActiveFor(decision as "ok_free" | "ok_pro");
    return noStoreJson({ error: "limit_reached", limit, active: limit }, { status: 409 });
  }
  if (isActiveExists(error)) return noStoreJson({ error: "active_exists" }, { status: 409 });
  if (isNotFound(error)) return noStoreJson({ error: "not_found" }, { status: 404 });
  if (error) {
    console.error(JSON.stringify({ event: "rehearsal_write_failed", action }));
    return noStoreJson({ error: "failed" }, { status: 500 });
  }
  if (action === "create") {
    const { recordRehearsalUsage } = await import("@/lib/rehearsal-usage.server");
    await recordRehearsalUsage("rehearsal_created", {
      source: presetId ? "quick_start" : "intake",
    });
  }
  return noStoreJson({ rehearsal: server.toRehearsal(data as never) });
}

export const Route = createFileRoute("/api/rehearsal")({
  server: {
    handlers: {
      GET: ({ request }) =>
        timedRoute("rehearsal-get", async (timer) => {
          const course = new URL(request.url).searchParams.get("course");
          if (!course || !isCourse(course)) return bad("invalid_course");
          const { verifyAuth } = await import("@/lib/ai-quota.server");
          const auth = await timer.time("auth", () => verifyAuth(request));
          if (!auth.ok) return noStoreJson({ error: auth.message }, { status: auth.status });
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          // Reading is always allowed, so a learner can see (and then delete) what they have even when rehearsals are off
          // for them or for everyone. When off, nothing new is offered: the free rehearsal is not available.
          const on = await rehearsalsEnabledFor(supabaseAdmin, auth.userId);
          const { loadRehearsalState, hectorAvailableFor } =
            await import("@/lib/rehearsals.server");
          try {
            const state = await loadRehearsalState(
              supabaseAdmin as unknown as import("@supabase/supabase-js").SupabaseClient,
              auth.userId,
              course as Course,
              // Journey steps are for builds that ask (?v=4); older ones never see them.
              { journeyAware: new URL(request.url).searchParams.get("v") === "4" },
            );
            // Hector is offered only with an active rehearsal and rehearsals on. One RevenueCat read per state load; the
            // run's own start (POST /api/chat) is what decides, once.
            const hectorAvailable =
              on && state.actives.length > 0 ? await hectorAvailableFor(auth.userId) : null;
            return noStoreJson(
              on
                ? { ...state, hectorAvailable }
                : { ...state, freeAvailable: false, hectorAvailable },
            );
          } catch {
            return noStoreJson({ error: "failed" }, { status: 500 });
          }
        }),
      POST: ({ request }) =>
        timedRoute("rehearsal", async (timer) => {
          return handlePost(request, timer);
        }),
    },
  },
});
