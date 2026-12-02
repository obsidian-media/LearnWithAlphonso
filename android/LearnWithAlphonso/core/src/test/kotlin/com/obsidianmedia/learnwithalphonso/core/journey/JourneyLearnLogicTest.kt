package com.obsidianmedia.learnwithalphonso.core.journey

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import com.obsidianmedia.learnwithalphonso.core.net.ApiHttp
import com.obsidianmedia.learnwithalphonso.core.net.JourneysFlag
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Rehearsal
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.io.IOException

/**
 * Learn's journey card, "My situations" strip and "Helps with" chip: the Android twin of the web's JourneyCard, SituationsStrip,
 * HelpsWithChip, journey-offer-dismissal and use-journeys-flag tests, over the same shared fixtures (journey-api.json,
 * journey-copy.json). The rules pinned here: nothing is asked or shown unless the learner's own switch is KNOWN on; a failed read
 * is a retry and never the offer; "Not now" is per account and course (14 days, twice); "Helps with" links by step key.
 */
class JourneyLearnLogicTest {
    private val fixture: JsonObject = ContentJson.json.parseToJsonElement(resource("/journey-api.json")).jsonObject
    private val copy: JourneyCopy = JourneyCopy.bundled!!

    private fun resource(name: String): String = JourneyLearnLogicTest::class.java.getResource(name)!!.readText()
    private fun state(case: String): JourneyState = JourneyDecoding.state(fixture.getValue(case).jsonObject.toString()) ?: error("$case did not decode")
    private fun ready(case: String) = JourneyLearnLoad.Ready(state(case))

    /** A journey API that counts its calls and answers [answer]. */
    private class FakeApi(private val answer: () -> JourneyResult<JourneyState>) : JourneyApi {
        var stateCalls = 0
        val courses = mutableListOf<String>()
        override suspend fun state(course: String): JourneyResult<JourneyState> { stateCalls++; courses += course; return answer() }
        override suspend fun start(templateId: String, anchorDate: String?) = error("not used")
        override suspend fun setDate(id: String, anchorDate: String?) = error("not used")
        override suspend fun startStep(id: String, stepKey: String): JourneyResult<Rehearsal> = error("not used")
        override suspend fun skip(id: String, stepKey: String) = error("not used")
        override suspend fun unskip(id: String, stepKey: String) = error("not used")
        override suspend fun end(id: String) = error("not used")
        override suspend fun delete(id: String) = error("not used")
        override suspend fun createShare(id: String, label: String, include: ShareInclude): JourneyResult<JourneyShareMade> = error("not used")
        override suspend fun revokeShare(id: String) = error("not used")
    }

    // ---------------------------------------------------------------- the switch gates everything

    @Test fun flagOffMakesNoJourneyRequestAndShowsNothing() = runTest {
        val api = FakeApi { JourneyResult.Ok(state("active_dated")) }
        val loader = JourneyLearnLoader({ false }, api)
        assertEquals(JourneyLearnLoad.Off, loader.load("fr"))
        assertEquals(0, api.stateCalls)
        assertFalse(loader.shouldReloadOnResume())
    }

    @Test fun flagUnknownMakesNoJourneyRequestAndShowsNothing() = runTest {
        val api = FakeApi { JourneyResult.Ok(state("active_dated")) }
        val loader = JourneyLearnLoader({ null }, api)
        assertEquals(JourneyLearnLoad.Off, loader.load("fr"))
        assertEquals(0, api.stateCalls)
        // Off and unknown look the same to the screen: no card, no strip, no chip, no error row.
        val off = JourneyLearnLoad.Off
        assertNull(JourneyLearn.card(off, "fr", offerHidden = false, copy = copy))
        assertNull(JourneyLearn.strip(off, "fr", copy))
        assertNull(JourneyLearn.helpsWith(off, "fr", "fra2p3u1", copy))
    }

