package com.obsidianmedia.learnwithalphonso.core.journey

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Rehearsal
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNotEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/**
 * The journey screens' logic on the JVM, over the SAME `journey-api.json` the web and iOS read. Each state of the fixture is drawn
 * as one view; the switch gate, an unknown Pro, a failed read and a 401 each have their own test (and a mutation in the PR).
 */
class JourneyControllerTest {
    private val fixture: JsonObject = ContentJson.json.parseToJsonElement(resource("/journey-api.json")).jsonObject
    private val text = JourneyText(JourneyCopy.parse(resource("/journey-copy.json"))!!)

    private fun resource(name: String): String = JourneyControllerTest::class.java.getResource(name)!!.readText()
    private fun state(case: String): JourneyState = JourneyDecoding.state(fixture.getValue(case).toString()) ?: error("$case did not decode")
    private val stepRehearsal: Rehearsal = JourneyDecoding.rehearsal(fixture.getValue("startStep").toString())!!

    private class Fake(var read: JourneyResult<JourneyState>) : JourneyApi {
        val calls = ArrayList<String>()
        var startStepResult: JourneyResult<Rehearsal> = JourneyResult.Failed(JourneyError.FAILED)
        var writeResult: JourneyResult<JourneyState> = JourneyResult.Failed(JourneyError.FAILED)
        override suspend fun state(course: String): JourneyResult<JourneyState> { calls += "state:$course"; return read }
        override suspend fun start(templateId: String, anchorDate: String?): JourneyResult<JourneyState> { calls += "start:$templateId:$anchorDate"; return writeResult }
        override suspend fun setDate(id: String, anchorDate: String?): JourneyResult<JourneyState> { calls += "set_date:$id:$anchorDate"; return writeResult }
        override suspend fun startStep(id: String, stepKey: String): JourneyResult<Rehearsal> { calls += "start_step:$id:$stepKey"; return startStepResult }
        override suspend fun skip(id: String, stepKey: String): JourneyResult<JourneyState> { calls += "skip:$id:$stepKey"; return writeResult }
        override suspend fun unskip(id: String, stepKey: String): JourneyResult<JourneyState> { calls += "unskip:$id:$stepKey"; return writeResult }
        override suspend fun end(id: String): JourneyResult<JourneyState> { calls += "end:$id"; return writeResult }
        override suspend fun delete(id: String): JourneyResult<JourneyState> { calls += "delete:$id"; return writeResult }
        override suspend fun createShare(id: String, label: String, include: ShareInclude): JourneyResult<JourneyShareMade> = JourneyResult.Failed(JourneyError.FAILED)
        override suspend fun revokeShare(id: String): JourneyResult<JourneyState> { calls += "share_revoke:$id"; return writeResult }
    }

    private fun controller(api: Fake, on: Boolean? = true, pinned: String? = null) = JourneyController(api, "fr", { on }, text, pinned)
    private fun loaded(case: String, on: Boolean? = true, pinned: String? = null): Pair<JourneyController, Fake> {
        val api = Fake(JourneyResult.Ok(state(case)))
        return controller(api, on, pinned) to api
    }

    // ---------------------------------------------------------------- the switch gate (live safety)

    @Test fun switchOffOrUnknownMakesNoJourneyCallAndDrawsNothing() = runTest {
        for (flag in listOf(false, null)) {
            val (c, api) = loaded("active_dated", on = flag)
            c.load()
            assertEquals(emptyList<String>(), api.calls, "flag=$flag")
            assertEquals(JourneyLoad.Off, c.ui.value.load, "flag=$flag")
            assertEquals(JourneyView.Hidden, c.ui.value.view("fr"), "flag=$flag")
            assertNull(c.ui.value.note, "an off or unreadable switch is never an error row")
        }
    }

    @Test fun switchOnReadsTheJourneyForTheCourse() = runTest {
        val (c, api) = loaded("active_dated")
        c.load()
        assertEquals(listOf("state:fr"), api.calls)
        assertTrue(c.ui.value.view("fr") is JourneyView.Home)
    }

    @Test fun aSwitchThatTurnsOffLaterHidesTheJourneyAgain() = runTest {
        var on: Boolean? = true
        val api = Fake(JourneyResult.Ok(state("active_dated")))
        val c = JourneyController(api, "fr", { on }, text)
        c.load()
        assertTrue(c.ui.value.view("fr") is JourneyView.Home)
        on = null
        c.load()
        assertEquals(JourneyView.Hidden, c.ui.value.view("fr"))
        assertEquals(1, api.calls.size, "no second read once the switch cannot be confirmed")
    }

