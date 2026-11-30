import { isCalendarDay, type StepProgress } from "./journey-rules";
import { addDaysTo } from "./rehearsal-dates";

export type { StepProgress } from "./journey-rules";

/** Practice starts this many days before the real event. */
export const JOURNEY_LEAD_DAYS = 7;
/** Compressed steps start two days apart, from today. */
export const JOURNEY_COMPRESS_GAP_DAYS = 2;

export type PlanInput = {
  /** The learner's own calendar day (never the server's UTC day): the apps never use their own clock. */
  today: string;
  /** The move or start date, or null for "not sure yet". */
  anchor: string | null;
  steps: {
    key: string;
    offsetDays: number;
    progress: StepProgress;
    /** A lesson step has no real event, so it never carries an event date. Default: a rehearsal step. */
    kind?: "rehearsal" | "lesson";
  }[];
};

export type PlanStep = {
  key: string;
  /** The day the real conversation is expected, or null without a date. */
  around: string | null;
  /** The day practice starts. */
  from: string | null;
  /** Undated, or practice has started: the learner may begin it. Guidance, never a lock. */
  due: boolean;
  /** The date the step's rehearsal is created with: `around` when it is today or later, else null. */
  eventDate: string | null;
};

/**
 * The journey plan (spec 6): a pure function of the learner's today, the date and the steps, computed on the server on
 * every read. Done and skipped steps keep their own dates and are not counted when compressed steps are spread
 * (`k` is zero-based over compressed OPEN steps); the clamp (a step never starts before the one in front of it) runs
 * over all steps in order. Plain calendar days throughout, no hours, so daylight saving cannot move a date.
 */
export function planJourney(input: PlanInput): { compressed: boolean; steps: PlanStep[] } {
  const { today, anchor } = input;
  if (!isCalendarDay(today)) throw new RangeError("today must be a YYYY-MM-DD day");
  if (anchor !== null && !isCalendarDay(anchor)) {
    throw new RangeError("anchor must be a YYYY-MM-DD day or null");
  }

  if (anchor === null) {
    return {
      compressed: false,
      steps: input.steps.map((s) => ({
        key: s.key,
        around: null,
        from: null,
        due: true,
        eventDate: null,
      })),
    };
  }

  let compressed = false;
  let k = 0;
  let previousFrom: string | null = null;
  const steps = input.steps.map((s): PlanStep => {
    const around = addDaysTo(anchor, s.offsetDays);
    let from = addDaysTo(around, -JOURNEY_LEAD_DAYS);
    if (from < today && s.progress === "open") {
      from = addDaysTo(today, JOURNEY_COMPRESS_GAP_DAYS * k);
      k += 1;
      compressed = true;
    }
    if (previousFrom !== null && from < previousFrom) from = previousFrom;
    previousFrom = from;
    return {
      key: s.key,
      around,
      from,
      due: from <= today,
      eventDate: s.kind !== "lesson" && around >= today ? around : null,
    };
  });
  return { compressed, steps };
}
