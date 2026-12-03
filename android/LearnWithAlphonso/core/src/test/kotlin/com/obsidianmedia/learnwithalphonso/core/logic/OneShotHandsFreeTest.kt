package com.obsidianmedia.learnwithalphonso.core.logic

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class OneShotHandsFreeTest {
    private class MapStore(val map: MutableMap<String, Boolean> = mutableMapOf()) : HandsFreeStore {
        override fun getBoolean(key: String, default: Boolean) = map[key] ?: default
        override fun putBoolean(key: String, value: Boolean) { map[key] = value }
    }

    @Test fun itListensOnlyWhileWaitingForAnAnswerAndNotUnderTheWord() {
        assertTrue(OneShotHandsFreeRule.shouldListen(switchOn = true, waitingForAnswer = true, modelPlaying = false))
        assertFalse(OneShotHandsFreeRule.shouldListen(switchOn = false, waitingForAnswer = true, modelPlaying = false))
        assertFalse(OneShotHandsFreeRule.shouldListen(switchOn = true, waitingForAnswer = false, modelPlaying = false))
        assertFalse(OneShotHandsFreeRule.shouldListen(switchOn = true, waitingForAnswer = true, modelPlaying = true))
    }

    /** The review's blocker as behaviour: drive the real loop the way a screen does, and the mic opens only at the end. */
    @Test fun theMicNeverOpensWhileThePromptIsAskedForFetchedOrSpoken() {
        val loop = HandsFreeLoop(HandsFreeLoop.Tuning.HECTOR)
        val effects = mutableListOf<HandsFreeLoop.Effect>()
        fun sync(awaiting: Boolean, preparing: Boolean, playing: Boolean) {
            val said = OneShotHandsFreeRule.wordBeingSaid(awaiting, preparing, playing)
            val listen = OneShotHandsFreeRule.shouldListen(switchOn = true, waitingForAnswer = true, modelPlaying = said)
            effects += loop.handle(if (listen) HandsFreeLoop.Event.Enable else HandsFreeLoop.Event.Disable)
        }
        sync(awaiting = OneShotHandsFreeRule.awaitingFirstWord(true, true, null, 0), preparing = false, playing = false)
        sync(awaiting = false, preparing = true, playing = false)
        sync(awaiting = false, preparing = false, playing = true)
        assertEquals(emptyList<HandsFreeLoop.Effect>(), effects, "the mic opened under or before the word")
        sync(awaiting = false, preparing = false, playing = false)
        assertEquals(listOf(HandsFreeLoop.Effect.BEGIN_TURN), effects)
    }

    @Test fun theNextRoundWaitsForItsOwnWord() {
        assertTrue(OneShotHandsFreeRule.awaitingFirstWord(true, true, 0, 1))
        assertFalse(OneShotHandsFreeRule.awaitingFirstWord(true, true, 1, 1))
        assertFalse(OneShotHandsFreeRule.awaitingFirstWord(false, true, null, 1))
    }

    @Test fun theNextWordComesAfterTwoSeconds() = assertEquals(2_000L, OneShotHandsFreeRule.AUTO_ADVANCE_MS)

    @Test fun thePhrasebookLoopsBackToTheFirstAndSaysSo() {
        assertEquals(1 to false, OneShotHandsFreeRule.nextLoopRow(0, 4))
        assertEquals(3 to false, OneShotHandsFreeRule.nextLoopRow(2, 4))
        assertEquals(0 to true, OneShotHandsFreeRule.nextLoopRow(3, 4))
        assertEquals(0 to false, OneShotHandsFreeRule.nextLoopRow(0, 1))
    }

    @Test fun theSettingIsSeparateFromCallsAndNeedsTheNote() {
        val store = MapStore()
        val pref = OneShotHandsFreePreference(store)
        pref.remember(true)
        assertTrue(pref.isOn)
        assertFalse(pref.shouldStartOn)
        store.putBoolean(HandsFreeCopy.NOTE_SEEN_KEY, true)
        assertTrue(pref.shouldStartOn)
        assertFalse(HandsFreePreference(store).isPreferred)
    }

    @Test fun theLines() {
        assertEquals("Next word in 2…", OneShotHandsFreeCopy.nextIn(2))
        assertEquals("Your turn in a moment", OneShotHandsFreeCopy.statusLine(HandsFreeLoop.Status.Waiting))
        assertEquals("Listening. Just say it.", OneShotHandsFreeCopy.statusLine(HandsFreeLoop.Status.Listening))
        assertNull(OneShotHandsFreeCopy.statusLine(HandsFreeLoop.Status.Off))
        assertEquals("Talks back and listens for you", OneShotHandsFreeCopy.subtitle(HandsFreeLoop.Status.Off))
        assertEquals("On, paused", OneShotHandsFreeCopy.subtitle(HandsFreeLoop.Status.Paused(HandsFreeLoop.PauseReason.BY_LEARNER)))
    }
}
