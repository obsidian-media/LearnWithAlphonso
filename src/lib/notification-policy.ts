/**
 * The notification policy: the ONE place that decides what the phones schedule and what the server may push.
 *
 * Pure and I/O-free: no clock, no network, no storage. Everything arrives as an argument, so the Swift and Kotlin ports
 * are tested against the very same fixtures (tests/fixtures/notification-policy-cases.json, notification-gate-cases.json,
 * notification-tap-cases.json) and cannot drift. This file is the reference; the fixtures are the contract.
 *
 * Three functions:
 *   plan(...)              what the PHONE should have scheduled (replaces the whole local schedule).
 *   admit(...)             what the SERVER may push right now (send, defer to a time, or drop).
 *   tapDestination(...)    where tapping a notification goes.
 *
 * The rules, in the order plan() applies them:
 *   1. Switched-off types are dropped, and everything is dropped without OS permission.
 *   2. STUDY SLOT: each local day has ONE "time to study" slot at the learner's study minute. Streak, rehearsal and
 *      practice compete for it by rank (1 rehearsal today/tomorrow, 2 streak, 3 rehearsal in 2-7 days, 4 practice);
 *      the others are dropped for that day, never carried over.
 *   3. HEARTS: one notification at the refill instant (free learners with 0 hearts only).
 *   4. QUIET HOURS 21:30-08:00 local: anything that would fire then moves to 08:00, except study slots, which the
 *      picker's range keeps out of quiet hours (a stored value outside it is clamped).
 *   5. RECAP: next Monday 10:00 local.
 *   6. CAP: at most 2 per local day; when more, keep hearts, then the study slot, then the recap.
 *   7. WINDOW: streak and practice today and tomorrow only; rehearsal 7 days (today to today + 6; see rehearsal-reminder-plan.ts, which owns the rehearsal rules); hearts the next refill; recap the
 *      next Monday.
 *   8. COPY KEYS, never strings (tests/fixtures/notification-copy.json). A notification never carries a learner's own
 *      words or a friend's name.
 */

import { planRehearsalReminders } from "./rehearsal-reminder-plan";
import type { EventKind } from "./rehearsal-rules";

// ---------------------------------------------------------------------------------------------------------------
// Constants (the policy; not learner settings)
// ---------------------------------------------------------------------------------------------------------------

export const POLICY = {
  /** Quiet hours start 21:30 local, in minutes after midnight. */
  QUIET_START: 21 * 60 + 30,
  /** Quiet hours end 08:00 local. */
  QUIET_END: 8 * 60,
  /** At most this many notifications a learner-local day. */
  DAILY_CAP: 2,
  /** The study picker's range: 08:00 to 21:00, and its default 18:00 (owner confirmation 2026-11-28). */
  STUDY_MIN: 8 * 60,
  STUDY_MAX: 21 * 60,
  DEFAULT_STUDY_MINUTE: 18 * 60,
  /** A streak reminder needs a streak of at least this many days. */
  STREAK_MIN: 3,
  /**
   * Rehearsal reminders are planned for this many local days, today included (today to today + 6), and start at most
   * this many days before the event. Equal to the reference planner's window (rehearsal-reminder-plan.ts).
   */
  REHEARSAL_WINDOW_DAYS: 7,
  /** Seconds of practice assumed per due review, for "about N minutes" (rounded, never below 2 minutes). */
  SECONDS_PER_REVIEW: 30,
  MIN_PRACTICE_MINUTES: 2,
  /** Server: at most this many overtake pushes a week, and per-type daily limits. */
  OVERTAKE_WEEK_CAP: 2,
  DAILY_LIMIT_BY_TYPE: { gift: 2, nudge: 1 } as Record<string, number>,
  RECAP_WEEKDAY: 1,
  RECAP_MINUTE: 10 * 60,
} as const;

export const STUDY_RANK = {
  rehearsalNear: 1,
  streak: 2,
  rehearsalFar: 3,
  practice: 4,
} as const;

// ---------------------------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------------------------

/** The same keys as the notification_prefs row and the get/set RPCs. */
export type NotificationPrefs = {
  streak: boolean;
  practice: boolean;
  rehearsal: boolean;
  hearts: boolean;
  recap: boolean;
  friends: boolean;
  /** Minutes after local midnight. */
  study_minute: number;
};