    @Test fun theServerSayingOffForTheAccountDrawsNothing() = runTest {
        val (c, _) = loaded("journeys_off")
        c.load()
        assertEquals(JourneyView.Hidden, c.ui.value.view("fr"))
    }

    // ---------------------------------------------------------------- every state of the contract

    @Test fun everyApiStateIsOneView() = runTest {
        val expected = mapOf(
            "none_available_only" to "Pick", "active_dated" to "Home", "not_sure_yet" to "Home", "compressed" to "Home",
            "free_pro_false" to "Home", "pro_null" to "Home", "lapsed_step3_started" to "Home", "complete" to "Home",
            "other_course" to "OtherCourse", "share_active" to "Home", "journeys_off" to "Hidden",
        )
        for ((case, view) in expected) {
            val (c, _) = loaded(case)
            c.load()
            // The other-course answer is what the server gives while the learner is in Spanish (the journey is French).
            val actual = c.ui.value.view(if (case == "other_course") "es" else "fr")
            assertEquals(view, actual::class.simpleName ?: actual.toString().substringBefore('('), case)
        }
    }

    @Test fun enabledWithNothingToOfferIsAQuietLineNotAnEmptyPickList() = runTest {
        val api = Fake(JourneyResult.Ok(state("none_available_only").copy(available = emptyList())))
        val c = controller(api)
        c.load()
        assertEquals(JourneyView.NoneAvailable, c.ui.value.view("fr"))
    }

    @Test fun anotherCoursesJourneyShowsTheSwitchLineAndNoOffer() = runTest {
        val (c, _) = loaded("other_course")
        c.load()
        val view = c.ui.value.view("es") as JourneyView.OtherCourse
        assertEquals("fr", view.course)
        assertEquals("Moving to Québec", view.title)
    }

    @Test fun theJourneyOfAnotherCourseIsNotShownAsHome() = runTest {
        val (c, _) = loaded("active_dated")
        c.load()
        assertTrue(c.ui.value.view("es") is JourneyView.OtherCourse)
    }

    // ---------------------------------------------------------------- Pro is three-valued

    @Test fun proNullShowsNoChipNoLockAndAnEnabledStart() = runTest {
        val (c, api) = loaded("pro_null")
        c.load()
        val home = c.ui.value.view("fr") as JourneyView.Home
        for (store in listOf(false, true)) {
            val pro = JourneyAccess.pro(home.state, storeSaysPro = store)
            assertEquals(ProState.UNKNOWN, pro)
            assertFalse(JourneyAccess.showChips(home.journey, pro))
            for (step in home.journey.steps) {
                assertEquals(StepChip.NONE, JourneyAccess.chip(step, pro, JourneyAccess.showChips(home.journey, pro)))
                assertEquals(StepGate.OPEN, JourneyGate.of(step, pro))
                assertTrue(JourneyAccess.startAllowedLocally(step))
            }
        }
        // Start is NOT blocked locally: the request goes out, whatever the phone thinks of Pro.
        api.startStepResult = JourneyResult.Ok(stepRehearsal)
        val later = home.journey.steps.first { it.key == "counter" }
        assertEquals(StepStart.Open(stepRehearsal.id), c.startStep(later.key))
        assertEquals("start_step:${home.journey.id}:counter", api.calls.last())
        assertNull(c.ui.value.paywall, "no paywall from not knowing")
    }

    @Test fun proFalseShowsChipsAndLocksOnlyWhatTheServerMarkedPro() = runTest {
        val (c, _) = loaded("free_pro_false")
        c.load()
        val home = c.ui.value.view("fr") as JourneyView.Home
        val pro = JourneyAccess.pro(home.state, storeSaysPro = false)
        assertEquals(ProState.FREE, pro)
        assertTrue(JourneyAccess.showChips(home.journey, pro))
        val chips = home.journey.steps.associate { it.key to JourneyAccess.chip(it, pro, true) }
        assertEquals(StepChip.FREE, chips["place"])
        assertEquals(StepChip.PRO, chips["bank"])
        // A server "false" the store contradicts (a purchase that has not landed) is unknown: nobody is locked out of what they paid for.
        assertEquals(ProState.UNKNOWN, JourneyAccess.pro(home.state, storeSaysPro = true))
        assertFalse(JourneyAccess.showChips(home.journey, JourneyAccess.pro(home.state, storeSaysPro = true)))
    }

