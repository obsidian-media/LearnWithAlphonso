import type { Course } from "@/data/course-meta";
import { authHeaders } from "./auth-headers";
import type { RehearsalBrief } from "./rehearsal-brief";
import type { PresetId, PresetSummary } from "./rehearsal-presets";
import {
  MAX_ACTIVE_PRO,
  type EventKind,
  type OutcomeChoice,
  type RunMemory,
  type Stage,
  type StageProgress,
} from "./rehearsal-rules";

/**
 * The browser side of /api/rehearsal (src/routes/api/rehearsal.ts). The shapes here are what the server returns, so
 * the native clients decode the same JSON.
 */
export type Rehearsal = {
  id: string;
  course: Course;
  eventKind: EventKind;
  eventDate: string | null;
  counterpart: string;
  worries: string | null;
  brief: RehearsalBrief;
  status: "active" | "done" | "cancelled";
  free: boolean;
  outcome: unknown;
  createdAt: string;
  closedAt: string | null;
  /**
   * Present only when this rehearsal is a step of a journey (rehearsals v4): additive and optional, so a build that does
   * not know it ignores it. Absent (or null) on every ordinary rehearsal.
   */
  journey?: RehearsalJourney | null;
};

/** Which journey step a rehearsal is. `title` is the journey's (empty for a template that has been retired). */
export type RehearsalJourney = {
  id: string;
  stepKey: string;
  position: number;
  total: number;
  title: string;
  /** A voice id of the catalogue the call should use when the learner has no choice of their own, or null. */
  defaultVoice: string | null;
};

/** A closed rehearsal in the history list: no brief, no words of the learner's. */
export type RehearsalSummary = RehearsalSummaryBase & {
  /** Finished runs, stages that have one, and corrected forms kept: what the paywall names the learner already did. */
  runs: number;
  stagesDone: number;
  corrections: number;
};
type RehearsalSummaryBase = Pick<
  Rehearsal,
  | "id"
  | "course"
  | "eventKind"
  | "eventDate"
  | "status"
  | "free"
  | "outcome"
  | "createdAt"
  | "closedAt"
>;

/** One active rehearsal with what the plan needs to show it. */
export type ActiveRehearsal = {
  rehearsal: Rehearsal;
  /** Which of the three stages have a finished run, and which to offer next. */
  progress: StageProgress;
  nextStage: Stage;
  /** Its finished runs, oldest first: moment labels and corrected forms only. */
  runs: RunMemory[];
  /** It has a finished hard-mode run ("Hard mode done"). */
  hardModeDone: boolean;
};

export type RehearsalState = {
  /**
   * Every active rehearsal in this course, in THE order (event date, undated last, then created, then id), decided by
   * the server: show them as given, never sort. An older server omits it; it is then built from `active`.
   */
  actives: ActiveRehearsal[];
  /** How many active rehearsals Pro may hold at once (3). The one number; the screens never hard-code it. */
  maxActivePro: number;
  /** The first of `actives`, or null (kept for builds from before several-at-once, and read by the pinned item's screens). */
  active: Rehearsal | null;
  /** Which of the three stages have a finished run, and which to offer next; null with no active rehearsal. */
  progress: StageProgress | null;
  nextStage: Stage | null;
  /** The first active rehearsal's finished runs, oldest first: moment labels and corrected forms only. */
  runs: RunMemory[];
  history: RehearsalSummary[];
  /** The first active rehearsal has a finished hard-mode run ("Hard mode done"). An older server omits it: false. */
  hardModeDone: boolean;
  /** Hector (Pro): true Pro, false not Pro, null unknown (the run's start decides). An older server omits it: null. */
  hectorAvailable: boolean | null;
  /** True while the account's one free rehearsal has not been used. */
  freeAvailable: boolean;
};

export type RehearsalIntake = {
  course: Course;
  eventKind: EventKind;
  /** YYYY-MM-DD, or null for "not sure yet". */
  eventDate: string | null;
  counterpart: string;
  worries: string | null;
};

/** What a refused request means to the learner; the screens turn each into words. */
export type RehearsalError =
  | "paywall"
  /** Not Pro and one is already going (a lapsed Pro): 402 with reason pro_needed. */
  | "pro_needed"
  /** Pro and already at `maxActivePro` (or a lost race for the last slot): 409 with a `limit` above 1. */
  | "limit_reached"
  | "retry"
  | "blocked_text"
  | "active_exists"
  | "closed"
  | "not_found"
  | "not_enabled"
  | "invalid"
  | "consent"
  | "failed";

export type Result<T> = { ok: true; value: T } | { ok: false; error: RehearsalError };

