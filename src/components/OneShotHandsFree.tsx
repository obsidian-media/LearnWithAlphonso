import { DsButton, DsSwitch } from "./ds/Blocks";
import { HANDS_FREE_TOGGLE } from "@/lib/hands-free-copy";
import {
  HANDS_FREE_PAUSE,
  HANDS_FREE_RESUME,
  oneShotStatusLine,
  oneShotSubtitle,
  oneShotText,
} from "@/lib/one-shot-hands-free-copy";
import { HandsFreeSwitch, type HandsFreeCall } from "./HandsFreeSwitch";

/**
 * The hands-free row of a one-shot exercise: the switch (one shared setting, with the once-per-device safety note), what
 * it is doing, a Pause or Resume, and, between a result and the next word, how soon the next word comes. Render nothing
 * when the browser cannot do hands-free (`call` is undefined): those learners keep hold or tap.
 */
export function OneShotHandsFree({
  call,
  live,
  nextIn,
  onNextNow,
  waitingNext = false,
}: {
  call: HandsFreeCall | undefined;
  /** The screen is waiting for an answer (so the status line applies). */
  live: boolean;
  /** Seconds until the next word comes by itself, or null when it is not counting. */
  nextIn: number | null;
  onNextNow?: () => void;
  /** Reduce Motion or a hidden tab: no countdown, a Next button instead (phrasebook rows). */
  waitingNext?: boolean;
}) {
  if (!call) return null;
  const line = call.on && live ? oneShotStatusLine(call.status) : null;
  const paused = call.status.kind === "paused";
  return (
    <div data-testid="one-shot-hands-free" className="grid gap-2">
      <div className="rounded-[14px] border border-ds-line bg-ds-card px-3 pt-2">
        <HandsFreeSwitch call={call} />
        <p className="-mt-1 pb-2 ds-type-caption text-ds-ink-soft">
          {oneShotSubtitle(call.status)}
        </p>
      </div>
      {call.on && line && (
        <p
          role="status"
          data-testid="one-shot-status"
          className="justify-self-center rounded-full bg-ds-choice-tint px-3 py-1 ds-type-footnote font-bold text-ds-choice"
        >
          {line}
        </p>
      )}
      {call.on && live && (
        <DsButton variant="secondary" onClick={call.onTogglePause}>
          {paused ? HANDS_FREE_RESUME : HANDS_FREE_PAUSE}
        </DsButton>
      )}
      {call.on && waitingNext && onNextNow && (
        <DsButton variant="primary" onClick={onNextNow}>
          {oneShotText("next_now")}
        </DsButton>
      )}
      {call.on && nextIn !== null && (
        <p
          role="status"
          data-testid="one-shot-next-in"
          className="text-center ds-type-footnote font-bold"
        >
          {oneShotText("next_in", { n: nextIn })}{" "}
          {onNextNow && (
            <button type="button" onClick={onNextNow} className="underline">
              {oneShotText("next_now")}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
