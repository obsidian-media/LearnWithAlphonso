package com.obsidianmedia.learnwithalphonso.core.journey

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import com.obsidianmedia.learnwithalphonso.core.rehearsal.Rehearsal
import java.time.ZoneOffset
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.int
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/**
 * The journey share link on Android: the label rule against the shared cases, JavaScript's trim, the preview over the real journey
 * fixture (dates start OFF, the server's own phrases), and the controller's promise that the link is shown once and kept nowhere.
 */
class JourneyShareTest {
    private val fixture: JsonObject = ContentJson.json.parseToJsonElement(resource("/journey-api.json")).jsonObject
    private val cases: JsonObject = ContentJson.json.parseToJsonElement(resource("/journey-share-cases.json")).jsonObject
    private val text = JourneyText(JourneyCopy.parse(resource("/journey-copy.json"))!!)

    private fun resource(name: String): String = JourneyShareTest::class.java.getResource(name)!!.readText()
    private fun journey(case: String): Journey = (JourneyDecoding.state(fixture.getValue(case).toString()) ?: error("$case did not decode")).journey ?: error("$case has no journey")

    private val BOM = 0xFEFF.toChar()
    private val NBSP = 0xA0.toChar()
    private val IDEO = 0x3000.toChar()
    private val LS = 0x2028.toChar()
    private val PS = 0x2029.toChar()
    private val madeJson = """{"url":"https://example.test/j/SECRET-TOKEN","expiresAt":"2026-12-30T10:00:00Z"}"""

    // ---------------------------------------------------------------- the label rule

    @Test fun theSharedLabelCases() {
        val labels = cases.getValue("labels").jsonObject
        val valid = labels.getValue("valid").jsonArray.map { it.jsonPrimitive.content }
        val invalid = labels.getValue("invalid").jsonArray.map { it.jsonPrimitive.content }
        assertTrue(valid.size >= 5 && invalid.size >= 8, "the cases were not read")
        for (label in valid) assertTrue(JourneyShareLabel.check(label) is JourneyShareLabel.Check.Valid, "valid: $label")
        for (label in invalid) assertEquals(JourneyShareLabel.Check.Invalid, JourneyShareLabel.check(label), "invalid: $label")
        val counts = cases.getValue("labelCounts").jsonObject
        assertTrue(JourneyShareLabel.check(counts.getValue("24").jsonPrimitive.content) is JourneyShareLabel.Check.Valid)
        assertEquals(JourneyShareLabel.Check.Invalid, JourneyShareLabel.check(counts.getValue("25").jsonPrimitive.content))
    }

    // ---------------------------------------------------------------- the shared view cases, through the Android preview

    /** The placeholder template the shared cases are written against: three rehearsal steps (six phrases each) and one lesson, never shown. */
    private val template = listOf(
        Triple("testa", "Test step A", "rehearsal"), Triple("testb", "Test step B", "rehearsal"),
        Triple("testc", "Test step C", "lesson"), Triple("testd", "Test step D", "rehearsal"),
    )

