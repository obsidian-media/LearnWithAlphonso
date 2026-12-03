package com.obsidianmedia.learnwithalphonso.core.logic

import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/** Hold to talk, or tap to start and tap to stop: the behaviour, not the source text. */
class TalkLatchTest {
    @Test fun aRealHoldStartsAndItsReleaseSends() {
        val latch = TalkLatch()
        assertTrue(latch.press(recording = false, nowMs = 1_000))
        assertTrue(latch.release(nowMs = 1_600, completed = true))
    }

    @Test fun aQuickTapStartsAndKeepsRecording() {
        val latch = TalkLatch()
        assertTrue(latch.press(recording = false, nowMs = 1_000))
        assertFalse(latch.release(nowMs = 1_080, completed = true))
    }

    @Test fun theSecondTapSendsAndDoesNotStartAnother() {
        val latch = TalkLatch()
        assertFalse(latch.press(recording = true, nowMs = 1_000))
        assertTrue(latch.release(nowMs = 1_050, completed = true))
    }

    @Test fun aCancelledPressAlwaysEndsTheTurn() {
        val latch = TalkLatch()
        latch.press(recording = false, nowMs = 1_000)
        assertTrue(latch.release(nowMs = 1_050, completed = false))
    }

    @Test fun aReleaseWithNoPressDoesNothing() {
        assertFalse(TalkLatch().release(nowMs = 1_000, completed = true))
    }
}
