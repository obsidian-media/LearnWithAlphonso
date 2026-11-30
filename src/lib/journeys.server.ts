import type { SupabaseClient } from "@supabase/supabase-js";
import type { Course } from "@/data/course-meta";
import {
  canStartJourneyStep,
  isCalendarDay,
  isStartableStep,
  validAnchorDate,
  deriveStepStatus,
  type StepProgress,
} from "./journey-rules";
import { planJourney, type PlanStep } from "./journey-plan";
import { makeBlockedTermCheck } from "./ai-safety";
import { validShareLabel } from "./journey-share";
import { newShareToken, shareUrl } from "./journey-share.server";
import {
  findJourneyTemplate,
  journeyReviewKind,
  servedTemplates,
  JOURNEY_KEY_PATTERN,
  type JourneyStepTemplate,
  type JourneyTemplate,
} from "./journey-templates";
import { journeyPreviewFor, journeysEnabledFor } from "./journeys-flag";
import { recordJourneyUsage } from "./journey-usage.server";
import { readLearnerTimeZone } from "./learner-time-zone.server";
import { localDay } from "./local-day";
import type { Rehearsal } from "./rehearsal-api";
import type { RehearsalBrief } from "./rehearsal-brief";
import { STAGE_BLURBS, STAGES, isRehearsalId, type EventKind } from "./rehearsal-rules";
import {
  closeStaleRehearsals,
  hectorAvailableFor,
  journeyFieldFor,
  loadJourneyTemplateIds,
  loadSummaryStats,
  toRehearsalWithJourney,
  type RehearsalRow,
} from "./rehearsals.server";

/**
 * The server half of Journeys (rehearsals v4): the state a learner's screens render (`GET /api/journey`) and the writes
 * (`POST /api/journey`). A journey step is an ordinary rehearsal with a label (journey_id, journey_step); the template
 * (the hand-written step list) is code, the learner's instance is the `journeys` row plus the rehearsals filed under it.
 *
 * Everything the screens show is computed here on every read (the plan, each step's state, who may start what): the apps
 * display it and never re-derive a date or a status. A read that cannot be answered THROWS, and the route answers 503
 * `retry`: an unreadable journey is not "no journey", an unreadable lesson list is not "no lessons done".
 *
 * `db` is the service-role client, typed loosely because the new tables are not in types.ts until it is regenerated.
 */
type Db = SupabaseClient;

export type JourneyRow = {
  id: string;
  user_id: string;
  template_id: string;
  course: Course;
  anchor_date: string | null;
  skipped_steps: string[];
  status: "active" | "ended";
  created_at: string;
  ended_at: string | null;
};

export type JourneyStepOut = {
  key: string;
  position: number;
  title: string;
  kind: "rehearsal" | "lesson";
  status: "done" | "current" | "later" | "skipped";
  stagesDone: 0 | 1 | 2 | 3;
  stagesTotal: 3;
  around: string | null;
  from: string | null;
  due: boolean;
  access: "free" | "pro" | "open";
  rehearsalId: string | null;
  eventKind: EventKind | null;
  preview: {
    note: string;
    counterpart: string;
    phrases: { text: string; meaning: string }[];
    stageGoals: string[];
  } | null;
  lessons: { done: number; total: 3; nextLessonId: string | null } | null;
};

export type JourneyOut = {
  id: string;
  templateId: string;
  course: Course;
  title: string;
  variety: string;
  dateLabel: string;
  anchorDate: string | null;
  today: string;
  compressed: boolean;
  progress: { done: number; total: number };
  steps: JourneyStepOut[];
  next: { stepKey: string | null; state: "due" | "not_due" | "complete" };
  situations: { stepKey: string; title: string; from: string | null; helpsUnits: string[] }[];
  helpsWith: Record<string, string[]>;
  /** The share link's label, what it includes and when it lapses. Never the token or its hash (shares: a later task). */
  share: null | {
    label: string;
    include: { stages: boolean; phrases: boolean; dates: boolean };
    expiresAt: string;
  };
  draft: boolean;
};

export type JourneyAvailable = {
  id: string;
  title: string;
  blurb: string;
  steps: number;
  variety: string;
  dateLabel: string;
  /** null when it cannot be told (the marker is unreadable, or Pro is unknown and the marker is used). */
  firstStepFree: boolean | null;
  draft: boolean;
};

export type JourneyState = {
  enabled: boolean;
  /** true | false | null: null is UNKNOWN (never free). */
  pro: boolean | null;
  otherCourseJourney: { course: Course; title: string } | null;
  available: JourneyAvailable[];
  journey: JourneyOut | null;
};