    @Test fun everySharedCaseGivesTheSameViewOnAndroid() {
        val list = cases.getValue("cases").jsonArray.map { it.jsonObject }
        assertTrue(list.size >= 10, "the cases were not read")
        for (case in list) {
            val name = case.getValue("name").jsonPrimitive.content
            val row = case.getValue("row").jsonObject
            val expected = case.getValue("expected").jsonObject
            fun flag(key: String) = (row[key] as? JsonPrimitive)?.booleanOrNull == true
            val rowSteps = row.getValue("steps").jsonArray.map { it.jsonObject }.associateBy { it.getValue("key").jsonPrimitive.content }
            val anchor = (row["anchor_date"] as? JsonPrimitive)?.takeIf { it.isString }?.content

            val steps = template.mapIndexed { i, (key, title, kind) ->
                val got = rowSteps[key]
                val stages = (got?.get("stages_done") as? JsonPrimitive)?.intOrNull ?: 0
                val started = (got?.get("started") as? JsonPrimitive)?.booleanOrNull == true
                JourneyStep(
                    key = key, position = i + 1, title = title, kind = kind, status = "later", stagesDone = stages, access = "open",
                    rehearsalId = if (started) "00000000-0000-4000-8000-00000000000$i" else null,
                )
            }
            // What the server lists with phrases on: the phrases of the steps that were touched, in plan order, five at most.
            val touched = steps.filter { !it.isLesson && (it.rehearsalId != null || it.stagesDone > 0) }
            val phrases = touched.flatMap { s -> (1..6).map { "Phrase $it" } }.take(5)
            val journey = Journey(
                id = "j", templateId = "test-journey", course = "fr", title = "Test journey", variety = "fr-CA", dateLabel = "x", anchorDate = anchor,
                today = "2027-01-01", compressed = false, progress = JourneyProgress(0, 4), steps = steps, next = JourneyNext(null, "not_due"),
                sharePhrases = phrases, draft = false,
            )
            val view = JourneySharePreview.of(
                journey, (row["label"] as? JsonPrimitive)?.takeIf { it.isString }?.content.orEmpty(),
                ShareInclude(stages = flag("include_stages"), phrases = flag("include_phrases"), dates = anchor != null), "A learner",
            )

            assertEquals(expected.getValue("title").jsonPrimitive.content, view.title, name)
            assertEquals(expected.getValue("label").jsonPrimitive.content, view.label, name)
            assertEquals((expected["date"] as? JsonPrimitive)?.takeIf { it.isString }?.content, view.date, name)
            val bars = (expected["steps"] as? JsonArray)?.map { it.jsonObject }
            assertEquals(
                bars?.map { Triple(it.getValue("title").jsonPrimitive.content, it.getValue("stagesDone").jsonPrimitive.int, it.getValue("stagesTotal").jsonPrimitive.int) },
                view.steps?.map { Triple(it.title, it.stagesDone, it.stagesTotal) }, name,
            )
            val total = expected["total"] as? JsonObject
            assertEquals(
                total?.let { Triple(it.getValue("stagesDone").jsonPrimitive.int, it.getValue("stepsTouched").jsonPrimitive.int, it.getValue("stepsTotal").jsonPrimitive.int) },
                view.total?.let { Triple(it.stagesDone, it.stepsTouched, it.stepsTotal) }, name,
            )
            assertEquals(expected.getValue("phrases").jsonArray.map { it.jsonPrimitive.content }, view.phrases, name)
        }
    }

    @Test fun labelLengthCountsCharactersNotUtf16Units() {
        // 24 astral letters (2 UTF-16 units each) is 24 characters: valid. 25 is not.
        val astral = String(Character.toChars(0x1D400)) // MATHEMATICAL BOLD CAPITAL A: a letter outside the BMP
        assertTrue(JourneyShareLabel.check(astral.repeat(24)) is JourneyShareLabel.Check.Valid)
        assertEquals(JourneyShareLabel.Check.Invalid, JourneyShareLabel.check(astral.repeat(25)))
    }

    @Test fun trimMatchesJavaScript() {
        // The byte-order mark and the no-break space are trimmed, as String.prototype.trim does.
        assertEquals("Sam", JourneyShareRules.jsTrim("${BOM} Sam${NBSP}${IDEO}"))
        assertEquals(JourneyShareLabel.Check.Valid("Sam"), JourneyShareLabel.check("${BOM}Sam${BOM}"))
        assertEquals(JourneyShareLabel.Check.Valid(""), JourneyShareLabel.check("${BOM} \t\n"))
        // U+0085 and the other control characters are NOT whitespace to JavaScript (Kotlin's trim() would take them).
        assertEquals("\u0085Sam", JourneyShareRules.jsTrim("\u0085Sam"))
        assertEquals("\u0001Sam", JourneyShareRules.jsTrim("\u0001Sam"))
        assertEquals(JourneyShareLabel.Check.Invalid, JourneyShareLabel.check("\u0085Sam"))
        // The line and paragraph separators are.
        assertEquals("Sam", JourneyShareRules.jsTrim("${LS}Sam${PS}"))
    }

    // ---------------------------------------------------------------- the preview