/** What the database returns when a learner has no row (a test pins it to the column defaults). */
export const DEFAULT_PREFS: NotificationPrefs = {
  streak: true,
  practice: true,
  rehearsal: false,
  hearts: false,
  recap: true,
  friends: true,
  study_minute: POLICY.DEFAULT_STUDY_MINUTE,
};

export type Permission = "granted" | "denied" | "notDetermined";

export type RehearsalState = {
  id: string;
  /** One of the seven fixed kind words (interview, meeting, ...), never the learner's text. */
  kind: string;
  /** The event's calendar day (YYYY-MM-DD), or null when undated. */
  eventDate: string | null;
  allStagesDone: boolean;
  /** A run for this rehearsal already finished today (local day). */
  practisedToday: boolean;
};

export type PlanState = {
  /** The learner's last active local day (YYYY-MM-DD), or null. */
  lastActiveDay: string | null;
  streak: number;
  freezes: number;
  hearts: number;
  /** ISO instant at which the next heart arrives, or null. */
  heartsRefillAt: string | null;
  isPro: boolean;
  dueReviewCount: number;
  /** One open weakness category from the fixed taxonomy, or null. */
  weakCategory: string | null;
  /** Active rehearsals; the planner picks the nearest dated one itself, for each day. */
  rehearsals: RehearsalState[];
  /** 0 (Sunday) to 6, or null for no rest day. */
  restDay: number | null;
};

export type PlanInput = {
  /** The current instant, ISO 8601 with a zone designator. */
  now: string;
  /** IANA zone of the device. */
  timeZone: string;
  prefs: NotificationPrefs;
  permission: Permission;
  state: PlanState;
};

export type PlannedType = "streak" | "practice" | "rehearsal" | "hearts" | "recap";

export type PlannedNotification = {
  /** Always starts with `np-`: the scheduler cancels everything with that prefix and schedules exactly this list. */
  id: string;
  type: PlannedType;
  /** Local wall-clock time, `YYYY-MM-DDTHH:mm`, in the device zone. */
  fireAt: string;
  titleKey: string;
  bodyKey: string;
  params: Record<string, string | number>;
  /** A destination name (see tapDestination). */
  deepLink: string;
};

// ---------------------------------------------------------------------------------------------------------------
// Calendar helpers (Intl only, so DST and odd offsets such as +05:30 are right)
// ---------------------------------------------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");

type Parts = { y: number; m: number; d: number; h: number; mi: number };

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    formatters.set(zone, f);
  }
  return f;
}

function localParts(ms: number, zone: string): Parts {
  const out: Record<string, number> = {};
  for (const p of formatter(zone).formatToParts(new Date(ms))) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return { y: out.year, m: out.month, d: out.day, h: out.hour, mi: out.minute };
}

const dayString = (p: Pick<Parts, "y" | "m" | "d">) => `${p.y}-${pad(p.m)}-${pad(p.d)}`;

/** The learner's calendar day (YYYY-MM-DD) at an instant. */
export function localDay(ms: number, zone: string): string {
  return dayString(localParts(ms, zone));
}

/** Minutes after local midnight at an instant. */
export function localMinute(ms: number, zone: string): number {
  const p = localParts(ms, zone);
  return p.h * 60 + p.mi;
}

const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);

export function addDays(day: string, n: number): string {
  return new Date(dayMs(day) + n * 86_400_000).toISOString().slice(0, 10);
}

/** Whole calendar days from `a` to `b` (b - a). */
export const daysBetween = (a: string, b: string) => Math.round((dayMs(b) - dayMs(a)) / 86_400_000);

/** 0 (Sunday) to 6. */
export const weekdayOf = (day: string) => new Date(dayMs(day)).getUTCDay();

/**
 * The instant at which the wall clock in `zone` reads `day` at `minute`. Iterates on the zone's offset so a DST change
 * between the guess and the answer is corrected; a time that does not exist (the skipped hour) lands just after it.
 */
export function wallToInstant(day: string, minute: number, zone: string): number {
  const wallAsUtc = dayMs(day) + minute * 60_000;
  let guess = wallAsUtc;
  for (let i = 0; i < 3; i++) {
    const p = localParts(guess, zone);
    const shown = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi);
    const next = guess + (wallAsUtc - shown);
    if (next === guess) break;
    guess = next;
  }
  return guess;
}

