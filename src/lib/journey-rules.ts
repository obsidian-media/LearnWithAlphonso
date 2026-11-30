import { addDaysTo } from "./rehearsal-dates";

/**
 * The pure rules of Journeys: who may start a step, the order rule, what makes a step done, and which dates are
 * allowed. No I/O, so the server routes and the tests share one source of truth (the TypeScript twin of the SQL checks).
 */

/** A journey has 4 to 8 steps, and at most 8 of them can be skipped. */
export const JOURNEY_MAX_STEPS = 8;
/** A share link lapses this many days after it was made (fixed at creation, not rolling). */
export const JOURNEY_SHARE_LAPSE_DAYS = 30;
/** The real date may be at most this many days from the learner's today. */
export const JOURNEY_DATE_MAX_DAYS = 540;

/** A learner's own progress through one step, as the plan sees it. */
export type StepProgress = "done" | "skipped" | "open";

/** A real calendar day written YYYY-MM-DD (so "2026-02-30" is not one). */
export function isCalendarDay(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
}

/** Today up to 540 days ahead. Anything else (null included: "not sure yet" is its own case) is refused. */
export function validAnchorDate(today: string, v: unknown): boolean {
  if (!isCalendarDay(today) || !isCalendarDay(v)) return false;
  return v >= today && v <= addDaysTo(today, JOURNEY_DATE_MAX_DAYS);
}

export type StartDecision = {
  decision: "ok_pro" | "ok_free" | "paywall" | "retry";
  reason?: "journey_pro" | "journey_free_used";
};

/**
 * Whether a learner may start a step, decided before the database is called so a refused start costs nothing.
 * `unavailable` (an outage, a slow read) is a retry for every start: it never takes the free marker and never hands out a
 * Pro step. Anything this function does not recognise is also a retry, never "free".
 */
export function canStartJourneyStep(
  pro: "pro" | "free" | "unavailable",
  freeStepUsed: boolean,
  position: number,
): StartDecision {
  if (pro === "pro") return { decision: "ok_pro" };
  if (pro !== "free") return { decision: "retry" };
  if (position !== 1) return { decision: "paywall", reason: "journey_pro" };
  return freeStepUsed
    ? { decision: "paywall", reason: "journey_free_used" }
    : { decision: "ok_free" };
}

/**
 * The order rule: the first non-retired step that is neither done nor skipped. Nothing else can be started
 * (a skipped step is unskipped first), and nothing is startable once every step is done or skipped.
 */
export function isStartableStep(
  steps: { key: string; progress: StepProgress; retired?: true }[],
  key: string,
): boolean {
  const next = steps.find((s) => !s.retired && s.progress === "open");
  return next !== undefined && next.key === key;
}

export type StepRow = {
  status: "active" | "done" | "cancelled";
  outcomeChoice: string | null;
  /**
   * The number of DISTINCT, NON-hard-mode stages the rehearsal has finished (0 to 3): the same count as `stageProgress`
   * and the SQL in the journeys migration. Hard-mode runs are extra practice and never count as a stage. Callers must
   * pass this count, not a raw number of runs.
   */
  stagesDone: number;
};

/** The outcomes that mean "the real thing happened" (an auto-close writes `none`, `moved` is not it). */
const REAL_OUTCOMES = ["well", "ok", "hard"];

/**
 * A rehearsal step's state from the rehearsals filed under it (any status). Derived and never stored, so it cannot go
 * stale and does not depend on the order of the rows:
 * - done: any row has all three stages done (even if the learner cancelled it afterwards), or a closed row carries a
 *   real outcome. A cancelled row counts only through its stages, never through an outcome.
 * - in progress: an active row with at least one stage done.
 */
export function deriveStepStatus(rows: StepRow[]): "done" | "inProgress" | "notStarted" {
  if (
    rows.some(
      (r) =>
        r.stagesDone >= 3 ||
        (r.status === "done" &&
          r.outcomeChoice !== null &&
          REAL_OUTCOMES.includes(r.outcomeChoice)),
    )
  ) {
    return "done";
  }
  return rows.some((r) => r.status === "active" && r.stagesDone >= 1) ? "inProgress" : "notStarted";
}