/** A template that is not approved with a recorded review (a named native reviewer or an AI-panel report) is a draft (shown to preview accounts only). */
const isDraft = (t: JourneyTemplate): boolean =>
  !(t.status === "approved" && journeyReviewKind(t.review) !== null);

/** The steps a learner sees: retired ones are hidden (their keys are never reused). */
const visibleSteps = (t: JourneyTemplate): JourneyStepTemplate[] =>
  t.steps.filter((s) => !s.retired);

// ---------------------------------------------------------------------------------------------------------------- reads

export async function loadActiveJourney(db: Db, userId: string): Promise<JourneyRow | null> {
  const { data, error } = await db
    .from("journeys")
    .select("*")
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new Error("journeys read failed");
  return (data as JourneyRow | null) ?? null;
}

/** One of the learner's own journeys by id, whatever its status; null for an unknown id or someone else's. */
export async function loadJourneyById(
  db: Db,
  userId: string,
  id: string,
): Promise<JourneyRow | null> {
  const { data, error } = await db
    .from("journeys")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("journeys read failed");
  return (data as JourneyRow | null) ?? null;
}

/** The learner's completed lesson ids for a course. The one reader the path uses (lesson_completions); a failure throws. */
async function loadCompletedLessons(db: Db, userId: string, course: Course): Promise<Set<string>> {
  const { data, error } = await db
    .from("lesson_completions")
    .select("lesson_id")
    .eq("user_id", userId)
    .eq("language", course);
  if (error) throw new Error("lesson_completions read failed");
  return new Set(((data ?? []) as { lesson_id: string }[]).map((r) => r.lesson_id));
}

/** Has the learner already used their free first journey step, ever? A failed read THROWS (it is not "unused"). */
export async function hasUsedFreeJourneyStep(db: Db, userId: string): Promise<boolean> {
  const { data, error } = await db
    .from("journey_free_used")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("journey_free_used read failed");
  return data !== null && data !== undefined;
}

/** The learner's own calendar day. A zone that cannot be read throws: a day is never booked from a zone never read. */
async function learnerToday(db: Db, userId: string): Promise<string> {
  const zone = await readLearnerTimeZone(db, userId, { strict: true });
  return localDay(Date.now(), zone);
}

// ------------------------------------------------------------------------------------------------------ the derived view

type StepView = {
  step: JourneyStepTemplate;
  position: number;
  progress: StepProgress;
  /** non-hard-mode stages done, the best of the step's rehearsals (0 for a lesson step) */
  stagesDone: number;
  /** the step's ACTIVE rehearsal, found by (journey_id, journey_step): never "the first active" */
  rehearsalId: string | null;
  lessonsDone: number;
  nextLessonId: string | null;
};

export type JourneyContext = {
  row: JourneyRow;
  template: JourneyTemplate | null;
  today: string;
  steps: StepView[];
};

/** A rehearsal's outcome tap ("well" | "ok" | "hard" | "moved" | "none"), or null. */
const outcomeChoice = (outcome: unknown): string | null => {
  const c = (outcome as { choice?: unknown } | null)?.choice;
  return typeof c === "string" ? c : null;
};

/**
 * Everything the plan and the step states are derived from, read once: the journey's rehearsals (any status), how many
 * stages each finished (non-hard-mode, distinct: the same count as `stageProgress` and the SQL), and the lessons the
 * learner completed. Any failed read throws.
 */
export async function loadJourneyContext(
  db: Db,
  userId: string,
  row: JourneyRow,
  today: string,
): Promise<JourneyContext> {
  const template = findJourneyTemplate(row.template_id);
  if (!template) return { row, template: null, today, steps: [] };
  const visible = visibleSteps(template);
  const needsLessons = visible.some((s) => s.kind === "lesson");
  const rowsRes = await db
    .from("rehearsals")
    .select("*")
    .eq("user_id", userId)
    .eq("journey_id", row.id);
  if (rowsRes.error) throw new Error("rehearsals read failed");
  const rows = (rowsRes.data ?? []) as RehearsalRow[];
  const [stats, completed] = await Promise.all([
    loadSummaryStats(
      db,
      userId,
      rows.map((r) => r.id),
    ),
    needsLessons
      ? loadCompletedLessons(db, userId, row.course)
      : Promise.resolve(new Set<string>()),
  ]);
  const skipped = new Set(row.skipped_steps ?? []);
  const steps = visible.map((step, i): StepView => {
    const position = i + 1;
    if (step.kind === "lesson") {
      const done = step.lessonIds.filter((id) => completed.has(id));
      const finished = done.length === step.lessonIds.length;
      return {
        step,
        position,
        progress: finished ? "done" : skipped.has(step.key) ? "skipped" : "open",
        stagesDone: 0,
        rehearsalId: null,
        lessonsDone: done.length,
        nextLessonId: step.lessonIds.find((id) => !completed.has(id)) ?? null,
      };
    }
    const mine = rows.filter((r) => r.journey_step === step.key);
    const withStages = mine.map((r) => ({
      status: r.status,
      outcomeChoice: outcomeChoice(r.outcome),
      stagesDone: Math.min(3, stats.get(r.id)?.stagesDone ?? 0),
    }));
    const derived = deriveStepStatus(withStages);
    const active = mine.find((r) => r.status === "active") ?? null;
    return {
      step,
      position,
      progress: derived === "done" ? "done" : skipped.has(step.key) ? "skipped" : "open",
      stagesDone: Math.max(0, ...withStages.map((r) => r.stagesDone)),
      rehearsalId: active?.id ?? null,
      lessonsDone: 0,
      nextLessonId: null,
    };
  });
  return { row, template, today, steps };
}