    @Test fun datesStartOffAndThePreviewShowsNoDateUntilTheSwitchIsOn() = runTest {
        val dated = journey("active_dated")
        assertEquals("2026-12-20", dated.anchorDate)
        val share = controller(Wire(), dated)
        assertEquals(ShareInclude(stages = true, phrases = true, dates = false), share.ui.value.include)
        assertNull(share.preview(dated).date)
        share.setDates(true)
        assertEquals("2026-12-20", share.preview(dated).date)
    }

    @Test fun thePreviewShowsStepsTotalsAndTheLabel() = runTest {
        val dated = journey("active_dated")
        val share = controller(Wire(), dated)
        var view = share.preview(dated)
        assertEquals(dated.title, view.title)
        assertEquals("A learner", view.label)
        assertEquals(listOf(3, 3, 1, 0, 0), view.steps?.map { it.stagesDone }, "the lesson step is not shown")
        share.setLabel(" Sam ")
        assertEquals("Sam", share.preview(dated).label)
        share.setLabel("<b>")
        assertEquals("A learner", share.preview(dated).label, "a refused label is not previewed")
        share.setStages(false)
        view = share.preview(dated)
        assertNull(view.steps)
        assertEquals(JourneyShareView.Total(stagesDone = 7, stepsTouched = 3, stepsTotal = 5), view.total)
    }

    @Test fun thePreviewListsTheServersSharePhrasesExactly() = runTest {
        for (name in listOf("active_dated", "lapsed_step3_started", "complete", "share_active", "not_sure_yet")) {
            val raw = fixture.getValue(name).jsonObject.getValue("journey").jsonObject.getValue("sharePhrases").jsonArray.map { it.jsonPrimitive.content }
            val j = journey(name)
            assertEquals(raw, j.sharePhrases, "$name: the field decodes as sent")
            val share = controller(Wire(), j)
            assertEquals(raw, share.preview(j).phrases, "$name: the preview lists what the server chose")
            share.setPhrases(false)
            assertEquals(emptyList<String>(), share.preview(j).phrases, "$name: phrases off lists none")
        }
        assertEquals(5, journey("active_dated").sharePhrases.size)
        assertEquals(emptyList<String>(), journey("share_active").sharePhrases)
    }

    @Test fun anOlderServerWithoutSharePhrasesDecodesToNone() {
        val body = JsonObject(fixture.getValue("active_dated").jsonObject.toMutableMap().also {
            val j = it.getValue("journey").jsonObject.toMutableMap().also { m -> m.remove("sharePhrases") }
            it["journey"] = JsonObject(j)
        })
        assertEquals(emptyList<String>(), JourneyDecoding.state(body.toString())?.journey?.sharePhrases)
    }

    @Test fun anExistingLinkBringsItsLabelAndSwitchesBack() = runTest {
        val existing = journey("share_active")
        val share = controller(Wire(), existing)
        assertEquals("Mum", share.ui.value.label)
        assertEquals(ShareInclude(stages = true, phrases = true, dates = false), share.ui.value.include)
        assertNull(share.ui.value.made, "the address is never known after a relaunch")
        assertTrue(share.hasLink(existing))
        assertEquals("2026-12-30T10:00:00Z", share.lapse(existing))
    }

    // ---------------------------------------------------------------- creating and stopping

    @Test fun createSendsTheTrimmedLabelAndTheSwitchesWithDatesOffUntilTurnedOn() = runTest {
        val wire = Wire().also { it.create = JourneyResult.Ok(made()) }
        val dated = journey("active_dated")
        val share = controller(wire, dated)
        share.setLabel("${BOM} Sam ")
        share.create()
        assertEquals(Triple(dated.id, "Sam", ShareInclude(stages = true, phrases = true, dates = false)), wire.creates.single())
        share.setDates(true)
        share.create()
        assertEquals(true, wire.creates.last().third.dates)
        assertEquals(2, wire.refreshes)
    }

