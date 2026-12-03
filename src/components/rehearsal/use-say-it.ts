import { useEffect, useRef, useState } from "react";
import type { Course } from "@/data/courses";
import { useOptionalAiConsent } from "@/lib/ai-consent-context";
import { checkPhrase, type PhraseCheck } from "@/lib/phrase-check";
import { MAX_RECORD_MS } from "@/lib/say-the-picture";
import { useSpeechCapture } from "@/lib/use-speech-capture";
import {
  AUTO_ADVANCE_MS,
  nextLoopRow,
  useOneShotHandsFree,
  useOneShotHandsFreeSetup,
} from "@/lib/use-one-shot-hands-free";
import { oneShotText } from "@/lib/one-shot-hands-free-copy";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { voicePlayback } from "@/lib/voice-playback";

/**
 * "Say it" in the phrasebook: one recording at a time across the rows. The learner's words are never kept: only the
 * outcome for the phrase they were saying (a PhraseCheck made of the EXPECTED phrase's own words) is held, in memory,
 * for as long as the screen is open. Nothing is stored, logged or replayed.
 */
export function useSayIt(course: Course, phrases: readonly string[]) {
  const consent = useOptionalAiConsent();
  const needsConsent = !!consent && !consent.granted;
  const [active, setActive] = useState<number | null>(null);
  const [results, setResults] = useState<Record<number, PhraseCheck>>({});
  const activeRef = useRef<number | null>(null);
  const phrasesRef = useRef(phrases);
  phrasesRef.current = phrases;

  // Hands-free (one shared setting for the one-shot exercises): it listens row by row. `hfRow` is the row being listened
  // to (null between rows and while paused-off); after a row's result the next row opens by itself, and after the last
  // it loops back to the first and says so (owner: "loop back to the start and it should be mentioned that it did loop back").
  const hfSetup = useOneShotHandsFreeSetup();
  const [hfRow, setHfRow] = useState<number | null>(null);
  const [loopedBack, setLoopedBack] = useState(false);
  const hfRowRef = useRef<number | null>(null);
  hfRowRef.current = hfRow;
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // With Reduce Motion (or a hidden tab) the next phrase waits for the learner's Next instead of coming by itself.
  const reduceMotion = usePrefersReducedMotion();
  const [waitingFrom, setWaitingFrom] = useState<number | null>(null);
  const proceed = (from: number) => {
    setWaitingFrom(null);
    const n = phrasesRef.current.length;
    if (n === 0) return;
    const { row, loopedBack: looped } = nextLoopRow(from, n);
    setLoopedBack(looped);
    setHfRow(row);
  };
  const goNext = (from: number) => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    setHfRow(null);
    if (reduceMotion) {
      setWaitingFrom(from);
      return;
    }
    advanceTimer.current = setTimeout(() => {
      advanceTimer.current = null;
      if (document.hidden) setWaitingFrom(from);
      else proceed(from);
    }, AUTO_ADVANCE_MS);
  };
  useEffect(
    () => () => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
    },
    [],
  );
  const settle = (check: PhraseCheck, advance = true) => {
    const at = activeRef.current;
    if (at !== null) setResults((r) => ({ ...r, [at]: check }));
    // A row that was listened to by hands-free moves the loop on, whatever the result was (but not after a pause).
    if (advance && at !== null && hfSetup.wanted && hfRowRef.current === at) goNext(at);
  };
  const capture = useSpeechCapture({
    course,
    reportNoWords: true,
    handsFree: hfSetup.wanted && hfRow !== null,
    onFailure: hfSetup.failed,
    onMicDenied: hfSetup.micDenied,
    onNoWords: () => {
      // Noise or silence is shown on the row as "not yet" (as before) and also pauses the loop, like a call.
      const looping = hfSetup.wanted && hfRowRef.current !== null;
      settle({ result: "not_yet", listenAgain: [] }, !looping);
      if (looping) hfSetup.noWords();
    },
    onTranscript: (text, _confidence, words) => {
      const at = activeRef.current;
      if (at === null) return;
      settle(checkPhrase(phrasesRef.current[at] ?? "", text, words));
    },
  });
  const recording = capture.state === "recording";
  const hf = useOneShotHandsFree(hfSetup, {
    capture,
    live: hfSetup.wanted && hfRow !== null,
    speaking: false,
    failure: capture.error,
    partner: "Alphonso",
  });
  // Turning the switch on starts at the first row; turning it off drops the loop.
  useEffect(() => {
    if (hfSetup.wanted) {
      if (hfRowRef.current === null && !advanceTimer.current) setHfRow(0);
    } else {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
      setHfRow(null);
      setLoopedBack(false);
      setWaitingFrom(null);
    }
  }, [hfSetup.wanted]);
  // The loop opens the mic on the row it is on: the same start as a tap on that row's mic.
  const hfBegin = useRef<() => void>(() => {});
  hfBegin.current = () => {
    const at = hfRowRef.current;
    if (at === null) return;
    voicePlayback().stop();
    activeRef.current = at;
    setActive(at);
    setResults((r) => {
      const { [at]: _dropped, ...rest } = r;
      return rest;
    });
    capture.clearError();
  };
  useEffect(() => {
    if (hfSetup.wanted && hfRow !== null) hfBegin.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hfRow]);

  const stopRef = useRef(capture.stop);
  stopRef.current = capture.stop;
  useEffect(() => {
    if (!recording) return;
    const t = setTimeout(() => stopRef.current(), MAX_RECORD_MS);
    return () => clearTimeout(t);
  }, [recording]);

  /** Tap the mic of row `index`: starts a recording, or sends the one in progress. */
  const toggle = (index: number) => {
    if (needsConsent) {
      void consent?.requestConsent();
      return;
    }
    if (capture.state === "transcribing") return;
    if (capture.state === "recording") {
      capture.stop();
      return;
    }
    voicePlayback().stop();
    // A tap on a row takes over the loop: it listens to that row and carries on from there.
    if (hfSetup.wanted) setHfRow(index);
    activeRef.current = index;
    setActive(index);
    setResults((r) => {
      const { [index]: _dropped, ...rest } = r;
      return rest;
    });
    capture.clearError();
    void capture.start();
  };

  return {
    canRecord: capture.canRecord,
    needsConsent,
    /** The row being recorded or checked, or null. */
    busyRow: capture.state === "idle" && !capture.starting ? null : active,
    state: capture.state,
    results,
    /** The existing mic / upload / quota message, for the row last used. */
    errorRow: active,
    error: capture.error,
    toggle,
    /** Hands-free for the phrasebook: the switch, the row it is listening to, and the loop-back line. */
    handsFree: {
      call: hf.call,
      row: hfRow,
      live: hfSetup.wanted && hfRow !== null,
      loopedBack: loopedBack ? oneShotText("loop_back") : null,
      /** Reduce Motion (or a hidden tab): the loop waits for this Next. */
      waitingNext: waitingFrom !== null,
      nextNow: () => {
        if (waitingFrom !== null) proceed(waitingFrom);
      },
    },
  };
}
