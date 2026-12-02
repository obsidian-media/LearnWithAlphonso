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
  /** What a share link would list with phrases on (the server's `buildShareView`): a native preview shows exactly these. */
  sharePhrases: string[];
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
  /** 401: the session is gone. The app asks the learner to sign in; it is not a failure to retry. */
  | "auth"
  | "invalid_date"
  | "invalid_label"
  | "blocked_text"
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
  if (status === 401) return "auth";
  if (status === 503) return "retry";
  if (status === 402)
    return reason === "journey_free_used" ? "paywall_journey_free_used" : "paywall_journey_pro";
  if (status === 400) {
    if (code === "invalid_date" || code === "invalid_label" || code === "blocked_text") return code;
    return "invalid";
  }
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

const STEP_STATUS = new Set(["done", "current", "later", "skipped"]);
const STEP_ACCESS = new Set(["free", "pro", "open"]);
const STEP_KIND = new Set(["rehearsal", "lesson"]);

const isStep = (v: unknown): boolean =>
  isObj(v) &&
  typeof v.key === "string" &&
  typeof v.title === "string" &&
  typeof v.position === "number" &&
  STEP_KIND.has(v.kind as string) &&
  STEP_STATUS.has(v.status as string) &&
  STEP_ACCESS.has(v.access as string) &&
  typeof v.stagesDone === "number" &&
  typeof v.due === "boolean" &&
  (v.rehearsalId === null || typeof v.rehearsalId === "string") &&
  (v.preview === null || isObj(v.preview)) &&
  (v.lessons === null || isObj(v.lessons));

const isAvailable = (v: unknown): boolean =>
  isObj(v) &&
  typeof v.id === "string" &&
  typeof v.title === "string" &&
  typeof v.blurb === "string" &&
  typeof v.steps === "number" &&
  (v.firstStepFree === null || typeof v.firstStepFree === "boolean") &&
  typeof v.draft === "boolean";

/**
 * Checks the shape the screens read. Anything that is not a state is null (an error to the caller, never "no
 * journey"): a missing `journey` key is not `journey: null`. An unreadable `pro` is null (unknown), never false.
 */
export function parseJourneyState(v: unknown): JourneyState | null {
  if (!isObj(v)) return null;
  if (typeof v.enabled !== "boolean" || !Array.isArray(v.available)) return null;
  if (!("journey" in v) || (v.journey !== null && !isObj(v.journey))) return null;
  if (!v.available.every(isAvailable)) return null;
  if (isObj(v.journey)) {
    const j = v.journey;
    if (typeof j.id !== "string" || typeof j.today !== "string") return null;
    if (!Array.isArray(j.steps) || !j.steps.every(isStep)) return null;
    if (!isObj(j.next) || !isObj(j.progress)) return null;
  }
  return {
    enabled: v.enabled,
    pro: typeof v.pro === "boolean" ? v.pro : null,
    otherCourseJourney: isObj(v.otherCourseJourney)
      ? (v.otherCourseJourney as JourneyState["otherCourseJourney"])
      : null,
    available: v.available as JourneyAvailable[],
    // An older server has no `sharePhrases`: no phrases, never a guess.
    journey: isObj(v.journey)
      ? ({
          ...v.journey,
          sharePhrases: Array.isArray(v.journey.sharePhrases)
            ? v.journey.sharePhrases.filter((p): p is string => typeof p === "string")
            : [],
        } as JourneyOut)
      : null,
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

async function post<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<Result<T>> {
  return call<T>(async () =>
    fetch("/api/journey", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify(body),
    }),
  );
}

/** A write's answer is the state after it; a body that is not a state is a failure, never a success. */
async function postState(
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Result<JourneyState>> {
  const r = await post<unknown>(body, signal);
  if (!r.ok) return r;
  const state = parseJourneyState(r.value);
  return state ? { ok: true, value: state } : { ok: false, error: "failed" };
}

/** `anchorDate` is YYYY-MM-DD, or null for "not sure yet". */
export const startJourney = (templateId: string, anchorDate: string | null) =>
  postState({ action: "start", templateId, anchorDate });
export const setJourneyDate = (id: string, anchorDate: string | null) =>
  postState({ action: "set_date", id, anchorDate });
/** Pins the step by key: the client never asks for "the next one". */
export async function startJourneyStep(
  id: string,
  stepKey: string,
): Promise<Result<{ rehearsal: Rehearsal }>> {
  const r = await post<unknown>({ action: "start_step", id, stepKey });
  if (!r.ok) return r;
  const rehearsal = isObj(r.value) ? r.value.rehearsal : null;
  return isObj(rehearsal) &&
    typeof rehearsal.id === "string" &&
    typeof rehearsal.course === "string" &&
    typeof rehearsal.status === "string"
    ? { ok: true, value: { rehearsal: rehearsal as unknown as Rehearsal } }
    : { ok: false, error: "failed" };
}
export const skipJourneyStep = (id: string, stepKey: string) =>
  postState({ action: "skip", id, stepKey });
export const unskipJourneyStep = (id: string, stepKey: string) =>
  postState({ action: "unskip", id, stepKey });
export const endJourney = (id: string) => postState({ action: "end", id });
export const deleteJourney = (id: string) => postState({ action: "delete", id });

/**
 * Makes the learner's share link (replacing any earlier one). The answer holds the URL, the ONLY time the server ever
 * sends it: the caller shows it once and keeps it nowhere (not in state that outlives the sheet, not in storage).
 */
export async function createJourneyShare(
  id: string,
  label: string,
  include: { stages: boolean; phrases: boolean; dates: boolean },
  signal?: AbortSignal,
): Promise<Result<{ url: string; expiresAt: string }>> {
  const r = await post<unknown>({ action: "share_create", id, label, include }, signal);
  if (!r.ok) return r;
  const v = r.value;
  return isObj(v) && typeof v.url === "string" && typeof v.expiresAt === "string"
    ? { ok: true, value: { url: v.url, expiresAt: v.expiresAt } }
    : { ok: false, error: "failed" };
}
/** "Stop sharing". Safe to repeat; answers the state after it. */
export const revokeJourneyShare = (id: string, signal?: AbortSignal) =>
  postState({ action: "share_revoke", id }, signal);