    @Test fun unknownFlagIsReReadOnResumeAndOnlyATrueAnswerCallsTheJourneyApi() = runTest {
        val api = FakeApi { JourneyResult.Ok(state("active_dated")) }
        var answer: Boolean? = null
        var reads = 0
        val loader = JourneyLearnLoader({ reads++; answer }, api)
        // Offline at launch: nothing shown, nothing requested, but a resume may ask the switch again.
        assertEquals(JourneyLearnLoad.Off, loader.load("fr"))
        assertTrue(loader.shouldReloadOnResume())
        assertEquals(JourneyLearnLoad.Off, loader.load("fr"))
        assertEquals(0, api.stateCalls)
        // Still unknown: bounded, so it never loops.
        assertTrue(loader.shouldReloadOnResume())
        assertTrue(loader.shouldReloadOnResume())
        assertFalse(loader.shouldReloadOnResume())
        assertEquals(0, api.stateCalls)
        // The read comes back true: now (and only now) the journey is asked for.
        answer = true
        assertTrue(loader.load("fr") is JourneyLearnLoad.Ready)
        assertEquals(1, api.stateCalls)
        assertTrue(loader.shouldReloadOnResume())
        // A definite "off" is never retried.
        val off = JourneyLearnLoader({ false }, api)
        off.load("fr")
        assertFalse(off.shouldReloadOnResume())
        assertEquals(1, api.stateCalls)
    }

    @Test fun sectionLabelsAreTheReviewedWordsForScreenReaders() {
        val active = JourneyLearn.card(ready("active_dated"), "fr", false, copy) as JourneyCardModel.Active
        assertEquals("Your journey", active.label)
        val offer = JourneyLearn.card(ready("none_available_only"), "fr", false, copy) as JourneyCardModel.Offer
        assertEquals("Journeys", offer.label)
        assertEquals("My situations", JourneyLearn.strip(ready("active_dated"), "fr", copy)!!.title)
    }

    @Test fun flagOnReadsTheStateForThatCourse() = runTest {
        val api = FakeApi { JourneyResult.Ok(state("active_dated")) }
        val loader = JourneyLearnLoader({ true }, api)
        val load = loader.load("fr")
        assertTrue(load is JourneyLearnLoad.Ready)
        assertEquals(listOf("fr"), api.courses)
        assertTrue(loader.shouldReloadOnResume())
    }

    @Test fun flagOnButFailedReadIsARetryNotNoJourney() = runTest {
        val api = FakeApi { JourneyResult.Failed(JourneyError.FAILED) }
        val loader = JourneyLearnLoader({ true }, api)
        val load = loader.load("fr")
        assertEquals(JourneyLearnLoad.Failed, load)
        val card = JourneyLearn.card(load, "fr", offerHidden = false, copy = copy)
        assertTrue(card is JourneyCardModel.Retry)
        assertEquals("We could not load your journey. Try again.", (card as JourneyCardModel.Retry).message)
        // A failed read never shows the offer, a strip or a chip.
        assertNull(JourneyLearn.strip(load, "fr", copy))
        assertNull(JourneyLearn.helpsWith(load, "fr", "fra2p3u1", copy))
        // The retry is allowed only because the switch is known on.
        assertTrue(loader.shouldReloadOnResume())
    }

    @Test fun serverSaysJourneysOffInTheStateShowsNothing() = runTest {
        val load = JourneyLearnLoader({ true }, FakeApi { JourneyResult.Ok(state("journeys_off")) }).load("fr")
        assertEquals(JourneyLearnLoad.Off, load)
        assertNull(JourneyLearn.card(load, "fr", false, copy))
        val notEnabled = JourneyLearnLoader({ true }, FakeApi { JourneyResult.Failed(JourneyError.NOT_ENABLED) }).load("fr")
        assertEquals(JourneyLearnLoad.Off, notEnabled)
    }

    // ---------------------------------------------------------------- the switch itself, per account

    private fun appConfig(body: String, status: HttpStatusCode = HttpStatusCode.OK, seenAuth: MutableList<String?> = mutableListOf()) =
        ApiHttp("https://learn.example", { "tok" }, MockEngine { request ->
            seenAuth += request.headers["Authorization"]
            respond(body, status)
        })

    @Test fun flagIsReadWithTheLearnersAuth() = runTest {
        val auth = mutableListOf<String?>()
        val on = JourneysFlag.read(appConfig(fixture.getValue("appConfig").toString(), seenAuth = auth))
        assertEquals(true, on)
        assertEquals(listOf<String?>("Bearer tok"), auth)
        assertEquals(false, JourneysFlag.read(appConfig("""{"features":{"journeys":false}}""")))
        assertEquals(false, JourneysFlag.read(appConfig("""{"features":{"journeys":"true"}}""")))
        assertNull(JourneysFlag.read(appConfig("oops", HttpStatusCode.InternalServerError)))
        assertNull(JourneysFlag.read(ApiHttp("https://learn.example", { "tok" }, MockEngine { throw IOException("offline") })))
    }

