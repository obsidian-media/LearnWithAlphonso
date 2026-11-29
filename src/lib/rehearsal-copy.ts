import type { RehearsalError } from "./rehearsal-api";
import { EVENT_SHORT, MAX_ACTIVE_PRO, type EventKind, type Stage } from "./rehearsal-rules";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The Pro sheet's paragraph: what the learner already did, from the closed rehearsal's counts. Numbers only (never a
 * score), and what is zero is left out.
 */
export function paywallSummary(
  done: { eventKind: EventKind; runs: number; stagesDone: number; corrections: number } | null,
): string {
  if (!done || done.runs === 0)
    return "You have used your free rehearsal with Alphonso (AI). A new rehearsal needs Pro.";
  const stages = done.stagesDone >= 3 ? "all 3 stages" : `${done.stagesDone} of 3 stages`;
  const parts = [stages, plural(done.runs, "run", "runs")];
  if (done.corrections > 0)
    parts.push(`${plural(done.corrections, "mistake", "mistakes")} sent to Fix before it sticks`);
  const list =
    parts.length === 3
      ? `${parts[0]}, ${parts[1]}, and ${parts[2]}`
      : `${parts[0]} and ${parts[1]}`;
  return `You rehearsed your ${EVENT_SHORT[done.eventKind]} with Alphonso (AI): ${list}. A new rehearsal, for a meeting, a landlord or a first day, needs Pro.`;
}

/** The debrief card's headline. */
export function debriefTitle(stage: Stage, kind: EventKind): string {
  if (stage === "conversation") return `That was a full ${EVENT_SHORT[kind]}`;
  if (stage === "warmup") return "That was your warm-up";
  return "That was the hard moments";
}

/** Pro's counter on the list: "2 of 3 rehearsals going". `max` is the server's `maxActivePro`, never a literal. */
export const goingCounter = (n: number, max: number) => `${n} of ${max} rehearsals going`;

/** The Add row at the cap: shown, never hidden, and it opens the cap sheet. */
export const addRowAtCap = (n: number, max: number) => `${n} of ${max} in use`;

/** The small link under a pinned item, and the chip on the Learn card. `n` is how many OTHER rehearsals there are. */
export const moreRehearsalsLink = (n: number) =>
  `+${n} more ${n === 1 ? "rehearsal" : "rehearsals"}`;
export const goingChip = (activeCount: number) => `${activeCount} going`;

/** The Pro-lapse banner (4A): every rehearsal keeps going, nothing new can be added. */
export const PRO_LAPSE_BANNER =
  "Your Pro ended. Your rehearsals keep going. You can't add new ones.";

/** Settings: where reminders arrive (the web never sends one). */
export const REMINDERS_ON_PHONE_NOTE = "Reminders arrive on the iPhone and Android app.";

/**
 * The gate sheets in front of "Add a rehearsal" (8.2). Free and Pro never share one: the numbers come from the
 * server's `maxActivePro` and the one free rehearsal, not from a string per case.
 */
export const gateCopy = {
  freeInUse: {
    tag: "Free limit reached",
    title: "Your free rehearsal is in use",
    body: "You have one free rehearsal, with all three stages. To prepare a second event, like a pharmacy visit, you need Pro.",
    bullets: ["Several rehearsals at once", "Rehearse with Hector (AI tutor), including hard mode"],
  },
  proNeeded: (max: number) => ({
    tag: "Pro needed",
    title: "Rehearse every event that matters",
    body: `Your Pro ended, so you can't add a rehearsal. The ones you have keep going. Pro keeps up to ${max} rehearsals going at once, so the interview and the pharmacy visit each get a plan.`,
    bullets: [
      "Each has its own 3 stages and key phrases",
      "Hector, the tougher AI partner, and hard mode",
      "Cancel any time. Your first rehearsal stays yours.",
    ],
  }),
  cap: (max: number) => ({
    tag: `Up to ${max} at once`,
    title: `You have ${max} rehearsals going`,
    body: 'Finish one, or tap "How did it go?" on one whose event has passed, to make room. Your plans stay safe.',
  }),
};

/** What a refused request says to the learner. */
export const REHEARSAL_ERROR_TEXT: Record<RehearsalError, string> = {
  paywall:
    "You have used your free rehearsal. More rehearsals are part of Alphonso Pro, and your first one stays here to look back on.",
  pro_needed:
    "Your Pro ended. Your rehearsals keep going, and you can't add new ones until you have Pro again.",
  limit_reached: `You have ${MAX_ACTIVE_PRO} rehearsals going. Finish one, or tap "How did it go?" on one whose event has passed, to make room.`,
  retry: "We could not check your plan just now. Please try again in a moment.",
  blocked_text: "Some of those words can't be used here. Please rephrase and try again.",
  active_exists: "You already have a rehearsal going for this course.",
  closed: "This rehearsal is already finished.",
  not_found: "We could not find that rehearsal.",
  not_enabled: "Rehearsals are not available yet.",
  invalid: "Please check your answers and try again.",
  consent: "Turn on AI features to prepare a rehearsal.",
  failed: "Something went wrong. Please try again.",
};