    @Test fun theButtonsAreFreeBeforeTheRefreshStartsSoAHungRefreshCannotHoldThemDown() = runTest {
        val wire = Wire().also { it.create = JourneyResult.Ok(made()); it.revoke = JourneyResult.Ok(state("active_dated")) }
        var busyDuringRefresh: List<Boolean> = emptyList()
        lateinit var share: JourneyShareController
        val dated = journey("active_dated")
        share = JourneyShareController(wire, dated.id, dated.share, text, { true }, {
            busyDuringRefresh = busyDuringRefresh + share.ui.value.busy
            CompletableDeferred<Unit>().await() // never answers
        })
        val creating = launch { share.create() }
        advanceUntilIdle()
        assertEquals(listOf(false), busyDuringRefresh, "the refresh began with the buttons free")
        assertFalse(share.ui.value.busy)
        assertNotNull(share.ui.value.made)
        val stopping = launch { share.stop() }
        advanceUntilIdle()
        assertEquals(1, wire.revokes.size, "Stop sharing reached the server although the refresh after Create never answered")
        assertNull(share.ui.value.made)
        creating.cancel()
        stopping.cancel()
    }

    @Test fun aRefreshThatThrowsNeverLeavesTheButtonsHeldDown() = runTest {
        val wire = Wire().also { it.create = JourneyResult.Ok(made()); it.revoke = JourneyResult.Ok(state("active_dated")) }
        val dated = journey("active_dated")
        val share = JourneyShareController(wire, dated.id, dated.share, text, { true }, { error("offline") })
        share.create()
        assertFalse(share.ui.value.busy)
        assertNotNull(share.ui.value.made)
        share.stop()
        assertEquals(1, wire.revokes.size)
        assertFalse(share.ui.value.busy)
        assertNull(share.ui.value.made)
    }

    @Test fun aStaleRefreshAfterAConfirmedStopNeverOffersStopAgain() = runTest {
        val wire = Wire().also { it.revoke = JourneyResult.Ok(state("active_dated")) }
        val withLink = journey("share_active")
        val share = controller(wire, withLink)
        assertTrue(share.hasLink(withLink))
        share.stop()
        assertFalse(share.hasLink(withLink), "the same old link described again by a stale read is still stopped")
        assertNull(share.lapse(withLink))
        assertNull(share.knownShare(withLink))
        // A link with another lapse moment (made on another device) is a different link and shows.
        val another = withLink.copy(share = withLink.share!!.copy(expiresAt = "2027-02-01T10:00:00Z"))
        assertTrue(share.hasLink(another))
    }

    @Test fun aCreateThatNeverAnswersEndsInTheErrorWordsRefreshesAndNeverShowsALateAddress() = runTest {
        val gate = CompletableDeferred<JourneyResult<JourneyShareMade>>()
        val wire = Wire().also { it.createGate = gate }
        val share = controller(wire, journey("active_dated"))
        val job = launch { share.create() }
        advanceUntilIdle()
        assertFalse(share.ui.value.busy, "the buttons are free after the wait ran out")
        assertNotNull(share.ui.value.error)
        assertEquals(1, wire.refreshes, "the journey is re-read: the server may have made the link")
        gate.complete(JourneyResult.Ok(made())) // a late answer
        advanceUntilIdle()
        assertNull(share.ui.value.made, "a link address that arrives after 'failed' is never shown")
        job.cancel()
    }

    @Test fun aDroppedConnectionOnCreateRefreshesTooButARefusedLabelDoesNot() = runTest {
        val wire = Wire().also { it.create = JourneyResult.Failed(JourneyError.FAILED) }
        val share = controller(wire, journey("active_dated"))
        share.create()
        assertEquals(1, wire.refreshes)
        wire.create = JourneyResult.Failed(JourneyError.BLOCKED_TEXT)
        share.create()
        assertEquals(1, wire.refreshes)
    }

    @Test fun aRefusedLabelSendsNothing() = runTest {
        val wire = Wire().also { it.create = JourneyResult.Ok(made()) }
        val share = controller(wire, journey("active_dated"))
        share.setLabel("Sam@example.com")
        assertFalse(share.canCreate())
        share.create()
        assertEquals(0, wire.creates.size)
        assertNull(share.ui.value.made)
    }

    @Test fun nothingIsSentWhenJourneysAreNotClearlyOn() = runTest {
        for (flag in listOf(false, null)) {
            val wire = Wire().also { it.create = JourneyResult.Ok(made()) }
            val share = controller(wire, journey("active_dated"), flag)
            share.create()
            assertEquals(0, wire.creates.size, "switch=$flag")
        }
    }