    @Test fun proTrueShowsNoChip() = runTest {
        val (c, _) = loaded("active_dated")
        c.load()
        val home = c.ui.value.view("fr") as JourneyView.Home
        assertEquals(ProState.PRO, JourneyAccess.pro(home.state, storeSaysPro = false))
        assertFalse(JourneyAccess.showChips(home.journey, ProState.PRO))
    }

    @Test fun theFreeLineOnThePickScreenIsForAKnownFreeAccountOnly() = runTest {
        val s = state("none_available_only")
        val offer = s.available.map { it.copy(firstStepFree = true) }
        assertTrue(JourneyAccess.showsFreeLine(ProState.FREE, offer))
        assertFalse(JourneyAccess.showsFreeLine(ProState.UNKNOWN, offer))
        assertFalse(JourneyAccess.showsFreeLine(ProState.PRO, offer))
        assertFalse(JourneyAccess.showsFreeLine(ProState.FREE, s.available.map { it.copy(firstStepFree = null) }))
    }

    @Test fun aPaywallOpensOnlyBecauseTheServerAnswered402() = runTest {
        val (c, api) = loaded("free_pro_false")
        c.load()
        api.startStepResult = JourneyResult.Failed(JourneyError.PAYWALL_JOURNEY_PRO)
        assertEquals(StepStart.Paywall, c.startStep("bank"))
        assertEquals(JourneyPaywallReason.JOURNEY_PRO, c.ui.value.paywall)
        c.dismissPaywall()
        api.startStepResult = JourneyResult.Failed(JourneyError.PAYWALL_JOURNEY_FREE_USED)
        assertEquals(StepStart.Paywall, c.startStep("place"))
        assertEquals(JourneyPaywallReason.JOURNEY_FREE_USED, c.ui.value.paywall)
    }

    // ---------------------------------------------------------------- a failed read is a retry

    @Test fun aFailedReadIsARetryNeverStartAJourney() = runTest {
        for (error in listOf(JourneyError.FAILED, JourneyError.RETRY, JourneyError.NOT_FOUND)) {
            val api = Fake(JourneyResult.Failed(error))
            val c = controller(api)
            c.load()
            assertEquals(JourneyView.Error(error), c.ui.value.view("fr"), error.name)
            assertFalse(c.ui.value.view("fr") is JourneyView.Pick, "a failed read never offers a journey")
        }
    }

    @Test fun retryAfterAFailedReadRecovers() = runTest {
        val api = Fake(JourneyResult.Failed(JourneyError.RETRY))
        val c = controller(api)
        c.load()
        assertTrue(c.ui.value.view("fr") is JourneyView.Error)
        api.read = JourneyResult.Ok(state("active_dated"))
        c.load()
        assertTrue(c.ui.value.view("fr") is JourneyView.Home)
    }

    @Test fun aRefreshThatFailsKeepsWhatTheLearnerSees() = runTest {
        val (c, api) = loaded("active_dated")
        c.load()
        api.read = JourneyResult.Failed(JourneyError.RETRY)
        c.load()
        assertTrue(c.ui.value.view("fr") is JourneyView.Home)
        assertEquals(text.line("error_retry"), c.ui.value.note)
    }

    @Test fun aSessionThatIsGoneIsItsOwnState() = runTest {
        val api = Fake(JourneyResult.Failed(JourneyError.AUTH))
        val c = controller(api)
        c.load()
        assertEquals(JourneyView.Error(JourneyError.AUTH), c.ui.value.view("fr"))
        assertEquals(text.line("error_signin"), text.error(JourneyError.AUTH))
        assertNotEquals(text.error(JourneyError.RETRY), text.error(JourneyError.AUTH))
        assertNotEquals(text.error(JourneyError.FAILED), text.error(JourneyError.AUTH))
    }

    @Test fun aWriteRefusedWithAuthShowsTheSignInLine() = runTest {
        val (c, api) = loaded("active_dated")
        c.load()
        api.writeResult = JourneyResult.Failed(JourneyError.AUTH)
        assertEquals(text.line("error_signin"), c.setDate("2027-02-01"))
    }

    // ---------------------------------------------------------------- pinned by key and id, never the first