/**
 * The plan for a context and an anchor date. A malformed stored date or day must never fail a whole read: planJourney
 * throws RangeError on one, so it is validated first and any throw falls back to the undated plan (`anchorOk: false`).
 */
export function planFor(
  ctx: Pick<JourneyContext, "today" | "steps">,
  anchor: string | null,
): { compressed: boolean; steps: PlanStep[]; anchorOk: boolean } {
  const run = (a: string | null) =>
    planJourney({
      today: ctx.today,
      anchor: a,
      steps: ctx.steps.map((s) => ({
        key: s.step.key,
        offsetDays: s.step.offsetDays,
        progress: s.progress,
        kind: s.step.kind,
      })),
    });
  try {
    if (anchor !== null && isCalendarDay(anchor) && isCalendarDay(ctx.today)) {
      return { ...run(anchor), anchorOk: true };
    }
    if (anchor === null) return { ...run(null), anchorOk: true };
  } catch {
    // Fall through to the undated plan.
  }
  try {
    return { ...run(null), anchorOk: false };
  } catch {
    return {
      compressed: false,
      anchorOk: false,
      steps: ctx.steps.map((s) => ({
        key: s.step.key,
        around: null,
        from: null,
        due: true,
        eventDate: null,
      })),
    };
  }
}

/** A journey is complete when every visible step is done or skipped (a retired template has no steps, so it is). */
export const journeyComplete = (ctx: Pick<JourneyContext, "steps">): boolean =>
  ctx.steps.every((s) => s.progress !== "open");

function stepAccess(
  s: StepView,
  pro: boolean | null,
  freeUsed: boolean | null,
): JourneyStepOut["access"] {
  // Whatever the learner already has or is done with stays open to them: a lapse takes nothing away.
  if (s.progress !== "open" || s.rehearsalId !== null) return "open";
  // Unknown Pro is NEVER read as free: no lock, no chip, Start is allowed and the server answers.
  if (pro !== false) return "open";
  if (s.position !== 1) return "pro";
  if (freeUsed === null) return "open";
  return freeUsed ? "pro" : "free";
}

const PHRASES_PREVIEWED = 3;

function stepOut(
  s: StepView,
  status: JourneyStepOut["status"],
  plan: PlanStep,
  pro: boolean | null,
  freeUsed: boolean | null,
): JourneyStepOut {
  const t = s.step;
  const open = status === "current" || status === "later";
  return {
    key: t.key,
    position: s.position,
    title: t.title,
    kind: t.kind,
    status,
    stagesDone: Math.min(3, Math.max(0, s.stagesDone)) as 0 | 1 | 2 | 3,
    stagesTotal: 3,
    around: plan.around,
    from: plan.from,
    due: open && plan.due,
    access: stepAccess(s, pro, freeUsed),
    rehearsalId: s.rehearsalId,
    eventKind: t.kind === "rehearsal" ? t.eventKind : null,
    preview:
      t.kind === "rehearsal" && open && s.rehearsalId === null
        ? {
            note: t.note,
            counterpart: t.counterpart,
            phrases: t.content.keyPhrases.slice(0, PHRASES_PREVIEWED).map((p) => ({
              text: p.text,
              meaning: p.meaning,
            })),
            stageGoals: STAGES.map((st) => STAGE_BLURBS[st]),
          }
        : null,
    lessons:
      t.kind === "lesson" ? { done: s.lessonsDone, total: 3, nextLessonId: s.nextLessonId } : null,
  };
}

/**
 * What the screens may know about a journey's share link: its label, what it includes and when it lapses, copied field
 * by field. A raw row is never spread into a response, so a token or its hash can never ride along.
 */