    @Test fun flagAnswerBelongsToTheAccountThatAsked() = runTest {
        var user: String? = "a"
        var reads = 0
        var answer: Boolean? = true
        var clock = 0L
        val flag = JourneysFlag({ user }, { reads++; answer }, { clock }, ttlMs = 1_000)
        assertEquals(true, flag.enabledOrNull())
        assertEquals(true, flag.enabledOrNull())
        assertEquals(1, reads)
        // Another account never inherits the first one's "on".
        user = "b"
        answer = false
        assertEquals(false, flag.enabledOrNull())
        assertEquals(2, reads)
        // Signed out: unknown, and nothing is asked.
        user = null
        assertNull(flag.enabledOrNull())
        assertEquals(2, reads)
        // Re-asked after the cache lapses, and a failed read is unknown and not cached.
        user = "b"
        clock = 5_000
        answer = null
        assertNull(flag.enabledOrNull())
        answer = true
        assertEquals(true, flag.enabledOrNull())
    }

    // ---------------------------------------------------------------- the card

    @Test fun offerHiddenWhenAvailableEmpty() {
        // The flag is on but only drafts exist for this learner: a card that opens an empty pick screen is a dead feature.
        val s = state("none_available_only").copy(available = emptyList())
        assertNull(JourneyLearn.card(JourneyLearnLoad.Ready(s), "fr", offerHidden = false, copy = copy))
    }

    @Test fun offerShownWithSomethingToOfferAndNothingGoing() {
        val card = JourneyLearn.card(ready("none_available_only"), "fr", offerHidden = false, copy = copy) as JourneyCardModel.Offer
        assertEquals("Journeys", card.label)
        assertEquals("Moving or starting a job abroad? Plan your conversations", card.title)
        assertEquals("Step 1 is free with Alphonso (AI). The rest needs Pro.", card.line)
        assertEquals("Plan a journey", card.action, "the offer has a visible primary button")
        assertEquals("Not now", card.notNow)
    }

    @Test fun offerHiddenAfterNotNow() {
        assertNull(JourneyLearn.card(ready("none_available_only"), "fr", offerHidden = true, copy = copy))
    }

    @Test fun activeCardShowsTitleProgressNextStepAndTheAiLabel() {
        val s = state("active_dated")
        val card = JourneyLearn.card(JourneyLearnLoad.Ready(s), "fr", false, copy) as JourneyCardModel.Active
        val j = s.journey!!
        assertEquals("Your journey: ${j.title}, ${j.progress.done} of ${j.progress.total} steps", card.title)
        assertEquals("Your journey", card.label)
        assertEquals("Tutors are AI", card.aiLabel)
        assertNull(card.draftChip)
        assertEquals("${j.nextStep!!.title}. Nothing due today", card.body)
        // Nothing due: the link says "All steps" and pins the next step by its key.
        assertEquals("All steps", card.linkLabel)
        assertEquals("counter", card.linkStep)
    }

    @Test fun dueCardContinuesAtTheNextStepKey() {
        val s = state("share_active")
        val card = JourneyLearn.card(JourneyLearnLoad.Ready(s), "fr", false, copy) as JourneyCardModel.Active
        assertEquals("Continue", card.linkLabel)
        assertEquals("place", card.linkStep)
        assertEquals("${s.journey!!.nextStep!!.title}. ", card.body)
    }

    @Test fun completeCardSaysSoAndOpensTheJourneyHome() {
        val card = JourneyLearn.card(ready("complete"), "fr", false, copy) as JourneyCardModel.Active
        assertEquals("Journey complete. You practised every step. Keep your phrases handy.", card.body)
        assertEquals("All steps", card.linkLabel)
        assertNull(card.linkStep)
    }

