/**
 * What the streak-freeze explainer, the "your freeze saved your streak" card and the zero-freezes line say, and the
 * few rules behind them. The facts are the server's (supabase/migrations/20261114100000_local_days.sql spends one on a
 * two-day gap, earns one when a streak reaches a multiple of 10; 20261120130000_gift_streak_freeze.sql gifts one).
 * The iPhone and Android apps carry the same words (StreakFreezeCopy.swift, StreakFreezeCopy.kt); tests/fixtures/
 * streak-freeze-copy.json is the one copy of them that every platform's test reads, so they cannot drift.
 */

/** The day a streak earns its next freeze: the next multiple of 10 above the streak. */
export function nextFreezeMilestone(streak: number): number {
  const s = Math.max(0, Math.floor(streak));
  return (Math.floor(s / 10) + 1) * 10;
}

export const FREEZE_FACTS: readonly { icon: string; title: string; body: string }[] = [
  {
    icon: "🛡️",
    title: "Miss one day, keep your streak.",
    body: "A freeze is used on its own when you come back after one missed day. Nothing to tap.",
  },
  { icon: "🔟", title: "Earn one every 10 days.", body: "Hit day 10, 20, 30 and so on." },
  {
    icon: "⛔",
    title: "Only covers one day.",
    body: "Miss two days in a row and the streak starts over.",
  },
  {
    icon: "🎁",
    title: "Friends can gift one.",
    body: "Open a friend to send yours.",
  },
];

export const FREEZE_SHEET_TITLE = "Streak freezes";
export const FREEZE_SHEET_SUBTITLE = "Each one covers one missed day";
export const FREEZE_SHEET_DONE = "Got it";

/** "2 streak freezes" / "1 streak freeze". */
export function freezeCountText(freezes: number): string {
  return `${freezes} streak freeze${freezes === 1 ? "" : "s"}`;
}

/** The line under the streak card when the learner holds none; names the day the next one comes. */
export function zeroFreezesLine(streak: number): string {
  return `Reach a ${nextFreezeMilestone(streak)}-day streak to earn one.`;
}

export const FREEZE_SAVED_KICKER = "Streak saved";
export const FREEZE_SAVED_TITLE = "Your freeze saved your streak";
export const FREEZE_SAVED_DONE = "Nice";

/** "1 freeze left" / "2 freezes left" / "No freezes left". */
export function freezesLeftText(freezes: number): string {
  if (freezes <= 0) return "No freezes left.";
  return `${freezes} freeze${freezes === 1 ? "" : "s"} left.`;
}

/**
 * The card's body. The freeze is spent by the lesson that carries the learner past the missed day, so on that same day
 * the missed day is "yesterday"; opened on a later day it says "a day" rather than name the wrong one.
 */
export function freezeSavedBody(args: { savedToday: boolean; streak: number; freezes: number }) {
  const lead = args.savedToday
    ? "You missed yesterday, so a freeze covered it."
    : "You missed a day, so a freeze covered it.";
  const streak = args.savedToday
    ? `Streak still ${args.streak}.`
    : `Your streak is ${args.streak}.`;
  return `${lead} ${streak} ${freezesLeftText(args.freezes)}`;
}

/**
 * Whether the saved card should show: the server recorded a spend (user_progress.freeze_saved_on) and this device has
 * not yet dismissed that very day. Dismissing stores the day, so the next spend (a later day) shows again.
 */
export function shouldShowFreezeSaved(savedOn: string | null, seenOn: string | null): boolean {
  return savedOn !== null && savedOn !== seenOn;
}

const seenKey = (userId: string) => `lwa.freezeSavedSeen.v1.${userId}`;

export function readFreezeSavedSeen(userId: string): string | null {
  try {
    return localStorage.getItem(seenKey(userId));
  } catch {
    return null;
  }
}

export function writeFreezeSavedSeen(userId: string, day: string): void {
  try {
    localStorage.setItem(seenKey(userId), day);
  } catch {
    // Private mode: the card shows again on the next visit, which is the safe way to fail.
  }
}
