import copy from "../../tests/fixtures/one-shot-hands-free-copy.json";
import { handsFreeStatusLine, HANDS_FREE_PAUSE, HANDS_FREE_RESUME } from "./hands-free-copy";
import type { HandsFreeStatus } from "./hands-free-loop";

/**
 * The words of hands-free on the one-shot exercises, from one shared fixture (the native apps carry the same lines;
 * `one-shot-hands-free-parity.test.ts` keeps them identical). The paused lines are calls' own (`hands-free-copy.ts`).
 */
export type OneShotCopyKey = keyof typeof copy;

export function oneShotText(
  key: OneShotCopyKey,
  vars: Record<string, string | number> = {},
): string {
  return String(copy[key]).replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

/** The line under a one-shot exercise's mic while hands-free is on (null when there is nothing to say). */
export function oneShotStatusLine(status: HandsFreeStatus): string | null {
  switch (status.kind) {
    case "off":
      return null;
    case "waiting":
      return oneShotText("waiting");
    case "listening":
      return oneShotText("listening");
    default:
      // "Hearing you…" and the paused lines are the ones calls use.
      return handsFreeStatusLine(status);
  }
}

/** The switch's own second line: off, on, or on and paused. */
export function oneShotSubtitle(status: HandsFreeStatus): string {
  if (status.kind === "off") return oneShotText("subtitle_off");
  return status.kind === "paused" ? oneShotText("subtitle_paused") : oneShotText("subtitle_on");
}

export { HANDS_FREE_PAUSE, HANDS_FREE_RESUME };