    @Test fun theLinkIsShownOnceAndForgottenWhenStopped() = runTest {
        val wire = Wire().also { it.create = JourneyResult.Ok(made()); it.revoke = JourneyResult.Ok(state("not_sure_yet")) }
        val share = controller(wire, journey("active_dated"))
        share.create()
        assertEquals("https://example.test/j/SECRET-TOKEN", share.addressToCopy())
        assertTrue(share.hasLink(journey("not_sure_yet")))
        share.stop()
        assertNull(share.addressToCopy())
        assertNull(share.ui.value.made)
        assertEquals(listOf("share_revoke:" + journey("active_dated").id), wire.revokes)
    }

    @Test fun theLinkDiesWithTheSheet() = runTest {
        val wire = Wire().also { it.create = JourneyResult.Ok(made()) }
        val share = controller(wire, journey("active_dated"))
        share.create()
        assertNotNull(share.addressToCopy())
        share.close()
        assertNull(share.addressToCopy())
        assertNull(share.ui.value.made)
        share.create()
        assertEquals(1, wire.creates.size, "a closed sheet makes no link")
    }

    @Test fun aLinkThatArrivesAfterTheSheetClosedIsDropped() = runTest {
        val gate = CompletableDeferred<JourneyResult<JourneyShareMade>>()
        val wire = Wire().also { it.createGate = gate }
        val share = controller(wire, journey("active_dated"))
        val job = launch { share.create() }
        advanceUntilIdle()
        share.close()
        gate.complete(JourneyResult.Ok(made()))
        job.join()
        assertNull(share.addressToCopy(), "the address has no place to be shown, so it is not kept")
    }

    @Test fun aFailedCallShowsWordsAndPretendsNothing() = runTest {
        val wire = Wire().also { it.create = JourneyResult.Failed(JourneyError.BLOCKED_TEXT) }
        val share = controller(wire, journey("active_dated"))
        share.create()
        assertEquals(text.line("error_blocked_text"), share.ui.value.error)
        assertNull(share.ui.value.made)
        assertFalse(share.ui.value.busy)
        wire.create = JourneyResult.Failed(JourneyError.INVALID_LABEL)
        share.create()
        assertEquals(text.line("error_invalid_label"), share.ui.value.error)
        wire.create = JourneyResult.Failed(JourneyError.AUTH)
        share.create()
        assertEquals(text.line("error_signin"), share.ui.value.error)
        // A failed stop leaves a link standing as it was.
        wire.create = JourneyResult.Ok(made())
        share.create()
        wire.revoke = JourneyResult.Failed(JourneyError.FAILED)
        share.stop()
        assertNotNull(share.ui.value.made)
        assertEquals(text.line("error_retry"), share.ui.value.error)
    }

    // ---------------------------------------------------------------- the link never prints

    @Test fun theLinkRedactsItselfEverywhereItCouldBePrinted() = runTest {
        val wire = Wire().also { it.create = JourneyResult.Ok(made()) }
        val share = controller(wire, journey("active_dated"))
        share.create()
        val made = share.ui.value.made!!
        for (printed in listOf(made.toString(), share.ui.value.toString(), "${share.ui.value}", JourneyResult.Ok(made).toString())) {
            assertFalse(printed.contains("SECRET-TOKEN"), printed)
            assertFalse(printed.contains("example.test"), printed)
        }
    }

    // ---------------------------------------------------------------- the wire

    @Test fun theRequestBodiesAreTheOnesTheRouteReads() {
        val body = JourneyBodies.shareCreate("abc", "Sam", ShareInclude(stages = true, phrases = false, dates = true))
        assertEquals("share_create", body.getValue("action").jsonPrimitive.content)
        assertEquals("abc", body.getValue("id").jsonPrimitive.content)
        assertEquals("Sam", body.getValue("label").jsonPrimitive.content)
        val include = body.getValue("include").jsonObject
        assertEquals(JsonPrimitive(true), include.getValue("stages"))
        assertEquals(JsonPrimitive(false), include.getValue("phrases"))
        assertEquals(JsonPrimitive(true), include.getValue("dates"))
        assertEquals("share_revoke", JourneyBodies.journey("share_revoke", "abc").getValue("action").jsonPrimitive.content)
    }