    @Test fun otherCourseShowsOnlyASwitchCourseLine() {
        // The journey is in French: on the English and Spanish Learn it is a line, never a card with a link or the offer.
        for (case in listOf("other_course", "active_dated")) {
            val card = JourneyLearn.card(ready(case), "en", offerHidden = false, copy = copy)
            assertEquals(JourneyCardModel.OtherCourse("Your journey is in French. Switch to French to continue."), card, case)
        }
        // The server's own other-course note (journey null) reads the same.
        val s = state("none_available_only").copy(otherCourseJourney = OtherCourseJourney("es", "Starting a job in Spain"))
        assertEquals(
            JourneyCardModel.OtherCourse("Your journey is in Spanish. Switch to Spanish to continue."),
            JourneyLearn.card(JourneyLearnLoad.Ready(s), "fr", false, copy),
        )
    }

    @Test fun proStateNeverLocksOrLabelsTheCard() {
        // pro true, false and null give the very same card: Learn has no lock and no chip, and unknown Pro is never read as free.
        val base = state("active_dated")
        val cards = listOf(true, false, null).map { JourneyLearn.card(JourneyLearnLoad.Ready(base.copy(pro = it)), "fr", false, copy) }
        assertEquals(1, cards.toSet().size)
        val chips = listOf(true, false, null).map { JourneyLearn.strip(JourneyLearnLoad.Ready(base.copy(pro = it)), "fr", copy) }
        assertEquals(1, chips.toSet().size)
        val offers = listOf(true, false, null).map { JourneyLearn.card(JourneyLearnLoad.Ready(state("pro_null").copy(journey = null, pro = it)), "fr", false, copy) }
        assertEquals(1, offers.toSet().size)
        assertTrue(offers.first() is JourneyCardModel.Offer)
    }

    @Test fun loadingShowsNothing() {
        assertNull(JourneyLearn.card(null, "fr", false, copy))
        assertNull(JourneyLearn.strip(null, "fr", copy))
        assertNull(JourneyLearn.helpsWith(null, "fr", "fra2p3u1", copy))
    }

    // ---------------------------------------------------------------- "Not now": per account and course, 14 days, twice

    private class MemoryStore(var failReads: Boolean = false, var failWrites: Boolean = false) : JourneyLocalStore {
        val map = mutableMapOf<String, String>()
        override fun get(key: String): String? { if (failReads) throw IllegalStateException("storage"); return map[key] }
        override fun put(key: String, value: String) { if (failWrites) throw IllegalStateException("storage"); map[key] = value }
    }

    private val day = 86_400_000L

    @Test fun dismissalIsPerAccountAndCourse() {
        val store = MemoryStore()
        val d = JourneyOfferDismissal(store)
        val mine = JourneyOfferDismissal.key("user-1", "fr")
        d.dismiss(mine, 1_000)
        assertTrue(d.hidden(mine, 2_000))
        assertFalse(d.hidden(JourneyOfferDismissal.key("user-2", "fr"), 2_000))
        assertFalse(d.hidden(JourneyOfferDismissal.key("user-1", "es"), 2_000))
        assertNotEquals(mine, JourneyOfferDismissal.key("user-1", "es"))
        assertNotEquals(mine, JourneyOfferDismissal.key(null, "fr"))
    }

    private fun assertNotEquals(a: Any, b: Any) = assertFalse(a == b)

    @Test fun dismissTwiceThenNever() {
        val d = JourneyOfferDismissal(MemoryStore())
        val key = JourneyOfferDismissal.key("u", "fr")
        assertFalse(d.hidden(key, 0))
        d.dismiss(key, 0)
        assertTrue(d.hidden(key, 13 * day))
        assertFalse(d.hidden(key, 14 * day))
        d.dismiss(key, 14 * day)
        assertTrue(d.hidden(key, 27 * day))
        // The second dismissal is the last one: after 14 more days it still never comes back.
        assertTrue(d.hidden(key, 28 * day))
        assertTrue(d.hidden(key, 900 * day))
    }

    @Test fun aStoreThatThrowsNeverBreaksTheCard() {
        val key = JourneyOfferDismissal.key("u", "fr")
        val reads = JourneyOfferDismissal(MemoryStore(failReads = true))
        assertFalse(reads.hidden(key, 0))
        reads.dismiss(key, 0)
        val writes = JourneyOfferDismissal(MemoryStore(failWrites = true))
        writes.dismiss(key, 0)
        assertFalse(writes.hidden(key, 1))
        // Garbage in the store is "not dismissed", not a crash.
        val garbage = MemoryStore().also { it.map[key] = "banana" }
        assertFalse(JourneyOfferDismissal(garbage).hidden(key, 0))
    }

