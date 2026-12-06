package com.obsidianmedia.learnwithalphonso.ui.learn

import com.obsidianmedia.learnwithalphonso.MainDispatcherRule
import com.obsidianmedia.learnwithalphonso.core.content.Course
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyLearnLoad
import com.obsidianmedia.learnwithalphonso.core.rehearsal.EntryLoad
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalState
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/**
 * The always-on rehearsal and journey state, tested with fake sources (no container, no network). The fake ignores cancellation
 * while it waits, like a request that is already on the wire: only the state's own generation and identity checks can stop a
 * late answer for the previous course or account from landing.
 */
class RehearsalSideStateTest {
    @get:Rule val main = MainDispatcherRule()

    private class Pending(val course: String, val gate: CompletableDeferred<EntryLoad> = CompletableDeferred())

    private class FakeSources : SideSources {
        val pending = mutableListOf<Pending>()
        val told = mutableListOf<String>()
        var retryOnResume = false
        override suspend fun loadRehearsals(course: String): EntryLoad {
            val p = Pending(course).also { pending += it }
            return withContext(NonCancellable) { p.gate.await() }
        }
        override suspend fun loadJourney(course: String): JourneyLearnLoad = JourneyLearnLoad.Off
        override fun retryRehearsalsOnResume() = retryOnResume
        override fun reloadJourneyOnResume() = false
        override fun onCourse(course: String) { told += "course:$course" }
        override fun onAccountChanged() { told += "account" }
        override fun onRehearsalsLoaded(course: String, state: RehearsalState) { told += "loaded:$course" }
        override fun onRehearsalsOff() { told += "off" }
    }

    private val loaded = EntryLoad.Loaded(RehearsalState())

    @Test
    fun `a late answer for the previous course is dropped, and the planner is never fed it`() = runBlocking {
        val src = FakeSources()
        var now = 1_000L
        val side = RehearsalSideState(src) { now }
        val en = side.refresh("u1", Course.ENGLISH)
        assertNotNull(en)
        assertEquals(listOf("en"), src.pending.map { it.course })
        // The learner moves to French while the English read is still on the wire.
        val fr = side.refresh("u1", Course.FRENCH)
        assertNotNull(fr)
        src.pending[0].gate.complete(loaded)
        en!!.join()
        assertNull("the old course's answer must not become the new course's state", side.rehearsal.value)
        assertFalse("the planner is never told rehearsals for the course the learner left", "loaded:en" in src.told)
        // The current course's own answer lands.
        src.pending[1].gate.complete(loaded)
        fr!!.join()
        assertNotNull(side.rehearsal.value)
        assertTrue("loaded:fr" in src.told)
    }

    @Test
    fun `a late answer for the previous account is dropped on the same course`() = runBlocking {
        val src = FakeSources()
        val side = RehearsalSideState(src) { 1_000L }
        val first = side.refresh("u1", Course.ENGLISH)!!
        val second = side.refresh("u2", Course.ENGLISH)!!
        src.pending[0].gate.complete(loaded)
        first.join()
        assertNull(side.rehearsal.value)
        assertFalse("loaded:en" in src.told)
        src.pending[1].gate.complete(EntryLoad.Off)
        second.join()
        assertNull(side.rehearsal.value)
        assertTrue("off" in src.told)
    }

    @Test
    fun `adopt empties the state at once, and an account change also clears what the planner was told`() = runBlocking {
        val src = FakeSources()
        val side = RehearsalSideState(src) { 1_000L }
        val read = side.refresh("u1", Course.ENGLISH)!!
        src.pending[0].gate.complete(loaded)
        read.join()
        assertNotNull(side.rehearsal.value)
        // Nothing changed: nothing is emptied.
        assertFalse(side.adopt("u1", Course.ENGLISH))
        assertNotNull(side.rehearsal.value)
        // Another course: emptied, the planner hears of the course but not of an account change.
        assertTrue(side.adopt("u1", Course.FRENCH))
        assertNull(side.rehearsal.value)
        assertNull(side.journey.value)
        assertEquals("only the first adoption said the account changed", 1, src.told.count { it == "account" })
        // Another account on the same course: emptied, and the planner's inputs are cleared too.
        val again = side.refresh("u1", Course.FRENCH)!!
        src.pending[1].gate.complete(loaded)
        again.join()
        assertNotNull(side.rehearsal.value)
        assertTrue(side.adopt("u2", Course.FRENCH))
        assertNull(side.rehearsal.value)
        assertTrue("account" in src.told)
    }

    @Test
    fun `a new instance for another account clears the planner before anything else, as the host creates one per account`() = runBlocking {
        val src = FakeSources()
        // Account A's instance told the planner about English rehearsals.
        val a = RehearsalSideState(src) { 1_000L }
        val read = a.refresh("u1", Course.ENGLISH)!!
        src.pending[0].gate.complete(loaded)
        read.join()
        assertTrue("loaded:en" in src.told)
        src.told.clear()
        // Account B signs in on the same course: the host keys the view-model by account, so it is a fresh instance.
        val b = RehearsalSideState(src) { 1_000L }
        assertTrue(b.adopt("u2", Course.ENGLISH))
        assertEquals("the planner is cleared first, then told the course", listOf("account", "course:en"), src.told)
    }

    @Test
    fun `a forced refresh is never throttled, a foreground one is`() = runBlocking {
        val src = FakeSources()
        var now = 1_000L
        val side = RehearsalSideState(src) { now }
        val first = side.refresh("u1", Course.ENGLISH)!!
        src.pending[0].gate.complete(loaded)
        first.join()
        now += 5_000
        // Inside the window: a foreground return and a plain resume skip the read.
        assertNull(side.refresh("u1", Course.ENGLISH, force = false))
        assertNull(side.onResume("u1", Course.ENGLISH))
        // A lesson's signal and a journey screen closing are forced: they always read, even a moment after the last read.
        val forced = side.refresh("u1", Course.ENGLISH, force = true)
        assertNotNull(forced)
        src.pending[1].gate.complete(loaded)
        forced!!.join()
        val journey = side.reloadJourney("u1", Course.ENGLISH)
        assertNotNull(journey)
        src.pending[2].gate.complete(loaded)
        journey!!.join()
        // A failed read earns its bounded retry on resume, even inside the window.
        src.retryOnResume = true
        assertNotNull(side.onResume("u1", Course.ENGLISH))
        // Outside the window a plain resume reads again.
        src.retryOnResume = false
        src.pending.last().gate.complete(loaded)
        now += 25_000
        assertNotNull(side.onResume("u1", Course.ENGLISH))
        src.pending.forEach { it.gate.complete(loaded) }
    }
}