const fireAtString = (day: string, minute: number) =>
  `${day}T${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`;

export const inQuietHours = (minute: number) =>
  minute >= POLICY.QUIET_START || minute < POLICY.QUIET_END;

/** The study minute as the planner uses it: a whole number inside the picker's range. */
export function clampStudyMinute(raw: number): number {
  if (!Number.isFinite(raw)) return POLICY.DEFAULT_STUDY_MINUTE;
  return Math.min(POLICY.STUDY_MAX, Math.max(POLICY.STUDY_MIN, Math.round(raw)));
}

/** Estimated minutes of practice for N due reviews (rounded half up, never below the minimum). */
export const practiceMinutes = (n: number) =>
  Math.max(POLICY.MIN_PRACTICE_MINUTES, Math.round((n * POLICY.SECONDS_PER_REVIEW) / 60));

// ---------------------------------------------------------------------------------------------------------------
// plan(): what the phone schedules
// ---------------------------------------------------------------------------------------------------------------

type Candidate = {
  rank: number;
  build: (day: string) => Omit<PlannedNotification, "id" | "fireAt">;
};

const KEEP_ORDER = { hearts: 0, study: 1, recap: 2 } as const;

export function plan(input: PlanInput): PlannedNotification[] {
  if (input.permission !== "granted") return [];
  const { prefs, state, timeZone: zone } = input;
  const nowMs = Date.parse(input.now);
  const today = localDay(nowMs, zone);
  const studyMinute = clampStudyMinute(prefs.study_minute);

  type Kept = { order: number; item: PlannedNotification };
  const kept: Kept[] = [];

  // --- the rehearsal reminder: the reference planner's own plan, one a day about the NEAREST event ---
  // (rehearsal-reminder-plan.ts decides the day, the moment, the rank and the rest-day / all-done / practised rules; the
  // study slot below only lets it compete for the day's one slot.) The window is 7 days, today included.
  const reminders = new Map<string, ReturnType<typeof planRehearsalReminders>[number]>();
  if (prefs.rehearsal) {
    for (const p of planRehearsalReminders({
      today,
      restDay: state.restDay,
      actives: state.rehearsals.map((r) => ({
        id: r.id,
        eventKind: r.kind as EventKind,
        eventDate: r.eventDate,
        allDone: r.allStagesDone,
        lastRunDay: r.practisedToday ? today : null,
      })),
      enabled: true,
      permission: "granted",
    })) {
      reminders.set(p.day, p);
    }
  }

  // --- study slot, one per day ---
  for (let offset = 0; offset < POLICY.REHEARSAL_WINDOW_DAYS; offset++) {
    const day = addDays(today, offset);
    if (wallToInstant(day, studyMinute, zone) <= nowMs) continue;
    const candidates: Candidate[] = [];

    if (offset <= 1) {
      if (
        prefs.streak &&
        state.streak >= POLICY.STREAK_MIN &&
        state.lastActiveDay === addDays(day, -1)
      ) {
        const freezes = Math.max(0, Math.floor(state.freezes));
        candidates.push({
          rank: STUDY_RANK.streak,
          build: () => ({
            type: "streak",
            titleKey: "streak.title",
            bodyKey:
              freezes === 0
                ? "streak.body.noFreeze"
                : freezes === 1
                  ? "streak.body.oneFreeze"
                  : "streak.body.freezes",
            params: (freezes === 0
              ? { streak: state.streak }
              : { streak: state.streak, freezes }) as Record<string, string | number>,
            deepLink: "today",
          }),
        });
      }
      const studiedToday = offset === 0 && state.lastActiveDay === today;
      if (prefs.practice && !studiedToday && (state.dueReviewCount > 0 || state.weakCategory)) {
        const due = state.dueReviewCount;
        candidates.push({
          rank: STUDY_RANK.practice,
          build: () =>
            due > 0
              ? {
                  type: "practice",
                  titleKey: "practice.title",
                  bodyKey: due === 1 ? "practice.body.reviewsOne" : "practice.body.reviews",
                  params: { n: due, minutes: practiceMinutes(due) } as Record<
                    string,
                    string | number
                  >,
                  deepLink: "practice",
                }
              : {
                  type: "practice",
                  titleKey: "practice.title",
                  bodyKey: "practice.body.weak",
                  params: { category: state.weakCategory as string },
                  deepLink: "practice",
                },
        });
      }
    }

    const reminder = reminders.get(day);
    if (reminder !== undefined) {
      const { days, eventKind, rehearsalId, rank } = reminder;
      candidates.push({
        rank,
        build: () => ({
          type: "rehearsal",
          titleKey: "rehearsal.title",
          bodyKey:
            days === 0
              ? "rehearsal.body.today"
              : days === 1
                ? "rehearsal.body.tomorrow"
                : "rehearsal.body.days",
          params: (days >= 2 ? { kind: eventKind, days } : { kind: eventKind }) as Record<
            string,
            string | number
          >,
          deepLink: `rehearsal:${rehearsalId}`,
        }),
      });
    }

    if (candidates.length === 0) continue;
    const best = candidates.reduce((a, b) => (b.rank < a.rank ? b : a));
    kept.push({
      order: KEEP_ORDER.study,
      item: {
        id: `np-study-${day}`,
        fireAt: fireAtString(day, studyMinute),
        ...best.build(day),
      },
    });
  }

  // --- hearts: one notification at the refill ---
  if (
    prefs.hearts &&
    state.hearts === 0 &&
    !state.isPro &&
    state.heartsRefillAt !== null &&
    Date.parse(state.heartsRefillAt) > nowMs
  ) {
    // Round UP to the minute so the notification is never earlier than the heart.
    const refillMs = Math.ceil(Date.parse(state.heartsRefillAt) / 60_000) * 60_000;
    let day = localDay(refillMs, zone);
    let minute = localMinute(refillMs, zone);
    if (inQuietHours(minute)) {
      // 21:30-23:59 moves to the next morning; 00:00-07:59 to the same morning.
      if (minute >= POLICY.QUIET_START) day = addDays(day, 1);
      minute = POLICY.QUIET_END;
    }
    kept.push({
      order: KEEP_ORDER.hearts,
      item: {
        id: "np-hearts",
        type: "hearts",
        fireAt: fireAtString(day, minute),
        titleKey: "hearts.title",
        bodyKey: "hearts.body",
        params: {},
        deepLink: "learn",
      },
    });
  }

  // --- weekly recap: the next Monday 10:00 that is still ahead ---
  if (prefs.recap) {
    for (let offset = 0; offset <= 7; offset++) {
      const day = addDays(today, offset);
      if (weekdayOf(day) !== POLICY.RECAP_WEEKDAY) continue;
      if (wallToInstant(day, POLICY.RECAP_MINUTE, zone) <= nowMs) continue;
      kept.push({
        order: KEEP_ORDER.recap,
        item: {
          id: `np-recap-${day}`,
          type: "recap",
          fireAt: fireAtString(day, POLICY.RECAP_MINUTE),
          titleKey: "recap.title",
          bodyKey: "recap.body.neutral",
          params: {},
          deepLink: "leaderboard",
        },
      });
      break;
    }
  }

  // --- the daily cap: at most 2 a local day, keeping hearts, then the study slot, then the recap ---
  const perDay = new Map<string, Kept[]>();
  for (const k of kept) {
    const day = k.item.fireAt.slice(0, 10);
    perDay.set(day, [...(perDay.get(day) ?? []), k]);
  }
  const result: PlannedNotification[] = [];
  for (const group of perDay.values()) {
    group.sort((a, b) => a.order - b.order);
    for (const k of group.slice(0, POLICY.DAILY_CAP)) result.push(k.item);
  }
  return result.sort((a, b) =>
    a.fireAt === b.fireAt ? a.id.localeCompare(b.id) : a.fireAt < b.fireAt ? -1 : 1,
  );
}

