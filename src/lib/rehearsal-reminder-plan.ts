import type { EventKind } from "./rehearsal-rules";

/**
 * The rehearsal reminder, as a pure plan. The REFERENCE implementation: the iOS and Android planners are tested against
 * the same fixtures (tests/fixtures/rehearsal-reminder-cases.json and rehearsal-reminder-copy.json), so the three
 * platforms say the same thing on the same days. No I/O, no clock, no time zone: every day is the learner's own local
 * calendar day (YYYY-MM-DD), computed by the caller, so "in N days" is a plain calendar difference.
 *
 * The reminder is local (scheduled on the phone, no server push) and says only the event KIND ("Your interview is in 5
 * days"), never a word of the learner's own. It is one of the candidates for the shared study slot (rank 1 for an event
 * today or tomorrow, rank 3 for 2 to 7 days away); the cap and quiet hours belong to that shared policy, not here.
 *
 * Rules:
 *  - Only a DATED rehearsal that is not over qualifies. The reminder is about the NEAREST qualifying event on each
 *    day that still has something to remind about: the earliest date (an unfinished event beats a finished one on the
 *    same date, then the first in the given order). An event with every stage done is skipped in favour of the next
 *    unfinished one, and only wins on its own event day (its warm-up). The next event takes over the day after the
 *    first one's day.
 *  - From 7 days before the event through the event day, one reminder a day, in a window of at most 7 days from today.
 *  - Not on the learner's rest day, except the event day itself (the same as the pinned item on Today: the 2-minute
 *    warm-up on the event day is not a study-day item).
 *  - Not once every stage is done, except the event-day warm-up.
 *  - Not today if the learner already practised for that event today (finishing a run cancels that day's reminder).
 *  - Nothing after the event, nothing without the switch, nothing without notification permission.
 */
export const REMINDER_LEAD_DAYS = 7;
/** The planner looks this many days ahead, today included. */
export const REMINDER_WINDOW_DAYS = 7;

export type ReminderMoment = "days" | "tomorrow" | "today";

/** What the planner needs of an active rehearsal (a subset of the path's RehearsalPathInput). */
export type ReminderRehearsal = {
  id: string;
  eventKind: EventKind;
  /** The event's local day, or null for "not sure yet" (never reminded). */
  eventDate: string | null;
  /** Every stage has a finished run. */
  allDone: boolean;
  /** The local day of the latest finished run, or null before the first. */
  lastRunDay: string | null;
};

export type ReminderInput = {
  /** The learner's local today. */
  today: string;
  /** 0 (Sunday) to 6, or null for no rest day. */
  restDay: number | null;
  /** The active rehearsals in the server's order (nearest event first, undated last). */
  actives: readonly ReminderRehearsal[];
  /** The learner's Rehearsal reminders switch (default off until they tap "Remind me"). */
  enabled: boolean;
  permission: "granted" | "denied" | "undetermined";
};

export type PlannedReminder = {
  /** The local day it is for (the study slot's time of day is the shared policy's). */
  day: string;
  rehearsalId: string;
  eventKind: EventKind;
  moment: ReminderMoment;
  /** Whole days from `day` to the event: 0 today, 1 tomorrow, 2 to 7 otherwise. The "{days}" in the text. */
  days: number;
  /** Study slot priority: 1 for an event today or tomorrow, 3 for 2 to 7 days away. */
  rank: 1 | 3;
  titleKey: "rehearsal.reminder.title";
  bodyKey: `rehearsal.reminder.${ReminderMoment}`;
};

const DAY_MS = 86_400_000;
const dayNum = (d: string) => Math.floor(Date.parse(`${d}T00:00:00Z`) / DAY_MS);
const addDays = (d: string, n: number) =>
  new Date((dayNum(d) + n) * DAY_MS).toISOString().slice(0, 10);
const weekdayOf = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();

export function planRehearsalReminders(input: ReminderInput): PlannedReminder[] {
  if (!input.enabled || input.permission !== "granted") return [];
  const out: PlannedReminder[] = [];
  for (let i = 0; i < REMINDER_WINDOW_DAYS; i++) {
    const day = addDays(input.today, i);
    // The nearest event as of that day that still has something to remind about: dated, not already over on it, and
    // not finished (a finished event only qualifies on its own day, for its warm-up). Chosen by DATE, so the list's
    // order never decides; on the same date an unfinished event beats a finished one, then the first in the list.
    let r: ReminderRehearsal | null = null;
    for (const a of input.actives) {
      if (a.eventDate === null || a.eventDate < day) continue;
      if (a.allDone && a.eventDate !== day) continue;
      const rDate = r === null ? null : (r.eventDate as string);
      if (
        r === null ||
        a.eventDate < (rDate as string) ||
        (a.eventDate === rDate && r.allDone && !a.allDone)
      )
        r = a;
    }
    if (r === null || r.eventDate === null) continue;
    const days = dayNum(r.eventDate) - dayNum(day);
    if (days > REMINDER_LEAD_DAYS) continue;
    const eventDay = days === 0;
    if (!eventDay && input.restDay !== null && weekdayOf(day) === input.restDay) continue;
    if (day === input.today && r.lastRunDay === input.today) continue;
    const moment: ReminderMoment = days === 0 ? "today" : days === 1 ? "tomorrow" : "days";
    out.push({
      day,
      rehearsalId: r.id,
      eventKind: r.eventKind,
      moment,
      days,
      rank: days <= 1 ? 1 : 3,
      titleKey: "rehearsal.reminder.title",
      bodyKey: `rehearsal.reminder.${moment}`,
    });
  }
  return out;
}

/** The copy fixture (tests/fixtures/rehearsal-reminder-copy.json): one title, and a body per kind and moment, per language. */
export type ReminderCopy = {
  title: Record<string, string>;
  bodies: Record<string, Record<string, Record<ReminderMoment, string>>>;
};

/** The notification text for a planned reminder in a language: the title, and the body with `{days}` filled in. */
export function renderReminder(
  copy: ReminderCopy,
  lang: string,
  r: Pick<PlannedReminder, "eventKind" | "moment" | "days">,
): { title: string; body: string } {
  const l = copy.bodies[lang] ? lang : "en";
  return {
    title: copy.title[l]!,
    body: copy.bodies[l]![r.eventKind]![r.moment].replace("{days}", String(r.days)),
  };
}