export function shareOut(raw: unknown): JourneyOut["share"] {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const inc = (r.include ?? {}) as Record<string, unknown>;
  if (typeof r.label !== "string" || typeof r.expiresAt !== "string") return null;
  return {
    label: r.label,
    include: {
      stages: inc.stages === true,
      phrases: inc.phrases === true,
      dates: inc.dates === true,
    },
    expiresAt: r.expiresAt,
  };
}

/** The journey as the screens render it. Pure given a context. `share` is the learner's share link (a later task). */
export function journeyOut(
  ctx: JourneyContext,
  pro: boolean | null,
  freeUsed: boolean | null,
  share?: unknown,
): JourneyOut {
  const { row, template, today } = ctx;
  if (!template) {
    // A retired or unknown template: the journey still shows (so it can be ended or deleted), with no steps.
    return {
      id: row.id,
      templateId: row.template_id,
      course: row.course,
      title: "",
      variety: "",
      dateLabel: "",
      anchorDate: null,
      today,
      compressed: false,
      progress: { done: 0, total: 0 },
      steps: [],
      next: { stepKey: null, state: "complete" },
      situations: [],
      helpsWith: {},
      share: null,
      draft: false,
    };
  }
  const plan = planFor(ctx, row.anchor_date);
  const firstOpen = ctx.steps.findIndex((s) => s.progress === "open");
  const steps = ctx.steps.map((s, i) => {
    const status: JourneyStepOut["status"] =
      s.progress === "done"
        ? "done"
        : s.progress === "skipped"
          ? "skipped"
          : i === firstOpen
            ? "current"
            : "later";
    return stepOut(s, status, plan.steps[i], pro, freeUsed);
  });
  const openSteps = ctx.steps.filter((s) => s.progress === "open");
  const planOf = (key: string) => plan.steps.find((p) => p.key === key) as PlanStep;
  const helpsWith: Record<string, string[]> = {};
  for (const s of openSteps) {
    for (const unit of s.step.helpsUnits) (helpsWith[unit] ??= []).push(s.step.title);
  }
  const current = firstOpen >= 0 ? ctx.steps[firstOpen] : null;
  return {
    id: row.id,
    templateId: row.template_id,
    course: row.course,
    title: template.title,
    variety: template.variety,
    dateLabel: template.dateLabel,
    anchorDate: plan.anchorOk ? row.anchor_date : null,
    today,
    compressed: plan.compressed,
    progress: { done: steps.filter((s) => s.status === "done").length, total: steps.length },
    steps,
    next: current
      ? { stepKey: current.step.key, state: planOf(current.step.key).due ? "due" : "not_due" }
      : { stepKey: null, state: "complete" },
    situations: openSteps.slice(0, 3).map((s) => ({
      stepKey: s.step.key,
      title: s.step.title,
      from: planOf(s.step.key).from,
      helpsUnits: [...s.step.helpsUnits],
    })),
    helpsWith,
    share: shareOut(share),
    draft: isDraft(template),
  };
}

function firstStepFreeFor(pro: boolean | null, freeUsed: boolean | null): boolean | null {
  if (pro === true) return true;
  if (freeUsed === null) return null;
  if (!freeUsed) return true;
  // Used. Only a learner known to be free is told "no"; unknown Pro is unknown, never "no".
  return pro === false ? false : null;
}

/** The learner's live share link as { label, include, expiresAt } (never a token or hash), or null. THROWS when unreadable. */
async function loadLiveShare(db: Db, userId: string, journeyId: string): Promise<unknown> {
  const { data, error } = await db.rpc("live_journey_share", {
    _user_id: userId,
    _journey_id: journeyId,
  });
  if (error) throw new Error("share read failed");
  return data ?? null;
}

/**
 * The state `GET /api/journey` answers. THROWS when something it needs cannot be read (the route answers 503 `retry`,
 * with no `journey` key): never `journey: null` for a read that failed. The Pro read is bounded and answers null (unknown)
 * on a slow or failed read, never false.
 */