// ---------------------------------------------------------------------------------------------------------------
// admit(): what the server may push (the gate; the SQL function in slice N4 must agree with every fixture case)
// ---------------------------------------------------------------------------------------------------------------

export const FRIEND_PUSH_TYPES = ["gift", "duel", "nudge", "overtake"] as const;
export type FriendPushType = (typeof FRIEND_PUSH_TYPES)[number];
export type PushType = FriendPushType | "product";

export type AdmitInput = {
  type: string;
  now: string;
  /** The learner's stored zone ("UTC" when none is stored). */
  timeZone: string;
  prefs: Pick<NotificationPrefs, "friends">;
  /** Pushes the server already sent this learner today (their local day), all types. */
  sentToday: number;
  /** What the phone last reported as planned for today. */
  localPlanned: number;
  /** Pushes of this same type already sent today. */
  sentTodayOfType: number;
  /** Overtake pushes in the last 7 days. */
  weekOvertakes: number;
  /** This push was already deferred once (a deferred gift or duel is deferred only once). */
  alreadyDeferred: boolean;
};

export type AdmitResult =
  | { decision: "send" }
  | { decision: "defer"; notBefore: string }
  | { decision: "drop"; reason: string };

/** The next 08:00 local strictly after `nowMs`. */
function nextQuietEnd(nowMs: number, zone: string): number {
  const day = localDay(nowMs, zone);
  const todayEnd = wallToInstant(day, POLICY.QUIET_END, zone);
  return todayEnd > nowMs ? todayEnd : wallToInstant(addDays(day, 1), POLICY.QUIET_END, zone);
}

