import { useCallback, useEffect, useRef, useState } from "react";
import type { PhaseKind } from "./avatar/machine";
import { HECTOR_TUNING } from "./hands-free-loop";
import { HANDS_FREE_NOTE_SEEN_KEY } from "./hands-free-copy";
import { readOneShotHandsFree, writeOneShotHandsFree } from "./hands-free-preference";
import { oneShotText } from "./one-shot-hands-free-copy";
import { handsFreeSupported, useHandsFree } from "./use-hands-free";
import type { HandsFreeCall } from "@/components/HandsFreeSwitch";

/**
 * A one-shot exercise's turn ends 1.2 s after the learner stops (the screen's own 6 s ring is its cap, and it sends);
 * nobody speaking for 8 s pauses, and so do noise, a failure and an interruption, exactly as on a call.
 */
export const ONE_SHOT_TUNING = HECTOR_TUNING;
/** The next word comes by itself after this long (owner: "the next word come by itself after 2 seconds"). */
export const AUTO_ADVANCE_MS = 2000;

function noteConfirmed(): boolean {
  try {
    return window.localStorage.getItem(HANDS_FREE_NOTE_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * The switch's state for a one-shot exercise screen: whether the browser can do hands-free (as calls: elsewhere there
 * is no switch and hold or tap only), the learner's shared choice, and the way the capture reports back. Call it BEFORE
 * `useSpeechCapture` (which takes `handsFree`, `onNoWords`, `onFailure`, `onMicDenied` from it), then call
 * `useOneShotHandsFree` with the capture.
 */
export function useOneShotHandsFreeSetup() {
  // Read after mount, so the server and the first client render agree (no switch), then the browser decides.
  const [supported, setSupported] = useState(false);
  useEffect(() => setSupported(handsFreeSupported()), []);
  const [wanted, setWanted] = useState(false);
  useEffect(() => {
    // The shared choice carries into every one-shot screen on this device, once the safety note was confirmed.
    if (document.hidden) return;
    if (handsFreeSupported() && noteConfirmed() && readOneShotHandsFree()) setWanted(true);
  }, []);
  const reportRef = useRef<{ noWords: () => void; failed: () => void } | null>(null);
  return {
    supported,
    wanted,
    setWanted,
    reportRef,
    noWords: useCallback(() => reportRef.current?.noWords(), []),
    failed: useCallback(() => reportRef.current?.failed(), []),
    // A refused microphone drops back to hold or tap for now; the stored choice is kept.
    micDenied: useCallback(() => setWanted(false), []),
  };
}

type CaptureLike = {
  state: "idle" | "recording" | "transcribing";
  starting: boolean;
  start: () => Promise<void> | void;
  stop: () => void;
  cancel: () => void;
  getStream: () => MediaStream | null;
};

/**
 * Runs hands-free against a one-shot exercise. `live` is whether the screen is waiting for an answer (not showing a
 * result, not done); `speaking` is whether the word is being played (half-duplex: the mic never opens under it).
 */
export function useOneShotHandsFree(
  setup: ReturnType<typeof useOneShotHandsFreeSetup>,
  {
    capture,
    live,
    speaking,
    failure,
    partner,
  }: {
    capture: CaptureLike;
    live: boolean;
    speaking: boolean;
    failure: string | null;
    partner: string;
  },
) {
  const phase: PhaseKind = capture.starting
    ? "requestingPermission"
    : capture.state === "recording"
      ? "recording"
      : capture.state === "transcribing"
        ? "transcribing"
        : speaking
          ? "speaking"
          : "idle";
  const hf = useHandsFree({
    wanted: setup.wanted,
    live,
    tuning: ONE_SHOT_TUNING,
    phase,
    failure,
    getStream: () => capture.getStream?.() ?? null,
    // Optional calls: a screen under test may hand over a partial capture.
    controls: {
      begin: () => void capture.start?.(),
      end: () => capture.stop?.(),
      cancel: () => capture.cancel?.(),
    },
  });
  setup.reportRef.current = hf;
  const call: HandsFreeCall | undefined = setup.supported
    ? {
        on: setup.wanted,
        onChange: (next: boolean) => {
          if (next) hf.prime();
          writeOneShotHandsFree(next);
          setup.setWanted(next);
        },
        status: hf.status,
        onTogglePause: hf.togglePause,
        partner,
        noteBody: oneShotText("first_use_body", { partner }),
      }
    : undefined;
  return { call, status: hf.status, on: setup.wanted && live };
}

/**
 * The next word comes by itself after `AUTO_ADVANCE_MS` while hands-free is on and not paused. With Reduce Motion it
 * waits for the learner's Next instead. Returns the whole seconds left (2, then 1) while it counts, else null.
 */
export function useAutoAdvance({
  active,
  reduceMotion,
  onAdvance,
}: {
  active: boolean;
  reduceMotion: boolean;
  onAdvance: () => void;
}): number | null {
  const [left, setLeft] = useState<number | null>(null);
  const advanceRef = useRef(onAdvance);
  advanceRef.current = onAdvance;
  // A hidden tab is not a place to bring the next word: no countdown runs while it is hidden (the learner's Next is
  // still there), and coming back starts the two seconds afresh.
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  useEffect(() => {
    if (!active || reduceMotion || hidden) {
      setLeft(null);
      return;
    }
    setLeft(Math.ceil(AUTO_ADVANCE_MS / 1000));
    const tick = setInterval(() => setLeft((n) => (n && n > 1 ? n - 1 : n)), 1000);
    const go = setTimeout(() => advanceRef.current(), AUTO_ADVANCE_MS);
    return () => {
      clearInterval(tick);
      clearTimeout(go);
      setLeft(null);
    };
  }, [active, reduceMotion, hidden]);
  return left;
}

/**
 * The row the phrasebook's hands-free loop listens to after `from`, and whether that is a loop back to the first
 * (which it says out loud). With one phrase there is nothing to loop back to, so it just listens again.
 */
export function nextLoopRow(from: number, count: number): { row: number; loopedBack: boolean } {
  const row = (from + 1) % count;
  return { row, loopedBack: row === 0 && count > 1 };
}
