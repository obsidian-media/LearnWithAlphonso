import type { Course } from "@/data/course-meta";
import { authHeaders } from "./auth-headers";
import {
  parseRehearsalState,
  type ActiveRehearsal,
  type Rehearsal,
  type RehearsalState,
} from "./rehearsal-api";
import type { EventKind } from "./rehearsal-rules";

/**
 * The browser side of /api/journey (src/routes/api/journey.ts). The shapes mirror what the server answers and what
 * tests/fixtures/journey-api.json pins, so the native clients decode the same JSON. The server decides every date,
 * status and access: the web displays them and never re-derives one.
 */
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
  /** "pro" only when the server KNEW the learner is not Pro; with an unknown Pro state it is never "pro". */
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

export type JourneyShareInfo = {
  label: string;
  include: { stages: boolean; phrases: boolean; dates: boolean };
  expiresAt: string;
};

export type JourneyOut = {
  id: string;
  templateId: string;
  course: Course;
  /** Empty for a template that has been retired. */
  title: string;
  variety: string;
  dateLabel: string;
  anchorDate: string | null;
  /** The learner's local today, as the server computed it: every "days from now" sum starts here, never at Date.now(). */
  today: string;
  compressed: boolean;
  progress: { done: number; total: number };
  steps: JourneyStepOut[];
  next: { stepKey: string | null; state: "due" | "not_due" | "complete" };
  situations: { stepKey: string; title: string; from: string | null; helpsUnits: string[] }[];
  helpsWith: Record<string, string[]>;
  share: JourneyShareInfo | null;
  draft: boolean;
};

export type JourneyAvailable = {
  id: string;
  title: string;
  blurb: string;
  steps: number;
  variety: string;
  dateLabel: string;
  /** null when it cannot be told: never read as false. */
  firstStepFree: boolean | null;
  draft: boolean;
};

export type JourneyState = {
  enabled: boolean;
  /** true | false | null. null is UNKNOWN: no chip, no lock, no paywall. It is never "free". */
  pro: boolean | null;
  otherCourseJourney: { course: Course; title: string } | null;
  available: JourneyAvailable[];
  journey: JourneyOut | null;
};

export type JourneyError =
  | "invalid_date"
  | "invalid"
  | "paywall_journey_pro"
  | "paywall_journey_free_used"
  | "unknown_template"
  | "not_found"
  | "not_enabled"
  | "journey_exists"
  | "step_not_next"
  | "step_already_open"
  | "unfinished_step"
  | "retry"
  | "failed";

export type Result<T> = { ok: true; value: T } | { ok: false; error: JourneyError };

const CONFLICTS = new Set<string>([
  "journey_exists",
  "step_not_next",
  "step_already_open",
  "unfinished_step",
]);

function errorOf(status: number, code: unknown, reason: unknown): JourneyError {
  if (status === 503) return "retry";
  if (status === 402)
    return reason === "journey_free_used" ? "paywall_journey_free_used" : "paywall_journey_pro";
  if (status === 400) return code === "invalid_date" ? "invalid_date" : "invalid";
  if (status === 404) {
    if (code === "unknown_template" || code === "not_enabled") return code;
    return "not_found";
  }
  if (status === 409 && typeof code === "string" && CONFLICTS.has(code))
    return code as JourneyError;
  return "failed";
}

async function call<T>(init: () => Promise<Response>): Promise<Result<T>> {
  try {
    const res = await init();
    const body = (await res.json().catch(() => ({}))) as { error?: unknown; reason?: unknown };
    if (!res.ok) return { ok: false, error: errorOf(res.status, body.error, body.reason) };
    return { ok: true, value: body as T };
  } catch {
    return { ok: false, error: "failed" };
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/**
 * Checks the shape the screens read. Anything that is not a state is null (an error to the caller, never "no
 * journey"): a missing `journey` key is not `journey: null`. An unreadable `pro` is null (unknown), never false.
 */
export function parseJourneyState(v: unknown): JourneyState | null {
  if (!isObj(v)) return null;
  if (typeof v.enabled !== "boolean" || !Array.isArray(v.available)) return null;
  if (!("journey" in v) || (v.journey !== null && !isObj(v.journey))) return null;
  if (isObj(v.journey) && !Array.isArray(v.journey.steps)) return null;
  return {
    enabled: v.enabled,
    pro: typeof v.pro === "boolean" ? v.pro : null,
    otherCourseJourney: isObj(v.otherCourseJourney)
      ? (v.otherCourseJourney as JourneyState["otherCourseJourney"])
      : null,
    available: v.available as JourneyAvailable[],
    journey: v.journey as JourneyOut | null,
  };
}

export async function fetchJourney(course: Course): Promise<Result<JourneyState>> {
  const r = await call<unknown>(async () =>
    fetch(`/api/journey?course=${course}`, { headers: await authHeaders() }),
  );
  if (!r.ok) return r;
  const state = parseJourneyState(r.value);
  return state ? { ok: true, value: state } : { ok: false, error: "failed" };
}

/**
 * The rehearsal state WITH journey rows. The server leaves them out of `actives` unless `?v=4` is sent (an older
 * client's first active must never be a journey step), so any screen that needs a journey step's rehearsal asks here.
 */
export async function fetchRehearsalsWithJourneys(course: Course): Promise<Result<RehearsalState>> {
  const r = await call<unknown>(async () =>
    fetch(`/api/rehearsal?course=${course}&v=4`, { headers: await authHeaders() }),
  );
  if (!r.ok) return r;
  const state = parseRehearsalState(r.value);
  return state ? { ok: true, value: state } : { ok: false, error: "failed" };
}

/**
 * The active rehearsal of ONE journey step, found by its ids. Never "the first active" (an ordinary rehearsal can sort
 * ahead of it), and `null` when it is gone: the caller renders nothing rather than another row.
 */
export function findJourneyRehearsal(
  state: RehearsalState,
  journeyId: string,
  stepKey: string,
): ActiveRehearsal | null {
  return (
    state.actives.find(
      (a) => a.rehearsal.journey?.id === journeyId && a.rehearsal.journey.stepKey === stepKey,
    ) ?? null
  );
}

/** The same lookup by the rehearsal id the journey state gave a step. Null when that id is not there. */
export function findRehearsalById(state: RehearsalState, id: string): ActiveRehearsal | null {
  return state.actives.find((a) => a.rehearsal.id === id) ?? null;
}

async function post<T>(body: Record<string, unknown>): Promise<Result<T>> {
  return call<T>(async () =>
    fetch("/api/journey", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify(body),
    }),
  );
}

/** `anchorDate` is YYYY-MM-DD, or null for "not sure yet". */
export const startJourney = (templateId: string, anchorDate: string | null) =>
  post<unknown>({ action: "start", templateId, anchorDate });
export const setJourneyDate = (id: string, anchorDate: string | null) =>
  post<unknown>({ action: "set_date", id, anchorDate });
/** Pins the step by key: the client never asks for "the next one". */
export const startJourneyStep = (id: string, stepKey: string) =>
  post<{ rehearsal: Rehearsal }>({ action: "start_step", id, stepKey });
export const skipJourneyStep = (id: string, stepKey: string) =>
  post<unknown>({ action: "skip", id, stepKey });
export const unskipJourneyStep = (id: string, stepKey: string) =>
  post<unknown>({ action: "unskip", id, stepKey });
export const endJourney = (id: string) => post<unknown>({ action: "end", id });
export const deleteJourney = (id: string) => post<unknown>({ action: "delete", id });