export async function loadJourneyState(
  db: Db,
  userId: string,
  course: Course,
): Promise<JourneyState> {
  // An overdue rehearsal ends first (never throws), so the steps' states are current.
  await closeStaleRehearsals(db, userId);
  const [enabled, row] = await Promise.all([
    journeysEnabledFor(db, userId),
    loadActiveJourney(db, userId),
  ]);
  const preview = journeyPreviewFor(userId);
  const templates = enabled ? servedTemplates(course, preview) : [];

  let ctx: JourneyContext | null = null;
  let share: unknown = null;
  if (row) {
    ctx = await loadJourneyContext(db, userId, row, await learnerToday(db, userId));
    share = await loadLiveShare(db, userId, row.id);
  }

  // Nothing to show: no Pro read and no marker read (a RevenueCat call per idle Learn load would be waste).
  const show = templates.length > 0 || ctx !== null;
  const [pro, freeUsed] = show
    ? await Promise.all([
        hectorAvailableFor(userId),
        hasUsedFreeJourneyStep(db, userId).catch((): null => null),
      ])
    : [null, null];

  return {
    enabled,
    pro,
    otherCourseJourney:
      row && row.course !== course
        ? { course: row.course, title: ctx?.template?.title ?? "" }
        : null,
    available: templates.map((t) => ({
      id: t.id,
      title: t.title,
      blurb: t.blurb,
      steps: visibleSteps(t).length,
      variety: t.variety,
      dateLabel: t.dateLabel,
      firstStepFree: firstStepFreeFor(pro, freeUsed),
      draft: isDraft(t),
    })),
    journey: ctx ? journeyOut(ctx, pro, freeUsed, share) : null,
  };
}

// ------------------------------------------------------------------------------------------------------------- the brief

/**
 * The hand-written brief of a journey step: no model call and no quota (the same idea as a quick-start preset). `preset`
 * is a non-preset string (`journey:<template>:<step>`) so nothing mistakes it for a registered preset; `variety` is
 * the language variety the step is written in.
 */
export function journeyStepBrief(
  template: JourneyTemplate,
  step: Extract<JourneyStepTemplate, { kind: "rehearsal" }>,
): RehearsalBrief {
  const c = step.content;
  return {
    setting: c.setting,
    persona: { role: c.role, tone: c.tone },
    keyPhrases: c.keyPhrases.map((p) => p.text),
    coreExchanges: [...c.coreExchanges],
    hardMoments: c.hardMoments.map((h) => ({ id: h.id, label: h.label, prompt: h.prompt })),
    preset: `journey:${template.id}:${step.key}`,
    opener: c.opener,
    keyPhraseMeanings: c.keyPhrases.map((p) => p.meaning),
    variety: template.variety,
  };
}

// ----------------------------------------------------------------------------------------------------------------- writes

type Out = { status: number; body: unknown };
const out = (status: number, body: unknown): Out => ({ status, body });
const bad = (error: string): Out => out(400, { error });
const RETRY: Out = out(503, { error: "retry" });

type RpcError = { message?: string; code?: string } | null;
const isNotFound = (e: RpcError) => e?.code === "P0002";
const isUnique = (e: RpcError) => e?.code === "23505";
const isMessage = (e: RpcError, re: RegExp) => e?.code === "P0001" && re.test(e.message ?? "");

/** The state after a write, for the course of the journey it concerned. A failure to read it is a retry. */
async function stateOut(db: Db, userId: string, course: Course): Promise<Out> {
  try {
    return out(200, await loadJourneyState(db, userId, course));
  } catch {
    return RETRY;
  }
}

const GATED = new Set(["start", "set_date", "start_step", "share_create"]);
const ACTIONS = new Set([
  "start",
  "set_date",
  "start_step",
  "skip",
  "unskip",
  "end",
  "delete",
  "share_create",
  "share_revoke",
]);

/**
 * `POST /api/journey`. Writes that start something (`start`, `set_date`, `start_step`) need journeys on for the account;
 * `skip`, `unskip`, `end` and `delete` are always allowed (a learner may always tidy or remove their own data). The
 * course of any rehearsal comes from the journey row, never from the request.
 */
export async function handleJourneyAction(
  db: Db,
  userId: string,
  body: Record<string, unknown>,
  /** The web origin the request came to; the share link is built on it. */
  origin = "",
): Promise<Out> {
  const action = body.action;
  if (typeof action !== "string" || !ACTIONS.has(action)) return bad("invalid_action");
  if (GATED.has(action) && !(await journeysEnabledFor(db, userId))) {
    return out(404, { error: "not_enabled" });
  }
  try {
    return await run(db, userId, action, body, origin);
  } catch {
    // A read that could not be answered: the learner retries, nothing is guessed.
    return RETRY;
  }
}

