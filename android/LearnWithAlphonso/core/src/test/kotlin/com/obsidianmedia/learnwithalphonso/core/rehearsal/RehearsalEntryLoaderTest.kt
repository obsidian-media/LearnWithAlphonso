package com.obsidianmedia.learnwithalphonso.core.rehearsal

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.jsonObject
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/**
 * Learn's Rehearse card must not stay hidden until a relaunch because ONE read failed (testers could not find it). The loader
 * lets the screen ask again on a resume, a bounded number of times, and never retries the server's own "off".
 */
class RehearsalEntryLoaderTest {
    private val fixture = ContentJson.json.parseToJsonElement(javaClass.getResource("/rehearsal-api.json")!!.readText()).jsonObject
    private val state = RehearsalDecoding.state(fixture.getValue("state").toString())!!

    private class Api(var answer: RehearsalResult<RehearsalState>) : RehearsalApi {
        var reads = 0
        override suspend fun state(course: String): RehearsalResult<RehearsalState> { reads++; return answer }
        override suspend fun create(intake: RehearsalIntake): RehearsalResult<Rehearsal> = error("unused")
        override suspend fun createFromPreset(course: String, presetId: String, eventDate: String?): RehearsalResult<Rehearsal> = error("unused")
        override suspend fun presets(course: String): RehearsalResult<List<RehearsalPreset>> = error("unused")
        override suspend fun setDate(id: String, eventDate: String?): RehearsalResult<Rehearsal> = error("unused")
        override suspend fun adjust(id: String, intake: RehearsalIntake): RehearsalResult<Rehearsal> = error("unused")
        override suspend fun cancel(id: String): RehearsalResult<Rehearsal> = error("unused")
        override suspend fun outcome(id: String, choice: OutcomeChoice, newDate: String?): RehearsalResult<Rehearsal> = error("unused")
        override suspend fun delete(id: String): RehearsalResult<Unit> = error("unused")
    }

    @Test fun `a failed switch read hides the card now and is retried on the next resume, then shows it`() = runTest {
        var switch: Boolean? = null
        val api = Api(RehearsalResult.Ok(state))
        val loader = RehearsalEntryLoader({ switch }, api)
        assertEquals(EntryLoad.Failed, loader.load("en"))
        assertTrue(loader.needsRetry)
        assertEquals(0, api.reads)
        // The learner comes back to the app: one more read, and this time it works.
        assertTrue(loader.shouldRetryOnResume())
        switch = true
        assertEquals(EntryLoad.Loaded(state), loader.load("en"))
        assertFalse(loader.needsRetry)
        assertFalse(loader.shouldRetryOnResume())
    }

    @Test fun `a failed state read is retried the same way`() = runTest {
        val api = Api(RehearsalResult.Failed(RehearsalError.FAILED))
        val loader = RehearsalEntryLoader({ true }, api)
        assertEquals(EntryLoad.Failed, loader.load("en"))
        assertTrue(loader.shouldRetryOnResume())
        api.answer = RehearsalResult.Ok(state)
        assertTrue(loader.load("en") is EntryLoad.Loaded)
        assertEquals(2, api.reads)
    }

    @Test fun `the server's own off is never retried`() = runTest {
        val api = Api(RehearsalResult.Ok(state))
        val loader = RehearsalEntryLoader({ false }, api)
        assertEquals(EntryLoad.Off, loader.load("en"))
        assertFalse(loader.needsRetry)
        assertFalse(loader.shouldRetryOnResume())
        assertEquals(0, api.reads)
    }

    @Test fun `retries are bounded, and a new course starts again`() = runTest {
        val api = Api(RehearsalResult.Failed(RehearsalError.RETRY))
        val loader = RehearsalEntryLoader({ true }, api, maxRetries = 2)
        loader.load("en")
        var granted = 0
        repeat(6) { if (loader.shouldRetryOnResume()) { granted++; loader.load("en") } }
        assertEquals(2, granted)
        assertFalse(loader.shouldRetryOnResume())
        // Another course is a fresh start.
        assertEquals(EntryLoad.Failed, loader.load("fr"))
        assertTrue(loader.shouldRetryOnResume())
    }

    @Test fun `a resume with nothing wrong reads nothing`() = runTest {
        val api = Api(RehearsalResult.Ok(state))
        val loader = RehearsalEntryLoader({ true }, api)
        assertTrue(loader.load("en") is EntryLoad.Loaded)
        repeat(3) { assertFalse(loader.shouldRetryOnResume()) }
        assertEquals(1, api.reads)
    }
}