function errorOf(status: number, code: unknown, reason?: unknown, limit?: unknown): RehearsalError {
  if (status === 402) return reason === "pro_needed" ? "pro_needed" : "paywall";
  if (status === 503) return "retry";
  if (status === 409) {
    if (code === "closed") return "closed";
    // A cap of ONE is not Pro's cap: it is a free learner who double-tapped and lost the race for their one rehearsal.
    // "You already have one going" is true there; "You have 3 going" never is. No number reads as the safe one.
    if (code === "limit_reached")
      return typeof limit === "number" && limit > 1 ? "limit_reached" : "active_exists";
    return "active_exists";
  }
  if (status === 404) return code === "not_enabled" ? "not_enabled" : "not_found";
  if (status === 403) return "consent";
  if (status === 400) return code === "blocked_text" ? "blocked_text" : "invalid";
  return "failed";
}

async function call<T>(init: () => Promise<Response>): Promise<Result<T>> {
  try {
    const res = await init();
    const body = (await res.json().catch(() => ({}))) as {
      error?: unknown;
      reason?: unknown;
      limit?: unknown;
    };
    if (!res.ok)
      return { ok: false, error: errorOf(res.status, body.error, body.reason, body.limit) };
    return { ok: true, value: body as T };
  } catch {
    return { ok: false, error: "failed" };
  }
}

async function post<T>(body: Record<string, unknown>): Promise<Result<T>> {
  return call<T>(async () =>
    fetch("/api/rehearsal", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify(body),
    }),
  );
}

/**
 * Checks the shape the screens read. An older server's answer has no `runs`: it reads as an empty list, so a new web
 * build never breaks on it. Anything that is not a state is null.
 */
export function parseRehearsalState(v: unknown): RehearsalState | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  if (!("active" in o) || !Array.isArray(o.history) || typeof o.freeAvailable !== "boolean")
    return null;
  const runs = Array.isArray(o.runs) ? (o.runs as RunMemory[]) : [];
  const hardModeDone = o.hardModeDone === true;
  // An older server has no `actives`: its one `active` is the whole list.
  const actives: ActiveRehearsal[] = Array.isArray(o.actives)
    ? (o.actives as ActiveRehearsal[])
    : o.active
      ? [
          {
            rehearsal: o.active as Rehearsal,
            progress: o.progress as StageProgress,
            nextStage: o.nextStage as Stage,
            runs,
            hardModeDone,
          },
        ]
      : [];
  return {
    ...o,
    actives,
    maxActivePro: typeof o.maxActivePro === "number" ? o.maxActivePro : MAX_ACTIVE_PRO,
    runs,
    hardModeDone,
    hectorAvailable: typeof o.hectorAvailable === "boolean" ? o.hectorAvailable : null,
  } as RehearsalState;
}

export async function fetchRehearsals(course: Course): Promise<Result<RehearsalState>> {
  const r = await call<unknown>(async () =>
    fetch(`/api/rehearsal?course=${course}`, { headers: await authHeaders() }),
  );
  if (!r.ok) return r;
  const state = parseRehearsalState(r.value);
  return state ? { ok: true, value: state } : { ok: false, error: "failed" };
}

export const createRehearsal = (intake: RehearsalIntake) =>
  post<{ rehearsal: Rehearsal }>({ action: "create", ...intake });

/** A quick-start: one of the ready-made presets, no intake text. `eventDate` is YYYY-MM-DD or null ("Add a date" later). */
export const createRehearsalFromPreset = (
  course: Course,
  preset: PresetId,
  eventDate: string | null,
) => post<{ rehearsal: Rehearsal }>({ action: "create", course, preset, eventDate });

/** "Add a date" after creation: moves the date (YYYY-MM-DD, or null to clear it); no model call, the brief stays. */
export const setRehearsalDate = (id: string, eventDate: string | null) =>
  post<{ rehearsal: Rehearsal }>({ action: "adjust", id, eventDate });

/** The quick-starts the picker offers for a course (GET /api/rehearsal-presets). Not enabled for the account is an error. */
export async function fetchPresets(course: Course): Promise<Result<PresetSummary[]>> {
  const r = await call<{ presets?: unknown }>(async () =>
    fetch(`/api/rehearsal-presets?course=${course}`, { headers: await authHeaders() }),
  );
  if (!r.ok) return r;
  return Array.isArray(r.value.presets)
    ? { ok: true, value: r.value.presets as PresetSummary[] }
    : { ok: false, error: "failed" };
}

export const adjustRehearsal = (id: string, intake: RehearsalIntake) =>
  post<{ rehearsal: Rehearsal }>({ action: "adjust", id, ...intake });

export const cancelRehearsal = (id: string) =>
  post<{ rehearsal: Rehearsal }>({ action: "cancel", id });

/** "How did it go?": taps only. `moved` carries the new date (YYYY-MM-DD), the others close the rehearsal. */
export const rehearsalOutcome = (id: string, choice: OutcomeChoice, newDate?: string) =>
  post<{ rehearsal: Rehearsal }>({ action: "outcome", id, choice, newDate });

export const deleteRehearsal = (id: string) => post<{ ok: true }>({ action: "delete", id });
