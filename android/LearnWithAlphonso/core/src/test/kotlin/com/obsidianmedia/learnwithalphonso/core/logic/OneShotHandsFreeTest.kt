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