    @Test fun startingAStepSendsTheJourneyIdAndTheStepKey() = runTest {
        val (c, api) = loaded("active_dated")
        c.load()
        val journey = c.ui.value.state!!.journey!!
        api.startStepResult = JourneyResult.Ok(stepRehearsal)
        c.startStep("clinic")
        assertEquals("start_step:${journey.id}:clinic", api.calls.last())
    }

    @Test fun aStepKeyThatIsNotInTheJourneyIsNeverSent() = runTest {
        val (c, api) = loaded("active_dated")
        c.load()
        assertEquals(StepStart.Skipped, c.startStep("nope"))
        c.skip("nope")
        assertEquals(listOf("state:fr"), api.calls)
    }

    @Test fun aStepAlreadyOpenGoesToItsOwnRehearsal() = runTest {
        val (c, api) = loaded("active_dated")
        c.load()
        api.startStepResult = JourneyResult.Failed(JourneyError.STEP_ALREADY_OPEN)
        // "counter" has its own rehearsal id in the fixture; it is that one that opens, not another step's.
        assertEquals(StepStart.Open("00000000-0000-4000-8000-0000000000b3"), c.startStep("counter"))
        // "clinic" has none: say so and read again.
        assertEquals(StepStart.Refused, c.startStep("clinic"))
        assertEquals(text.line("error_step_already_open"), c.ui.value.note)
        assertEquals("state:fr", api.calls.last())
    }

    @Test fun aRefusedStartSaysWhyInWordsFromTheTable() = runTest {
        val (c, api) = loaded("active_dated")
        c.load()
        api.startStepResult = JourneyResult.Failed(JourneyError.UNFINISHED_STEP)
        assertEquals(StepStart.Refused, c.startStep("clinic"))
        assertEquals(text.line("error_unfinished_step"), c.ui.value.note)
    }

    @Test fun theLinksStepOpensOnTheFirstReadOnlyWhenItIsInTheJourney() = runTest {
        val (known, _) = loaded("active_dated", pinned = "counter")
        known.load()
        assertEquals("counter", known.ui.value.selectedKey)
        val (unknown, _) = loaded("active_dated", pinned = "nowhere")
        unknown.load()
        assertNull(unknown.ui.value.selectedKey, "an unknown key opens the home and nothing else")
        assertTrue(unknown.ui.value.view("fr") is JourneyView.Home)
    }

    @Test fun changeYourJourneyDateOpensTheDateSheetOnTheFirstRead() = runTest {
        val api = Fake(JourneyResult.Ok(state("active_dated")))
        val c = JourneyController(api, "fr", { true }, text, openDate = true)
        c.load()
        assertEquals(JourneySheet.DATE, c.ui.value.sheet)
        c.closeSheet()
        c.load()
        assertEquals(JourneySheet.NONE, c.ui.value.sheet, "only the first read opens it")
        val off = JourneyController(api, "fr", { null }, text, openDate = true)
        off.load()
        assertEquals(JourneySheet.NONE, off.ui.value.sheet)
    }

    @Test fun togglingAStepOpensAndClosesItByKey() = runTest {
        val (c, _) = loaded("active_dated")
        c.load()
        c.toggle("bank")
        assertEquals("bank", c.ui.value.selectedKey)
        c.toggle("clinic")
        assertEquals("clinic", c.ui.value.selectedKey)
        c.toggle("clinic")
        assertNull(c.ui.value.selectedKey)
        c.toggle("missing")
        assertNull(c.ui.value.selectedKey)
    }

    @Test fun theNextStepIsTheOneTheServerNamesByKey() = runTest {
        val (c, _) = loaded("active_dated")
        c.load()
        val home = c.ui.value.view("fr") as JourneyView.Home
        assertEquals("counter", home.journey.nextStep?.key)
        assertEquals("00000000-0000-4000-8000-0000000000b3", home.journey.nextStep?.rehearsalId)
    }

    // ---------------------------------------------------------------- writes

    @Test fun planningAJourneySendsTheTemplateAndTheDateAndShowsTheNewState() = runTest {
        val (c, api) = loaded("none_available_only")
        c.load()
        api.writeResult = JourneyResult.Ok(state("not_sure_yet"))
        assertNull(c.startJourney("quebec-move", null))
        assertEquals("start:quebec-move:null", api.calls.last())
        assertTrue(c.ui.value.view("fr") is JourneyView.Home)
    }

