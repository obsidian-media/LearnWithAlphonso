/**
 * The talk button's words and its recording cap, the same on the web, iOS (`LearnWithAlphonsoKit/TalkInput.swift`) and
 * Android (`core/logic/TalkInput.kt`); `talk-input-parity.test.ts` keeps the three identical.
 *
 * Owner decision 2026-12-02, answering whether to add a tap alternative to hold-to-talk: "yes and also we should add
 * hands free option too , no ?". Every talk button is hold-to-talk OR tap to start and tap to stop, so nobody who
 * cannot hold a press (switch access, a motor impairment, a tired thumb) is shut out. Hands-free is the other half.
 */
export const TALK_LABEL = "Hold to talk";
export const TALK_HINT =
  "Hold, speak, then let go to send. Or tap once to start and tap again to stop.";
export const TALK_STATE_RECORDING = "Recording";
export const TALK_STATE_READY = "Ready";
export const TALK_IDLE_LINE = "Hold to talk, or tap to start and tap to stop.";
export const TALK_RECORDING_LINE = "Listening. Let go or tap to send.";
export const TALK_DIDNT_CATCH = "Didn't catch that. Hold the button, or tap it, while you speak.";
/** A recording a learner started with a tap and forgot stops and sends itself after this many milliseconds. */
export const TALK_MAX_RECORD_MS = 60_000;
