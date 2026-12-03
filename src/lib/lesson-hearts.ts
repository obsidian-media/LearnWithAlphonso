import type { ProStatus } from "./use-pro-status";

/**
 * What the lesson does with hearts for each state of the Pro check (/api/pro-status). The rule, the same on every
 * platform: hearts are charged only for a learner KNOWN to be free, "unlimited" is shown only for a learner known to
 * be Pro, and while the check is still running (or it failed) the header shows no heart count at all, because either
 * number would be a claim the app cannot back. The server settles hearts itself and skips Pro (lose_heart and the
 * lesson settlement), so this is presentation and the local mirror only.
 */
export type HudHearts = number | null | "unknown";

/** The hearts pill: the count for free, null (shown as an infinity sign) for Pro, "unknown" (nothing shown) otherwise. */
export function hudHeartsFor(state: ProStatus["state"], hearts: number): HudHearts {
  if (state === "pro") return null;
  if (state === "free") return hearts;
  return "unknown";
}

/** Whether a wrong answer costs a heart right now: only for a known free learner. */
export function chargesHeart(state: ProStatus["state"]): boolean {
  return state === "free";
}
