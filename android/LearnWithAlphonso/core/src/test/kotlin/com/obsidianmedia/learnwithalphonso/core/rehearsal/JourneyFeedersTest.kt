package com.obsidianmedia.learnwithalphonso.core.rehearsal

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import com.obsidianmedia.learnwithalphonso.core.journey.RehearsalJourney
import com.obsidianmedia.learnwithalphonso.core.net.RehearsalsFlag
import com.obsidianmedia.learnwithalphonso.core.net.SharedAppConfigBody
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.jsonObject
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/**
 * Two screens hand the reminder planner a rehearsal state: the Rehearse screen (its controller) and Learn (the entry loader). They must
 * hand it the SAME set, with the journeys switch on or off, or journey-step reminders are cancelled by every other screen's load.
 */
class JourneyFeedersTest {
    private val fixture = ContentJson.json.parseToJsonElement(javaClass.getResource("/rehearsal-api.json")!!.readText()).jsonObject
    private val ordinary = RehearsalDecoding.state(fixture.getValue("state").toString())!!
    private val own = ordinary.actives

    private val journeyRun = RunMemory(stage = "warmup", finishedAt = "2026-11-20T10:00:00Z")
    private val jr = ActiveRehearsal(
        own.first().rehearsal.copy(id = "j-1", eventDate = "2026-11-20", journey = RehearsalJourney("jid", "bank", 2, 6, "Moving to Québec")),
        progress = mapOf("warmup" to "done", "conversation" to "todo", "hard_moments" to "todo"), nextStage = "conversation", runs = listOf(journeyRun),
    )
    private val mixed = ordinary.copy(actives = listOf(jr) + own, active = jr.rehearsal, progress = jr.progress, nextStage = jr.nextStage)

    private class Fake(val state: RehearsalState) : RehearsalApi {
        val calls = ArrayList<String>()
        override suspend fun state(course: String): RehearsalResult<RehearsalState> { calls += "state"; return RehearsalResult.Ok(state) }
        override suspend fun stateWithJourneys(course: String): RehearsalResult<RehearsalState> { calls += "stateWithJourneys"; return RehearsalResult.Ok(state) }
        override suspend fun create(intake: RehearsalIntake): RehearsalResult<Rehearsal> = error("no")
        override suspend fun createFromPreset(course: String, presetId: String, eventDate: String?): RehearsalResult<Rehearsal> = error("no")
        override suspend fun presets(course: String): RehearsalResult<List<RehearsalPreset>> = error("no")
        override suspend fun setDate(id: String, eventDate: String?): RehearsalResult<Rehearsal> = error("no")
        override suspend fun adjust(id: String, intake: RehearsalIntake): RehearsalResult<Rehearsal> = error("no")
        override suspend fun cancel(id: String): RehearsalResult<Rehearsal> = error("no")
        override suspend fun outcome(id: String, choice: OutcomeChoice, newDate: String?): RehearsalResult<Rehearsal> = error("no")
        override suspend fun delete(id: String): RehearsalResult<Unit> = error("no")
    }

    @Test fun bothFeedersHandThePlannerTheSameSetWithTheSwitchOnOffOrUnknown() = runTest {
        for (flag in listOf(true, false, null)) {
            val controller = RehearsalController(Fake(mixed), "fr", { flag })
            controller.load()
            val loader = RehearsalEntryLoader({ true }, Fake(mixed), journeysOn = { flag })
            val loaded = loader.load("fr") as EntryLoad.Loaded
            val fromRehearse = controller.ui.value.forReminders!!.actives.map { it.rehearsal.id }
            val fromLearn = loaded.forReminders.actives.map { it.rehearsal.id }
            assertEquals(fromRehearse, fromLearn, "flag=$flag")
            // On: the journey step is in the set. Off or unknown: exactly the learner's own, as before journeys existed.
            if (flag == true) assertTrue("j-1" in fromLearn) else assertTrue("j-1" !in fromLearn, "flag=$flag")
            // Learn's own view never holds a journey row either way.
            assertTrue(loaded.state.actives.none { it.rehearsal.journey != null }, "flag=$flag")
        }
    }

    @Test fun learnAsksForVersion4OnlyWhenTheSwitchIsOn() = runTest {
        for ((flag, call) in listOf(true to "stateWithJourneys", false to "state", null to "state")) {
            val api = Fake(mixed)
            RehearsalEntryLoader({ true }, api, journeysOn = { flag }).load("fr")
            assertEquals(listOf(call), api.calls, "flag=$flag")
        }
        val plain = Fake(ordinary)
        RehearsalEntryLoader({ true }, plain).load("fr")
        assertEquals(listOf("state"), plain.calls)
    }

    @Test fun aJourneyStepsDebriefCountsItsOwnRunsNotAnotherRowsOrNone() = runTest {
        val c = RehearsalController(Fake(mixed), "fr", { true })
        c.load()
        // The step already has one finished warm-up: the baseline is 1, so a new run is the one after it.
        assertEquals(1, c.runsBefore("call-1", Stage.WARMUP, "j-1"))
        // An id nobody holds counts nothing (never another row's runs).
        assertEquals(0, c.runsBefore("call-2", Stage.WARMUP, "gone"))
    }

    // ---------------------------------------------------------------- one config read, no re-asking while unknown

    @Test fun twoSwitchesReadingWithinTheWindowShareOneRequest() = runTest {
        var reads = 0
        var clock = 0L
        val shared = SharedAppConfigBody({ reads++; """{"features":{"rehearsals":true,"journeys":true}}""" }, { clock })
        assertTrue(shared.body()!!.contains("journeys"))
        assertTrue(shared.body()!!.contains("rehearsals"))
        assertEquals(1, reads)
        clock = 20_000
        shared.body()
        assertEquals(2, reads)
    }

    @Test fun anUnreadableAnswerIsNotKept() = runTest {
        var answer: String? = null
        var reads = 0
        val shared = SharedAppConfigBody({ reads++; answer }, { 0L })
        assertNull(shared.body())
        answer = "{}"
        assertEquals("{}", shared.body())
        assertEquals(2, reads)
    }

    @Test fun anUnknownJourneysSwitchIsNotReAskedEveryLoad() = runTest {
        var reads = 0
        var clock = 0L
        val flag = RehearsalsFlag({ reads++; null }, { clock }, unknownBackoffMs = 60_000L)
        repeat(5) { assertNull(flag.enabledOrNull()) }
        assertEquals(1, reads, "inside the backoff it answers unknown without asking")
        clock = 61_000
        assertNull(flag.enabledOrNull())
        assertEquals(2, reads)
        // The rehearsals switch keeps asking every time (no backoff), as today.
        var rReads = 0
        val rehearsals = RehearsalsFlag({ rReads++; null }, { 0L })
        repeat(3) { rehearsals.enabledOrNull() }
        assertEquals(3, rReads)
    }
}