    @Test fun theAnswerToCreateIsReadStrictly() {
        assertEquals("2026-12-30T10:00:00Z", JourneyDecoding.shareMade(madeJson)?.expiresAt)
        for (bad in listOf("""{"url":"","expiresAt":"x"}""", """{"url":"u"}""", """{"url":5,"expiresAt":"x"}""", "[]", "nope", """{"expiresAt":"x"}""")) {
            assertNull(JourneyDecoding.shareMade(bad), bad)
        }
    }

    @Test fun theShareRefusalsHaveTheirOwnWords() {
        assertEquals(JourneyError.INVALID_LABEL, JourneyError.of(400, "invalid_label", null))
        assertEquals(JourneyError.BLOCKED_TEXT, JourneyError.of(400, "blocked_text", null))
        assertEquals(JourneyError.INVALID, JourneyError.of(400, "other", null))
        assertEquals("error_invalid_label", JourneyError.copyKey(JourneyError.INVALID_LABEL))
        assertEquals("error_blocked_text", JourneyError.copyKey(JourneyError.BLOCKED_TEXT))
        assertNotNull(text.line("error_invalid_label").takeIf { it.isNotEmpty() })
    }

    // ---------------------------------------------------------------- dates in words

    @Test fun datesInWords() {
        assertEquals("1 March 2027", JourneyShareDates.day("2027-03-01"))
        assertNull(JourneyShareDates.day("2027-02-30"))
        assertEquals("30 December 2026", JourneyShareDates.lapse("2026-12-30T10:00:00Z", ZoneOffset.UTC))
        assertEquals("30 December 2026", JourneyShareDates.lapse("2026-12-30T10:00:00.123Z", ZoneOffset.UTC))
        assertEquals("31 December 2026", JourneyShareDates.lapse("2026-12-30T23:30:00Z", ZoneOffset.ofHours(1)))
        assertNull(JourneyShareDates.lapse("soon", ZoneOffset.UTC))
    }

    // ---------------------------------------------------------------- helpers

    private fun made() = JourneyDecoding.shareMade(madeJson)!!
    private fun state(case: String): JourneyState = JourneyDecoding.state(fixture.getValue(case).toString())!!

    private fun controller(wire: Wire, journey: Journey, enabled: Boolean? = true) =
        JourneyShareController(wire, journey.id, journey.share, text, { enabled }, { wire.refreshes++ })

    private class Wire : JourneyApi {
        var create: JourneyResult<JourneyShareMade> = JourneyResult.Failed(JourneyError.FAILED)
        var createGate: CompletableDeferred<JourneyResult<JourneyShareMade>>? = null
        var revoke: JourneyResult<JourneyState> = JourneyResult.Failed(JourneyError.FAILED)
        val creates = ArrayList<Triple<String, String, ShareInclude>>()
        val revokes = ArrayList<String>()
        var refreshes = 0
        override suspend fun createShare(id: String, label: String, include: ShareInclude): JourneyResult<JourneyShareMade> {
            creates += Triple(id, label, include)
            return createGate?.await() ?: create
        }
        override suspend fun revokeShare(id: String): JourneyResult<JourneyState> { revokes += "share_revoke:$id"; return revoke }
        override suspend fun state(course: String): JourneyResult<JourneyState> = error("not used")
        override suspend fun start(templateId: String, anchorDate: String?): JourneyResult<JourneyState> = error("not used")
        override suspend fun setDate(id: String, anchorDate: String?): JourneyResult<JourneyState> = error("not used")
        override suspend fun startStep(id: String, stepKey: String): JourneyResult<Rehearsal> = error("not used")
        override suspend fun skip(id: String, stepKey: String): JourneyResult<JourneyState> = error("not used")
        override suspend fun unskip(id: String, stepKey: String): JourneyResult<JourneyState> = error("not used")
        override suspend fun end(id: String): JourneyResult<JourneyState> = error("not used")
        override suspend fun delete(id: String): JourneyResult<JourneyState> = error("not used")
    }
}
