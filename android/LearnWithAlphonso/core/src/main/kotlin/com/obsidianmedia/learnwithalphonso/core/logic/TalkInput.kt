package com.obsidianmedia.learnwithalphonso.core.logic

/**
 * The talk button's words and its recording cap, the same on Android, iOS (`LearnWithAlphonsoKit/TalkInput.swift`) and
 * the web (`src/lib/talk-input.ts`); a source guard keeps the three identical.
 *
 * Owner decision 2026-12-02, answering whether to add a tap alternative to hold-to-talk: "yes and also we should add
 * hands free option too , no ?". Every talk button is hold-to-talk OR tap to start and tap to stop, so nobody who
 * cannot hold a press (Switch Access, a motor impairment, a tired thumb) is shut out. Hands-free is the other half.
 */
object TalkInput {
    const val LABEL = "Hold to talk"
    const val HINT = "Hold, speak, then let go to send. Or tap once to start and tap again to stop."
    const val STATE_RECORDING = "Recording"
    const val STATE_READY = "Ready"
    const val IDLE_LINE = "Hold to talk, or tap to start and tap to stop."
    const val RECORDING_LINE = "Listening. Let go or tap to send."
    const val DIDNT_CATCH = "Didn't catch that. Hold the button, or tap it, while you speak."

    /** A recording a learner started with a tap and forgot stops and sends itself after this long. */
    const val MAX_RECORD_MS = 60_000L
}