async function run(
  db: Db,
  userId: string,
  action: string,
  body: Record<string, unknown>,
  origin: string,
): Promise<Out> {
  if (action === "start") return startJourney(db, userId, body);

  // Every other action names a journey of the learner's own.
  if (!isRehearsalId(body.id)) return bad("invalid_id");
  const row = await loadJourneyById(db, userId, body.id);
  if (!row) return out(404, { error: "not_found" });
  const id = row.id;

  if (action === "delete") {
    const { error } = await db.rpc("delete_journey", { _user_id: userId, _journey_id: id });
    if (isNotFound(error)) return out(404, { error: "not_found" });
    if (error) return out(500, { error: "failed" });
    await recordJourneyUsage("journey_ended", { reason: "deleted" });
    return stateOut(db, userId, row.course);
  }

  if (action === "share_revoke") {
    // Always allowed, switches ignored, safe to repeat (an ended journey's links are already revoked).
    const { error } = await db.rpc("revoke_journey_share", { _user_id: userId, _journey_id: id });
    if (error) return out(500, { error: "failed" });
    await recordJourneyUsage("journey_share", { action: "revoked" });
    return stateOut(db, userId, row.course);
  }

  if (row.status !== "active") return out(404, { error: "not_found" });

  if (action === "share_create") return createShare(db, userId, row, body, origin);

  if (action === "end") {
    const { error } = await db.rpc("end_journey", { _user_id: userId, _journey_id: id });
    if (isNotFound(error)) return out(404, { error: "not_found" });
    if (error) return out(500, { error: "failed" });
    await recordJourneyUsage("journey_ended", { reason: "changed" });
    return stateOut(db, userId, row.course);
  }

  if (action === "skip" || action === "unskip") {
    const key = body.stepKey;
    const template = findJourneyTemplate(row.template_id);
    if (
      typeof key !== "string" ||
      !JOURNEY_KEY_PATTERN.test(key) ||
      !template ||
      !visibleSteps(template).some((s) => s.key === key)
    ) {
      return bad("invalid_step");
    }
    const { error } = await db.rpc("skip_journey_step", {
      _user_id: userId,
      _journey_id: id,
      _step_key: key,
      _skip: action === "skip",
    });
    if (isNotFound(error)) return out(404, { error: "not_found" });
    // A ninth skipped key (the table's CHECK) cannot come from a valid step key, but it is never a raw 500.
    if (error?.code === "23514") return bad("invalid_step");
    if (error) return out(500, { error: "failed" });
    return stateOut(db, userId, row.course);
  }

  if (action === "set_date") return setDate(db, userId, row, body);
  return startStep(db, userId, row, body);
}

const SHARE_DEFAULTS = { stages: true, phrases: true, dates: false };

/**
 * Makes the learner's share link (replacing any earlier one). The token is generated here, hashed here, and only the hash
 * is sent to the database; the URL in the answer is the one place the token ever exists. Nothing on this path logs, records
 * or echoes the token, the label or the hash.
 */
async function createShare(
  db: Db,
  userId: string,
  row: JourneyRow,
  body: Record<string, unknown>,
  origin: string,
): Promise<Out> {
  const label = validShareLabel(body.label === undefined ? "" : (body.label as string));
  if (!label.ok) return bad("invalid_label");
  const raw = body.include;
  if (raw !== undefined && (typeof raw !== "object" || raw === null || Array.isArray(raw))) {
    return bad("invalid_include");
  }
  const given = (raw ?? {}) as Record<string, unknown>;
  const include = { ...SHARE_DEFAULTS };
  for (const k of ["stages", "phrases", "dates"] as const) {
    if (given[k] === undefined) continue;
    if (typeof given[k] !== "boolean") return bad("invalid_include");
    include[k] = given[k] as boolean;
  }
  if (label.value !== "") {
    let blocked: boolean[];
    try {
      blocked = await makeBlockedTermCheck(db)([label.value]);
    } catch {
      // The check could not answer: fail closed, the learner retries.
      return RETRY;
    }
    if (blocked.length !== 1 || blocked[0] !== false) return bad("blocked_text");
  }
  const { token, hash } = newShareToken();
  const { data, error } = await db.rpc("create_journey_share", {
    _user_id: userId,
    _journey_id: row.id,
    _token_hash: hash,
    _label: label.value,
    _include: include,
  });
  if (isNotFound(error)) return out(404, { error: "not_found" });
  if (error || data === null || typeof data !== "object") return out(500, { error: "failed" });
  const expiresAt = (data as { expiresAt?: unknown }).expiresAt;
  if (typeof expiresAt !== "string") return out(500, { error: "failed" });
  await recordJourneyUsage("journey_share", { action: "created" });
  return out(200, { url: shareUrl(token, origin), expiresAt });
}

/** The anchor a request asks for: a date within the allowed window, or null for "not sure yet". */
function parseAnchor(
  today: string,
  v: unknown,
): { ok: true; value: string | null } | { ok: false } {
  if (v === null) return { ok: true, value: null };
  return validAnchorDate(today, v) ? { ok: true, value: v as string } : { ok: false };
}