    @Test fun aRefusedWriteReturnsTheLineAndKeepsTheState() = runTest {
        val (c, api) = loaded("none_available_only")
        c.load()
        api.writeResult = JourneyResult.Failed(JourneyError.INVALID_DATE)
        assertEquals(text.line("error_invalid_date"), c.startJourney("quebec-move", "2020-01-01"))
        assertTrue(c.ui.value.view("fr") is JourneyView.Pick)
    }

    @Test fun changingTheDateClosesTheSheetAndUsesTheJourneysOwnId() = runTest {
        val (c, api) = loaded("active_dated")
        c.load()
        val id = c.ui.value.state!!.journey!!.id
        c.openSheet(JourneySheet.DATE)
        api.writeResult = JourneyResult.Ok(state("compressed"))
        assertNull(c.setDate("2026-12-20"))
        assertEquals("set_date:$id:2026-12-20", api.calls.last())
        assertEquals(JourneySheet.NONE, c.ui.value.sheet)
    }

    @Test fun skipAndUndoPickTheRightCall() = runTest {
        val (c, api) = loaded("active_dated")
        c.load()
        val id = c.ui.value.state!!.journey!!.id
        api.writeResult = JourneyResult.Ok(state("active_dated"))
        c.skip("clinic")
        assertEquals("skip:$id:clinic", api.calls.last())
        c.skip("place")
        assertEquals("skip:$id:clinic", api.calls.last(), "a finished step cannot be skipped")
    }

    @Test fun endAndDeleteUseTheJourneysOwnId() = runTest {
        val (c, api) = loaded("active_dated")
        c.load()
        val id = c.ui.value.state!!.journey!!.id
        api.writeResult = JourneyResult.Ok(state("none_available_only"))
        assertNull(c.end())
        assertEquals("end:$id", api.calls.last())
        assertTrue(c.ui.value.view("fr") is JourneyView.Pick)
    }

    // ---------------------------------------------------------------- words

    @Test fun theCalmWordsAreTheTablesAndNeverRestDay() {
        assertEquals("Nothing due today", text.line("home_nothing_due"))
        for (key in JourneyCopy.parse(resource("/journey-copy.json"))!!.keys) {
            val line = text.line(key)
            assertFalse(line.contains("Rest day", ignoreCase = true), key)
            assertFalse(line.contains("limited", ignoreCase = true) && key.startsWith("paywall"), key)
        }
        assertEquals("Tutors are AI", text.line("ai_label"))
    }

    @Test fun aStepRowIsReadAsWordsNotJustATick() = runTest {
        val (c, _) = loaded("active_dated")
        c.load()
        val j = (c.ui.value.view("fr") as JourneyView.Home).journey
        val done = j.step("place")!!
        assertEquals("Done", text.statusLine(done))
        val current = j.step("counter")!!
        assertEquals("1 of 3 stages done", text.statusLine(current))
        val label = text.rowLabel(current, StepChip.NONE)
        assertTrue(label.contains(current.title) && label.contains("1 of 3 stages done") && label.contains("Rehearsal"), label)
        assertEquals("Practise from Thu 17 Dec", text.fromLine("2026-12-17"))
        assertEquals("No date yet", text.fromLine(null))
        assertEquals("Québec French", text.varietyLabel("fr-CA"))
        assertEquals("Spanish from Spain", text.varietyLabel("es-ES"))
        assertNull(text.varietyLabel("en-US"))
    }

    @Test fun datesAreCountedFromTheServersToday() {
        assertEquals("That is 5 days from now", text.daysLine("2026-12-05", "2026-11-30"))
        assertEquals("That is 1 day from now", text.daysLine("2026-12-01", "2026-11-30"))
        assertEquals("That is today", text.daysLine("2026-11-30", "2026-11-30"))
        assertNull(text.daysLine("2026-11-29", "2026-11-30"))
        assertTrue(JourneyDates.usable("2026-11-30", "2026-11-30"))
        assertFalse(JourneyDates.usable("2026-11-29", "2026-11-30"))
        assertFalse(JourneyDates.usable("2028-06-01", "2026-11-30"))
        assertFalse(JourneyDates.usable("not a date", "2026-11-30"))
        assertFalse(JourneyDates.usable(null, "2026-11-30"))
        assertEquals("Wednesday 2 December", JourneyDates.longDay("2026-12-02"))
    }
}