const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");

export function admit(input: AdmitInput): AdmitResult {
  const nowMs = Date.parse(input.now);
  const zone = input.timeZone;
  const quiet = inQuietHours(localMinute(nowMs, zone));

  if (input.type === "product") {
    // A support reply is not capped and not switchable, but it does not buzz in the night.
    return quiet
      ? { decision: "defer", notBefore: iso(nextQuietEnd(nowMs, zone)) }
      : { decision: "send" };
  }
  if (!(FRIEND_PUSH_TYPES as readonly string[]).includes(input.type)) {
    return { decision: "drop", reason: "unknown-type" };
  }
  if (!input.prefs.friends) return { decision: "drop", reason: "toggle-off" };

  if (input.type === "overtake") {
    // Never deferred: a stale "someone passed you" at 8 am is worse than none.
    if (quiet) return { decision: "drop", reason: "quiet-hours" };
    if (input.sentToday + input.localPlanned > 0) return { decision: "drop", reason: "cap" };
    if (input.weekOvertakes >= POLICY.OVERTAKE_WEEK_CAP)
      return { decision: "drop", reason: "weekly-cap" };
    return { decision: "send" };
  }

  if (quiet) return { decision: "defer", notBefore: iso(nextQuietEnd(nowMs, zone)) };
  const typeLimit = POLICY.DAILY_LIMIT_BY_TYPE[input.type];
  if (typeLimit !== undefined && input.sentTodayOfType >= typeLimit) {
    return { decision: "drop", reason: "type-limit" };
  }
  if (input.sentToday + input.localPlanned >= POLICY.DAILY_CAP) {
    // A gift or a duel waits for tomorrow, once; a nudge is not worth a second chance.
    if ((input.type === "gift" || input.type === "duel") && !input.alreadyDeferred) {
      const tomorrow = addDays(localDay(nowMs, zone), 1);
      return { decision: "defer", notBefore: iso(wallToInstant(tomorrow, POLICY.QUIET_END, zone)) };
    }
    return { decision: "drop", reason: "cap" };
  }
  return { decision: "send" };
}

// ---------------------------------------------------------------------------------------------------------------
// tapDestination(): where a tap goes (old builds only know "support")
// ---------------------------------------------------------------------------------------------------------------

export type TapData = { type?: string; kind?: string; id?: string };

/**
 * `build: "old"` is a build from before this foundation: it routes only support replies. `build: "new"` routes
 * everything below. An unknown type, or a friends push with an unknown kind, returns null: the tap just opens the app.
 */
export function tapDestination(data: TapData, build: "old" | "new"): string | null {
  if (data.type === "support") return "help";
  if (build === "old") return null;
  switch (data.type) {
    case "streak":
    case "nudge": // the type the shipped nudge trigger still sends
      return "today";
    case "practice":
      return "practice";
    case "hearts":
      return "learn";
    case "recap":
    case "overtake": // the type the shipped leaderboard push still sends
      return "leaderboard";
    case "rehearsal":
      return data.id ? `rehearsal:${data.id}` : "rehearsals";
    case "friends":
      switch (data.kind) {
        case "gift":
          return "friends";
        case "duel":
          return data.id ? `duel:${data.id}` : "friends";
        case "nudge":
          return "today";
        case "overtake":
          return "leaderboard";
        default:
          return null;
      }
    default:
      return null;
  }
}