async function startJourney(db: Db, userId: string, body: Record<string, unknown>): Promise<Out> {
  const templateId = body.templateId;
  const template = typeof templateId === "string" ? findJourneyTemplate(templateId) : null;
  // A draft is startable only by a preview account (the same filter as the list the learner was shown).
  if (
    !template ||
    !servedTemplates(template.course, journeyPreviewFor(userId)).includes(template)
  ) {
    return out(404, { error: "unknown_template" });
  }
  const today = await learnerToday(db, userId);
  const anchor = parseAnchor(today, body.anchorDate === undefined ? null : body.anchorDate);
  if (!anchor.ok) return bad("invalid_date");

  await closeStaleRehearsals(db, userId);
  const existing = await loadActiveJourney(db, userId);
  let replaced = false;
  if (existing) {
    // An unfinished journey is never replaced silently: the client asks, then ends it first. A finished one is.
    const ctx = await loadJourneyContext(db, userId, existing, today);
    if (!journeyComplete(ctx)) return out(409, { error: "journey_exists" });
    const ended = await db.rpc("end_journey", { _user_id: userId, _journey_id: existing.id });
    if (ended.error && !isNotFound(ended.error)) return out(500, { error: "failed" });
    replaced = true;
  }
  const { error } = await db.rpc("create_journey", {
    _user_id: userId,
    _template_id: template.id,
    _course: template.course,
    _anchor: anchor.value,
  });
  if (isUnique(error)) return out(409, { error: "journey_exists" });
  if (error) {
    // The finished journey was already ended (it was complete, so nothing was lost) and the new one was not made: say
    // "try again" (the retry finds no active journey and starts cleanly), never a bare 500 with nothing started.
    if (replaced) {
      console.error(JSON.stringify({ event: "journey_start_after_end_failed" }));
      return RETRY;
    }
    return out(500, { error: "failed" });
  }
  if (replaced) await recordJourneyUsage("journey_ended", { reason: "finished" });
  await recordJourneyUsage("journey_started", { course: template.course });
  await recordJourneyUsage("journey_date", { mode: anchor.value === null ? "not_sure" : "set" });
  return stateOut(db, userId, template.course);
}

async function setDate(
  db: Db,
  userId: string,
  row: JourneyRow,
  body: Record<string, unknown>,
): Promise<Out> {
  const today = await learnerToday(db, userId);
  const anchor = parseAnchor(today, body.anchorDate === undefined ? "" : body.anchorDate);
  if (!anchor.ok) return bad("invalid_date");
  await closeStaleRehearsals(db, userId);
  const ctx = await loadJourneyContext(db, userId, row, today);
  // The date of every ACTIVE step rehearsal is re-derived by the plan's rule (null once the real day has passed).
  const plan = planFor(ctx, anchor.value);
  const eventDates: Record<string, string | null> = {};
  ctx.steps.forEach((s, i) => {
    if (s.rehearsalId !== null) eventDates[s.step.key] = plan.steps[i].eventDate;
  });
  const { error } = await db.rpc("set_journey_date", {
    _user_id: userId,
    _journey_id: row.id,
    _anchor: anchor.value,
    _event_dates: eventDates,
  });
  if (isNotFound(error)) return out(404, { error: "not_found" });
  if (error) return out(500, { error: "failed" });
  await recordJourneyUsage("journey_date", {
    mode: anchor.value === null ? "not_sure" : row.anchor_date ? "changed" : "set",
  });
  return stateOut(db, userId, row.course);
}

