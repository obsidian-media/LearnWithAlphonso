import type { JourneyState, JourneyStepOut } from "./journey-api";

/**
 * Pro is known only when the server said true or false. `justPaid` (the learner has just come back from checkout and
 * the entitlement has not landed) makes a `false` unknown too: nobody is locked out of what they just paid for.
 * Unknown is never "free".
 */
export function journeyProKnown(state: JourneyState, justPaid = false): boolean {
  if (state.pro === null) return false;
  if (state.pro === false && justPaid) return false;
  return true;
}

/** A step the learner cannot start: only when Pro is known to be false and the server marked the step Pro. */
export function stepLocked(state: JourneyState, step: JourneyStepOut, justPaid = false): boolean {
  return journeyProKnown(state, justPaid) && state.pro === false && step.access === "pro";
}

/** Whether the Pro chips show at all: never while Pro is unknown. */
export function showChips(state: JourneyState, justPaid = false): boolean {
  const j = state.journey;
  return (
    journeyProKnown(state, justPaid) &&
    j !== null &&
    j.steps.some((s) => stepLocked(state, s, justPaid))
  );
}

/**
 * The client never blocks a Start on its own read: the server decides (a 402 opens the paywall). Always true; it is a
 * function so the rule has one name and one test.
 */
export function startAllowedLocally(_state: JourneyState, _step: JourneyStepOut): true {
  return true;
}
