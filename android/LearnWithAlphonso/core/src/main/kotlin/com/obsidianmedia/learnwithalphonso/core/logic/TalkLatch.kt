package com.obsidianmedia.learnwithalphonso.core.logic

/**
 * The hold-or-tap rule of the talk button as a small value, so it can be tested without a screen (the iPhone twin is
 * `TalkLatch.swift`, the web's is in `PracticeCall.tsx`). A press released within [SayItRight.LATCH_MS] is a tap: it
 * leaves the recording on, and the next tap, or a long hold's release, sends it.
 */
class TalkLatch {
    private var pressedAt: Long? = null
    private var wasRecording = false

    /** A press began. True when it should start a recording (none is running); false for the second tap of a pair. */
    fun press(recording: Boolean, nowMs: Long): Boolean {
        pressedAt = nowMs
        wasRecording = recording
        return !recording
    }

    /**
     * The press ended. True when the recording should be sent: after a real hold, on the second tap, or when the gesture
     * did not complete (a cancelled press always ends the turn). A quick first tap returns false and keeps recording.
     */
    fun release(nowMs: Long, completed: Boolean): Boolean {
        val start = pressedAt ?: return false
        pressedAt = null
        return !completed || SayItRight.releaseStops(nowMs - start, wasRecording)
    }
}