async function startStep(
  db: Db,
  userId: string,
  row: JourneyRow,
  body: Record<string, unknown>,
): Promise<Out> {
  const key = body.stepKey;
  if (typeof key !== "string" || !JOURNEY_KEY_PATTERN.test(key)) return bad("invalid_step");
  const template = findJourneyTemplate(row.template_id);
  if (!template) return out(404, { error: "unknown_template" });
  // A draft is startable only by a preview account: a learner who left the preview list keeps what they have (reading,
  // skipping, ending) but opens nothing new, even with JOURNEYS_ENABLED on (the same filter as `start`).
  if (!servedTemplates(template.course, journeyPreviewFor(userId)).includes(template)) {
    return out(404, { error: "unknown_template" });
  }
  const step = visibleSteps(template).find((s) => s.key === key);
  // A lesson step has no Start (it opens a lesson through the normal lesson start).
  if (!step || step.kind !== "rehearsal") return bad("invalid_step");

  const today = await learnerToday(db, userId);
  await closeStaleRehearsals(db, userId);
  const ctx = await loadJourneyContext(db, userId, row, today);
  const view = ctx.steps.find((s) => s.step.key === key) as StepView;
  // The order rule first (a refused start costs nothing): only the next step, which a skip moves along.
  if (view.rehearsalId !== null) return out(409, { error: "step_already_open" });
  if (
    !isStartableStep(
      ctx.steps.map((s) => ({ key: s.step.key, progress: s.progress })),
      key,
    )
  ) {
    return out(409, { error: "step_not_next" });
  }

  // Pro: the server decides. Unknown is a retry, never free and never Pro.
  let proKind: "pro" | "free" | "unavailable" = "unavailable";
  try {
    const { proStateFor } = await import("./call-recap.server");
    const state = await proStateFor(userId);
    proKind = state === "active" ? "pro" : state === "inactive" ? "free" : "unavailable";
  } catch {
    proKind = "unavailable";
  }
  let freeUsed = false;
  if (proKind === "free" && view.position === 1) {
    try {
      freeUsed = await hasUsedFreeJourneyStep(db, userId);
    } catch {
      return RETRY;
    }
  }
  const decision = canStartJourneyStep(proKind, freeUsed, view.position);
  if (decision.decision === "retry") return RETRY;
  if (decision.decision === "paywall") {
    const reason = decision.reason as "journey_pro" | "journey_free_used";
    await recordJourneyUsage("journey_paywall", { reason });
    return out(402, { error: "paywall", reason });
  }

  const plan = planFor(ctx, row.anchor_date);
  const eventDate = plan.steps[view.position - 1]?.eventDate ?? null;
  const { data, error } = await db.rpc("start_journey_step", {
    _user_id: userId,
    _journey_id: row.id,
    _step_key: key,
    // The course is the journey's, never the request's.
    _course: row.course,
    _event_kind: step.eventKind,
    _event_date: eventDate,
    _counterpart: step.counterpart,
    _brief: journeyStepBrief(template, step),
    _free: decision.decision === "ok_free",
  });
  if (isNotFound(error)) return out(404, { error: "not_found" });
  if (isMessage(error, /unfinished_step/)) return out(409, { error: "unfinished_step" });
  if (isMessage(error, /journey_free_used/)) {
    // Lost a race for the marker: the same answer as a restart.
    await recordJourneyUsage("journey_paywall", { reason: "journey_free_used" });
    return out(402, { error: "paywall", reason: "journey_free_used" });
  }
  if (isUnique(error)) return out(409, { error: "step_already_open" });
  if (error) {
    console.error(JSON.stringify({ event: "journey_step_write_failed" }));
    return out(500, { error: "failed" });
  }
  const position = String(view.position) as "1";
  await recordJourneyUsage("journey_step_started", { position });
  let rehearsal: Rehearsal;
  try {
    rehearsal = await toRehearsalWithJourney(db, userId, data as RehearsalRow);
  } catch {
    return RETRY;
  }
  return out(200, { rehearsal });
}

/**
 * Counts a journey step as finished. Called once a rehearsal RUN was written (call-recap, after finish_rehearsal_recap
 * saved it; a retry of the same call writes nothing and never gets here). It counts only the run that completed the
 * step: a non-hard-mode run, the first non-hard run of its stage, which makes every stage done. An ordinary rehearsal,
 * a hard-mode run, a repeated stage and an already complete step count nothing. The row carries the position 1 to 8
 * only (no id, no step key). Never throws: a failed read is no count, never the recap's problem.
 */
export async function recordJourneyStepFinishedIfLast(
  db: SupabaseClient,
  userId: string,
  rehearsalId: string,
  callId: string,
): Promise<void> {
  try {
    const { data: row } = await db
      .from("rehearsals")
      .select("id,journey_id,journey_step")
      .eq("id", rehearsalId)
      .eq("user_id", userId)
      .maybeSingle();
    const r = row as Pick<RehearsalRow, "journey_id" | "journey_step"> | null;
    if (!r?.journey_id) return;
    const { data: runs, error } = await db
      .from("rehearsal_runs")
      .select("stage,hard_mode,practice_call_id")
      .eq("rehearsal_id", rehearsalId)
      .eq("user_id", userId);
    if (error) return;
    const all = (runs ?? []) as { stage: string; hard_mode: boolean; practice_call_id: string }[];
    const mine = all.find((x) => x.practice_call_id === callId);
    if (!mine || mine.hard_mode) return;
    const stages = all.filter((x) => !x.hard_mode);
    if (stages.filter((x) => x.stage === mine.stage).length !== 1) return;
    if (new Set(stages.map((x) => x.stage)).size < STAGES.length) return;
    const templates = await loadJourneyTemplateIds(db, userId, [r]);
    const field = journeyFieldFor(r, templates.get(r.journey_id) ?? null);
    if (!field || field.position < 1 || field.position > 8) return;
    await recordJourneyUsage("journey_step_finished", {
      position: String(field.position) as "1",
    });
  } catch {
    // Never the recap's problem.
  }
}
