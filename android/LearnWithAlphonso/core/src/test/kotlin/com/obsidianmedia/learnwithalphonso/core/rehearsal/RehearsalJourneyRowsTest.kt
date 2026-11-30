package com.obsidianmedia.learnwithalphonso.core.rehearsal

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import com.obsidianmedia.learnwithalphonso.core.journey.JourneyListSection
import com.obsidianmedia.learnwithalphonso.core.journey.RehearsalJourney
import com.obsidianmedia.learnwithalphonso.core.net.ApiHttp
import com.obsidianmedia.learnwithalphonso.core.net.RehearsalClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.jsonObject
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/**
 * A journey step is an ordinary rehearsal on the server with a label. The Rehearse list, the cap counter and "the nearest" must
 * never see one as a plain rehearsal or pick it as the first active; the screens that belong to a journey open one by its own id.
 */
class RehearsalJourneyRowsTest {
    private val fixture = ContentJson.json.parseToJsonElement(javaClass.getResource("/rehearsal-api.json")!!.readText()).jsonObject
    private val ordinary = RehearsalDecoding.state(fixture.getValue("state").toString())!!
    private val own = ordinary.actives

    private fun journeyRow(id: String, position: Int, date: String?) = ActiveRehearsal(
        own.first().rehearsal.copy(id = id, eventDate = date, journey = RehearsalJourney("jid", "step$position", position, 6, "Moving to Québec")),
        progress = mapOf("warmup" to "todo", "conversation" to "todo", "hard_moments" to "todo"), nextStage = "warmup",
    )

    // A journey row dated BEFORE the learner's own rehearsals, so the server's date order puts it first.
    private val jr1 = journeyRow("j-1", 2, "2026-11-20")
    private val jr2 = journeyRow("j-2", 3, "2026-12-30")
    private val mixed = ordinary.copy(actives = listOf(jr1) + own + listOf(jr2), active = jr1.rehearsal, progress = jr1.progress, nextStage = "warmup")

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

    // ---------------------------------------------------------------- ?v=4 only when the switch is confirmed on

    @Test fun theJourneyVersionIsAskedOnlyWhenTheSwitchIsOn() = runTest {
        for ((flag, expected) in listOf(false to "state", null to "state", true to "stateWithJourneys")) {
            val api = Fake(mixed)
            RehearsalController(api, "fr", { flag }).load()
            assertEquals(listOf(expected), api.calls, "flag=$flag")
        }
        // The default controller (every ordinary caller) never asks for journey rows.
        val plain = Fake(ordinary)
        RehearsalController(plain, "fr").load()
        assertEquals(listOf("state"), plain.calls)
    }

    @Test fun onlyTheJourneyCallAddsVersion4ToTheRequest() = runTest {
        val seen = ArrayList<String>()
        val engine = MockEngine { request -> seen += request.url.toString(); respond(fixture.getValue("state").toString(), HttpStatusCode.OK) }
        val client = RehearsalClient(ApiHttp("https://learn.example", { "tok" }, engine))
        client.state("fr")
        client.stateWithJourneys("fr")
        assertTrue(seen[0].contains("course=fr") && !seen[0].contains("v="), seen[0])
        assertTrue(seen[1].contains("course=fr") && seen[1].contains("v=4"), seen[1])
    }

    // ---------------------------------------------------------------- the list never sees a journey row

    @Test fun theLearnersListNeverHoldsAJourneyRow() = runTest {
        val api = Fake(mixed)
        val c = RehearsalController(api, "fr", { true })
        c.load()
        val state = c.ui.value.state!!
        assertEquals(own.map { it.rehearsal.id }, state.actives.map { it.rehearsal.id })
        assertTrue(state.actives.none { it.rehearsal.journey != null })
        // Not "the first active" either: the legacy single-active fields are the learner's own nearest.
        assertEquals(own.first().rehearsal.id, state.active?.id)
        assertEquals(own.first().progress, state.progress)
        assertEquals(own.map { it.rehearsal.id }.size, state.actives.size, "the Pro counter counts ordinary rows only")
        assertEquals(own.first().rehearsal.id, RehearsalSelection.resolve(state, null), "nothing requested is the learner's own nearest")
    }

    @Test fun theCapAndTheAddRowIgnoreJourneyRows() = runTest {
        val api = Fake(mixed.copy(maxActivePro = own.size + 1))
        val c = RehearsalController(api, "fr", { true })
        c.load()
        // Own rehearsals are below the cap even though own + journey rows would reach it.
        assertEquals(AddGate.ALLOWED, AddGate.decide(c.ui.value.state!!, ProState.PRO))
        assertEquals(own.size + 2, mixed.actives.size)
    }

    @Test fun aSwitchThatIsOffNeverShowsAJourneyRowEvenIfOneArrives() = runTest {
        val api = Fake(mixed)
        val c = RehearsalController(api, "fr", { null })
        c.load()
        assertTrue(c.ui.value.state!!.actives.none { it.rehearsal.journey != null })
        assertNull(c.ui.value.full)
        assertTrue(c.ui.value.journeyRows.isEmpty())
        assertNull(c.ui.value.stateFor("j-1")?.active, "an id the switch hid focuses nothing")
    }

    @Test fun anOrdinaryStateIsReturnedUntouched() {
        assertTrue(ordinary.withoutJourney() === ordinary)
    }

    // ---------------------------------------------------------------- a journey step opens by its own id

    @Test fun aJourneyStepOpensByItsOwnIdNeverAnotherRow() = runTest {
        val api = Fake(mixed)
        val c = RehearsalController(api, "fr", { true })
        c.load()
        val ui = c.ui.value
        assertEquals(listOf("j-1", "j-2"), ui.journeyRows.map { it.rehearsal.id })
        val focused = ui.stateFor("j-2")!!
        assertEquals("j-2", focused.active?.id)
        assertEquals("step3", focused.active?.journey?.stepKey)
        assertEquals(listOf("j-2"), focused.actives.map { it.rehearsal.id })
        // The learner's own rehearsal still opens as itself, and an id nobody holds opens nothing (never another rehearsal).
        assertEquals(own.last().rehearsal.id, ui.stateFor(own.last().rehearsal.id)!!.active?.id)
        assertNull(ui.stateFor("gone")!!.active)
        assertEquals("j-2", RehearsalSelection.resolve(ui.state, "j-2", ui.journeyRows))
        assertNull(RehearsalSelection.resolve(ui.state, "j-2"), "without the journey rows a journey id is not the list's")
        assertNull(RehearsalSelection.resolve(ui.state, "gone", ui.journeyRows))
    }

    @Test fun theJourneySectionShowsAtMostTwoInStepOrderNotDateOrder() {
        val third = journeyRow("j-3", 5, null)
        val shown = JourneyListSection.rows(listOf(third, jr2, jr1))
        assertEquals(listOf("j-1", "j-2"), shown.map { it.rehearsal.id })
        assertTrue(JourneyListSection.rows(own).isEmpty(), "an ordinary row is never a journey row")
        assertNotNull(shown.first().rehearsal.journey)
    }
}