    // ---------------------------------------------------------------- the strip

    @Test fun stripShowsAtMostThreeChipsFromTheServersSituations() {
        val s = state("active_dated")
        val strip = JourneyLearn.strip(JourneyLearnLoad.Ready(s), "fr", copy)!!
        assertEquals("My situations", strip.title)
        assertEquals("All steps", strip.allSteps)
        assertEquals(listOf("counter", "clinic", "firstday"), strip.chips.map { it.stepKey })
        assertEquals("Practise from Thu 17 Dec", strip.chips.first().fromLine)
        val j = s.journey!!
        val five = j.situations + j.situations.map { it.copy(stepKey = it.stepKey + "-2") }
        val capped = JourneyLearn.strip(JourneyLearnLoad.Ready(s.copy(journey = j.copy(situations = five))), "fr", copy)!!
        assertEquals(3, capped.chips.size)
    }

    @Test fun stripHiddenWhenThereAreNoSituationsOrAnotherCourse() {
        assertNull(JourneyLearn.strip(ready("complete"), "fr", copy))
        assertNull(JourneyLearn.strip(ready("none_available_only"), "fr", copy))
        assertNull(JourneyLearn.strip(ready("active_dated"), "en", copy))
        assertNull(JourneyLearn.strip(ready("journeys_off"), "fr", copy))
        assertEquals("No date yet", JourneyLearn.strip(ready("share_active"), "fr", copy)!!.chips.first().fromLine)
    }

    // ---------------------------------------------------------------- the unit chip

    @Test fun chipOnlyForUnitsInHelpsWith() {
        val load = ready("active_dated")
        val chip = JourneyLearn.helpsWith(load, "fr", "fra2p3u1", copy)!!
        assertEquals("Helps with: Visit a service counter", chip.label)
        assertNull(JourneyLearn.helpsWith(load, "fr", "not-a-unit", copy))
        assertNull(JourneyLearn.helpsWith(load, "en", "fra2p3u1", copy))
        assertNull(JourneyLearn.helpsWith(ready("none_available_only"), "fr", "fra2p3u1", copy))
        assertNull(JourneyLearn.helpsWith(ready("journeys_off"), "fr", "fra2p3u1", copy))
    }

    @Test fun chipLinksByStepKeyNeverByTitle() {
        val s = state("active_dated")
        val j = s.journey!!
        // fra2p19u1 helps two steps, listed under TWO titles; the link goes to the situation that names the unit, by key.
        val both = JourneyLearn.helpsWith(JourneyLearnLoad.Ready(s), "fr", "fra2p19u1", copy)!!
        assertEquals("Helps with: First day at work, Small talk with colleagues", both.label)
        assertEquals("firstday", both.stepKey)
        // A situation whose TITLE equals another's must not steal the link: only helpsUnits decides.
        val twisted = j.copy(situations = j.situations.map { if (it.stepKey == "clinic") it.copy(title = "Visit a service counter") else it })
        val chip = JourneyLearn.helpsWith(JourneyLearnLoad.Ready(s.copy(journey = twisted)), "fr", "fra2p3u1", copy)!!
        assertEquals("counter", chip.stepKey)
        // A unit with no situation (a step further out): the chip opens the journey home (no step key).
        val noSituation = JourneyLearn.helpsWith(JourneyLearnLoad.Ready(s.copy(journey = j.copy(situations = emptyList()))), "fr", "fra2p3u1", copy)!!
        assertNull(noSituation.stepKey)
        assertEquals("Helps with: Visit a service counter", noSituation.label)
    }

    @Test fun shortDayIsLocaleFree() {
        assertEquals("Thu 3 Dec", JourneyLearn.shortDay("2026-12-03"))
        assertEquals("not-a-date", JourneyLearn.shortDay("not-a-date"))
    }

    @Test fun everyLineTheScreenUsesIsInTheReviewedCopy() {
        for (key in listOf(
            "card_draft", "strip_title", "card_label_active", "card_label_offer", "card_offer", "card_title", "card_other_course", "pick_free_line",
            "card_offer_action", "pick_not_now", "home_continue", "home_nothing_due", "home_complete_title", "home_complete_body", "strip_all_steps", "unit_helps_with",
            "status_from", "status_no_date", "error_load", "retry", "ai_label",
        )) assertNotNull(copy.line(key), key)
    }
}
