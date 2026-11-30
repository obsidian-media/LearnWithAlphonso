package com.obsidianmedia.learnwithalphonso.core.journey

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import com.obsidianmedia.learnwithalphonso.core.net.ApiHttp
import com.obsidianmedia.learnwithalphonso.core.net.AppConfigFeatures
import com.obsidianmedia.learnwithalphonso.core.net.JourneyClient
import com.obsidianmedia.learnwithalphonso.core.rehearsal.ProState
import com.obsidianmedia.learnwithalphonso.core.rehearsal.RehearsalDecoding
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.engine.mock.toByteArray
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.io.IOException

/**
 * Journeys, Android side of the contract: the SAME fixtures the web and iOS read (journey-api.json, journey-copy.json, byte copies
 * of the files in tests/fixtures, guarded by src/lib/rehearsal-native-fixtures.test.ts). The server owns every status, date, due
 * flag and access; these pin that the phone reads them as given, never reads an unknown Pro as free, and never reads a failed
 * load as "no journey".
 */
class JourneysTest {
    private val fixture: JsonObject = ContentJson.json.parseToJsonElement(resource("/journey-api.json")).jsonObject
    private val cases = listOf(
        "none_available_only", "active_dated", "not_sure_yet", "compressed", "free_pro_false", "pro_null",
        "lapsed_step3_started", "complete", "other_course", "share_active", "journeys_off",
    )

    private fun resource(name: String): String = JourneysTest::class.java.getResource(name)!!.readText()
    private fun raw(case: String): JsonObject = fixture.getValue(case).jsonObject
    private fun state(case: String): JourneyState = JourneyDecoding.state(raw(case).toString()) ?: error("$case did not decode")

    private fun str(o: JsonObject, k: String): String? = (o[k] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.contentOrNull

    // ---------------------------------------------------------------- the decoder

    @Test fun decodesEveryApiFixture() {
        for (case in cases) {
            val o = raw(case)
            val s = state(case)
            assertEquals(o.getValue("enabled").jsonPrimitive.booleanOrNull, s.enabled, case)
            assertEquals((o.getValue("pro") as? JsonPrimitive)?.takeIf { it !is JsonNull }?.booleanOrNull, s.pro, case)
            assertEquals(o.getValue("available").jsonArray.size, s.available.size, case)
            o.getValue("available").jsonArray.forEachIndexed { i, a ->
                val ao = a.jsonObject
                val v = s.available[i]
                assertEquals(str(ao, "id"), v.id, case)
                assertEquals(str(ao, "variety"), v.variety, case)
                assertEquals(ao.getValue("steps").jsonPrimitive.intOrNull, v.steps, case)
                assertEquals((ao.getValue("firstStepFree") as? JsonPrimitive)?.takeIf { it !is JsonNull }?.booleanOrNull, v.firstStepFree, case)
                assertEquals(ao.getValue("draft").jsonPrimitive.booleanOrNull, v.draft, case)
            }
            val j = o.getValue("journey")
            if (j is JsonNull) { assertNull(s.journey, case); continue }
            val jo = j.jsonObject
            val v = s.journey!!
            assertEquals(str(jo, "id"), v.id, case)
            assertEquals(str(jo, "course"), v.course, case)
            assertEquals(str(jo, "anchorDate"), v.anchorDate, case)
            assertEquals(str(jo, "today"), v.today, case)
            assertEquals(jo.getValue("compressed").jsonPrimitive.booleanOrNull, v.compressed, case)
            assertEquals(jo.getValue("draft").jsonPrimitive.booleanOrNull, v.draft, case)
            assertEquals(jo.getValue("progress").jsonObject.getValue("done").jsonPrimitive.intOrNull, v.progress.done, case)
            assertEquals(str(jo.getValue("next").jsonObject, "stepKey"), v.next.stepKey, case)
            assertEquals(str(jo.getValue("next").jsonObject, "state"), v.next.state, case)
            assertEquals(str(jo, "templateId"), v.templateId, case)
            assertEquals(str(jo, "title"), v.title, case)
            assertEquals(str(jo, "variety"), v.variety, case)
            assertEquals(str(jo, "dateLabel"), v.dateLabel, case)
            assertEquals(jo.getValue("progress").jsonObject.getValue("total").jsonPrimitive.intOrNull, v.progress.total, case)
            assertEquals(jo.getValue("helpsWith").jsonObject.keys, v.helpsWith.keys, case)
            for ((unit, titles) in jo.getValue("helpsWith").jsonObject) {
                assertEquals(titles.jsonArray.map { it.jsonPrimitive.content }, v.helpsWith[unit], "$case helpsWith $unit")
            }
            assertEquals(jo.getValue("situations").jsonArray.size, v.situations.size, case)
            jo.getValue("situations").jsonArray.forEachIndexed { i, sit ->
                val so = sit.jsonObject
                assertEquals(str(so, "stepKey"), v.situations[i].stepKey, case)
                assertEquals(str(so, "title"), v.situations[i].title, case)
                assertEquals(str(so, "from"), v.situations[i].from, case)
                assertEquals(so.getValue("helpsUnits").jsonArray.map { it.jsonPrimitive.content }, v.situations[i].helpsUnits, case)
            }
            val steps = jo.getValue("steps").jsonArray
            assertEquals(steps.size, v.steps.size, case)
            steps.forEachIndexed { i, st ->
                val so = st.jsonObject
                val d = v.steps[i]
                assertEquals(str(so, "key"), d.key, "$case step $i")
                assertEquals(so.getValue("position").jsonPrimitive.intOrNull, d.position, "$case step $i")
                assertEquals(str(so, "kind"), d.kind, "$case step $i")
                assertEquals(str(so, "status"), d.status, "$case step $i")
                assertEquals(so.getValue("stagesDone").jsonPrimitive.intOrNull, d.stagesDone, "$case step $i")
                assertEquals(str(so, "around"), d.around, "$case step $i")
                assertEquals(str(so, "from"), d.from, "$case step $i")
                assertEquals(so.getValue("due").jsonPrimitive.booleanOrNull, d.due, "$case step $i")
                assertEquals(str(so, "access"), d.access, "$case step $i")
                assertEquals(str(so, "rehearsalId"), d.rehearsalId, "$case step $i")
                assertEquals(str(so, "eventKind"), d.eventKind, "$case step $i")
                assertEquals(so.getValue("preview") !is JsonNull, d.preview != null, "$case step $i")
                assertEquals(so.getValue("lessons") !is JsonNull, d.lessons != null, "$case step $i")
                assertEquals(so.getValue("stagesTotal").jsonPrimitive.intOrNull, d.stagesTotal, "$case step $i")
                val p = so.getValue("preview")
                if (p is JsonObject) {
                    val dp = d.preview!!
                    assertEquals(str(p, "note"), dp.note, "$case step $i")
                    assertEquals(str(p, "counterpart"), dp.counterpart, "$case step $i")
                    assertEquals(p.getValue("phrases").jsonArray.map { str(it.jsonObject, "text") to str(it.jsonObject, "meaning") }, dp.phrases.map { it.text to it.meaning }, "$case step $i")
                    assertEquals(p.getValue("stageGoals").jsonArray.map { it.jsonPrimitive.content }, dp.stageGoals, "$case step $i")
                }
                val l = so.getValue("lessons")
                if (l is JsonObject) {
                    val dl = d.lessons!!
                    assertEquals(l.getValue("done").jsonPrimitive.intOrNull, dl.done, "$case step $i")
                    assertEquals(l.getValue("total").jsonPrimitive.intOrNull, dl.total, "$case step $i")
                    assertEquals(str(l, "nextLessonId"), dl.nextLessonId, "$case step $i")
                }
            }
        }
    }

    @Test fun theOneJourneyIsFoundByKeyAndNeverByPosition() {
        val j = state("active_dated").journey!!
        assertEquals("counter", j.nextStep?.key)
        assertEquals("00000000-0000-4000-8000-0000000000b3", j.step("counter")?.rehearsalId)
        assertNull(j.step("not-a-step"))
        assertNull(state("complete").journey!!.nextStep)
        assertTrue(state("complete").journey!!.isComplete)
        // A lesson step has no Start; a done or skipped step cannot be started.
        assertFalse(j.step("chat")!!.canStart)
        assertFalse(j.step("place")!!.canStart)
        assertTrue(j.step("clinic")!!.canStart)
        assertTrue(state("complete").journey!!.step("clinic")!!.isSkipped)
    }

    @Test fun offerOnlyWithNothingGoingAndSomethingToOffer() {
        assertTrue(state("none_available_only").showsOffer)
        assertFalse(state("active_dated").showsOffer)
        assertFalse(state("other_course").showsOffer)
        assertFalse(state("journeys_off").showsOffer)
        assertEquals("fr", state("other_course").otherCourseJourney?.course)
    }

    // ---------------------------------------------------------------- Pro: true | false | null

    @Test fun proNullShowsNoChipNoLockStartEnabled() {
        val s = state("pro_null")
        assertNull(s.pro)
        assertEquals(ProState.UNKNOWN, s.proState)
        for (step in s.journey!!.steps) {
            assertEquals(StepGate.OPEN, JourneyGate.of(step, s.proState), step.key)
        }
        assertTrue(s.journey.steps.filter { !it.isLesson }.all { it.canStart })
        // Even a step the server marked "pro" never locks on an unknown Pro: unknown is not free.
        val pro = s.journey.steps[1].copy(access = "pro")
        assertEquals(StepGate.OPEN, JourneyGate.of(pro, s.proState))
        assertEquals(StepGate.OPEN, JourneyGate.of(s.journey.steps[0].copy(access = "free"), s.proState))
        assertTrue(pro.canStart)
    }

    @Test fun proFalseLocksLaterSteps() {
        val s = state("free_pro_false")
        assertEquals(false, s.pro)
        assertEquals(ProState.FREE, s.proState)
        val steps = s.journey!!.steps
        assertEquals(StepGate.FREE_STEP, JourneyGate.of(steps[0], s.proState))
        for (step in steps.drop(1)) assertEquals(StepGate.PRO_LOCKED, JourneyGate.of(step, s.proState), step.key)
        // A locked step still has an enabled Start: it opens the paywall.
        assertTrue(steps[1].canStart)
        // A known Pro learner is never labelled, whatever the access says.
        assertEquals(StepGate.OPEN, JourneyGate.of(steps[1], ProState.PRO))
    }

    @Test fun justPaidMakesAServerFalseUnknown() {
        val free = state("free_pro_false")
        assertEquals(ProState.FREE, free.resolvePro(justPaid = false))
        // Back from checkout, the entitlement not landed: a server false is unknown, so nothing locks and no chip shows.
        assertEquals(ProState.UNKNOWN, free.resolvePro(justPaid = true))
        for (step in free.journey!!.steps) assertEquals(StepGate.OPEN, JourneyGate.of(step, free.resolvePro(justPaid = true)), step.key)
        // justPaid never turns a true or an unknown into anything else.
        assertEquals(ProState.PRO, state("active_dated").resolvePro(justPaid = true))
        assertEquals(ProState.UNKNOWN, state("pro_null").resolvePro(justPaid = true))
    }

    @Test fun aLapsedLearnerKeepsTheStepTheyStarted() {
        val s = state("lapsed_step3_started")
        val steps = s.journey!!.steps
        assertEquals(StepGate.OPEN, JourneyGate.of(steps[2], s.proState))
        assertEquals("00000000-0000-4000-8000-0000000000b3", steps[2].rehearsalId)
        assertEquals(StepGate.PRO_LOCKED, JourneyGate.of(steps[3], s.proState))
        assertEquals(false, s.available.single().firstStepFree)
    }

    // ---------------------------------------------------------------- never "no journey" on a failure

    private fun client(status: HttpStatusCode, body: String) = JourneyClient(ApiHttp("https://learn.example", { "tok" }, MockEngine { respond(body, status) }))

    @Test fun failedFetchIsNotNoJourney() = runTest {
        // A transport failure.
        val down = JourneyClient(ApiHttp("https://learn.example", { "tok" }, MockEngine { throw IOException("offline") }))
        assertEquals(JourneyResult.Failed(JourneyError.FAILED), down.state("fr"))
        // The server's own retry.
        assertEquals(JourneyResult.Failed(JourneyError.RETRY), client(HttpStatusCode.ServiceUnavailable, """{"error":"retry"}""").state("fr"))
        // A 200 that is not a state, or that has no `journey` key, is a failure and never a state with no journey.
        assertEquals(JourneyResult.Failed(JourneyError.FAILED), client(HttpStatusCode.OK, "not json").state("fr"))
        assertEquals(JourneyResult.Failed(JourneyError.FAILED), client(HttpStatusCode.OK, """{"enabled":true,"pro":true,"available":[]}""").state("fr"))
        assertNull(JourneyDecoding.state("""{"enabled":true,"available":[]}"""))
        assertNull(JourneyDecoding.state("[]"))
        // A wrong-typed Pro ("false", 0, 1) is UNKNOWN, never free, and the state still loads (the web and iOS read it the same way).
        for (bad in listOf(""""false"""", "0", "1", """"true"""")) {
            val s = JourneyDecoding.state("""{"enabled":true,"pro":$bad,"available":[],"journey":null}""")!!
            assertNull(s.pro, bad)
            assertEquals(ProState.UNKNOWN, s.proState, bad)
        }
        // And the real answers are Ok.
        val ok = client(HttpStatusCode.OK, raw("active_dated").toString()).state("fr")
        assertNotNull((ok as JourneyResult.Ok).value.journey)
        assertNull((client(HttpStatusCode.OK, raw("none_available_only").toString()).state("fr") as JourneyResult.Ok).value.journey)
    }

    @Test fun everyApiErrorMapsToItsMeaning() = runTest {
        for (e in fixture.getValue("errors").jsonArray) {
            val o = e.jsonObject
            val status = o.getValue("status").jsonPrimitive.content.toInt()
            val r = client(HttpStatusCode.fromValue(status), o.getValue("body").toString()).end("00000000-0000-4000-8000-0000000000a1")
            val means = o.getValue("means").jsonPrimitive.content
            assertEquals(JourneyResult.Failed(JourneyError.entries.first { it.means == means }), r, o.toString())
        }
        // A code nobody knows is a plain failure, and a 402 without its reason is never a Pro paywall by guess.
        assertEquals(JourneyResult.Failed(JourneyError.FAILED), client(HttpStatusCode.Conflict, """{"error":"other"}""").end("x"))
        // The web's fallbacks: 402 with an unknown reason is the Pro paywall, 404 with an unknown code is not_found, 401 is its own AUTH.
        assertEquals(JourneyResult.Failed(JourneyError.PAYWALL_JOURNEY_PRO), client(HttpStatusCode.PaymentRequired, """{"error":"paywall"}""").end("x"))
        assertEquals(JourneyResult.Failed(JourneyError.PAYWALL_JOURNEY_PRO), client(HttpStatusCode.PaymentRequired, """{"error":"paywall","reason":"other"}""").end("x"))
        assertEquals(JourneyResult.Failed(JourneyError.PAYWALL_JOURNEY_FREE_USED), client(HttpStatusCode.PaymentRequired, """{"reason":"journey_free_used"}""").end("x"))
        assertEquals(JourneyResult.Failed(JourneyError.NOT_FOUND), client(HttpStatusCode.NotFound, """{"error":"something_new"}""").end("x"))
        assertEquals(JourneyResult.Failed(JourneyError.AUTH), client(HttpStatusCode.Unauthorized, """{"error":"unauthorized"}""").state("fr"))
        assertEquals(JourneyResult.Failed(JourneyError.FAILED), client(HttpStatusCode.InternalServerError, "").end("x"))
    }

    @Test fun everyErrorWithWordsHasALineInTheCopy() {
        val copy = JourneyCopy.parse(resource("/journey-copy.json"))!!
        for (e in JourneyError.entries) {
            val key = JourneyError.copyKey(e) ?: continue
            assertNotNull(copy.line(key), e.name)
        }
    }

    // ---------------------------------------------------------------- the rehearsal's journey field

    @Test fun rehearsalDecodesJourneyField() {
        val r = JourneyDecoding.rehearsal(fixture.getValue("startStep").toString())!!
        val j = r.journey!!
        assertEquals("00000000-0000-4000-8000-0000000000a1", j.id)
        assertEquals("place", j.stepKey)
        assertEquals(1, j.position)
        assertEquals(6, j.total)
        assertNull(j.defaultVoice)
        assertEquals("00000000-0000-4000-8000-0000000000b1", r.id)
        // The brief's journey-only keys (variety, opener, meanings) do not break the existing decoder either.
        assertEquals(8, r.brief!!.keyPhrases.size)
        assertEquals(8, r.brief.keyPhraseMeanings!!.size)
    }

    @Test fun anOrdinaryRehearsalHasNoJourneyAndUnknownKeysAreIgnored() {
        val ordinary = ContentJson.json.parseToJsonElement(resource("/rehearsal-api.json")).jsonObject.getValue("state").toString()
        val state = RehearsalDecoding.state(ordinary)!!
        assertTrue(state.actives.isNotEmpty())
        assertTrue(state.actives.all { it.rehearsal.journey == null })
        // A journey row inside `actives` (GET /api/rehearsal?v=4) with a key a newer server adds still decodes.
        val journeyRow = fixture.getValue("startStep").jsonObject.getValue("rehearsal").jsonObject
        val future = JsonObject(journeyRow + ("somethingNewer" to JsonPrimitive("x")))
        val withRow = JsonObject(
            ContentJson.json.parseToJsonElement(ordinary).jsonObject + ("actives" to JsonArray(listOf(buildJsonObject { put("rehearsal", future) }))),
        )
        val decoded = RehearsalDecoding.state(withRow.toString())!!
        assertEquals("place", decoded.actives.single().rehearsal.journey?.stepKey)
        // The same row without its `journey` key is an ordinary rehearsal.
        val plain = JsonObject(journeyRow - "journey")
        assertNull(RehearsalDecoding.rehearsal("""{"rehearsal":$plain}""")!!.journey)
    }

    @Test fun aMalformedJourneyOnOneRowDoesNotFailTheRehearsal() {
        val row = fixture.getValue("startStep").jsonObject.getValue("rehearsal").jsonObject
        for (bad in listOf(JsonPrimitive("oops"), JsonArray(emptyList()), buildJsonObject { put("id", "x") }, buildJsonObject { put("stepKey", JsonNull) })) {
            val r = RehearsalDecoding.rehearsal("""{"rehearsal":${JsonObject(row + ("journey" to bad))}}""")
            assertNotNull(r, bad.toString())
            assertNull(r!!.journey, bad.toString())
            assertEquals("00000000-0000-4000-8000-0000000000b1", r.id)
        }
        // One bad row does not take the list with it, and a good row beside it keeps its journey.
        val ordinary = ContentJson.json.parseToJsonElement(resource("/rehearsal-api.json")).jsonObject.getValue("state").jsonObject
        val rows = JsonArray(
            listOf(
                buildJsonObject { put("rehearsal", JsonObject(row + ("journey" to JsonPrimitive("oops")))) },
                buildJsonObject { put("rehearsal", row) },
            ),
        )
        val s = RehearsalDecoding.state(JsonObject(ordinary + ("actives" to rows)).toString())!!
        assertEquals(2, s.actives.size)
        assertNull(s.actives[0].rehearsal.journey)
        assertEquals("place", s.actives[1].rehearsal.journey?.stepKey)
    }

    // ---------------------------------------------------------------- the share, the switch, the bodies

    @Test fun shareStateDecodesAndNeverCarriesALink() {
        val share = state("share_active").journey!!.share!!
        assertEquals("Mum", share.label)
        assertEquals(ShareInclude(stages = true, phrases = true, dates = false), share.include)
        assertEquals("2026-12-30T10:00:00Z", share.expiresAt)
        assertEquals(setOf("label", "include", "expiresAt"), raw("share_active").getValue("journey").jsonObject.getValue("share").jsonObject.keys)
        assertNull(state("active_dated").journey!!.share)
    }

    @Test fun theSwitchIsOnOnlyForARealTrue() {
        assertTrue(AppConfigFeatures.journeys(fixture.getValue("appConfig").toString()))
        assertFalse(AppConfigFeatures.journeys("""{"features":{"journeys":"true"}}"""))
        assertFalse(AppConfigFeatures.journeys("""{"features":{"journeys":false}}"""))
        assertFalse(AppConfigFeatures.journeys("""{"features":{"rehearsals":true}}"""))
        assertFalse(AppConfigFeatures.journeys("garbage"))
    }

    @Test fun requestBodiesAlwaysNameTheDateOrItsAbsence() = runTest {
        assertEquals(JsonNull, JourneyBodies.start("quebec-move", null).getValue("anchorDate"))
        assertEquals("2026-12-20", JourneyBodies.setDate("j", "2026-12-20").getValue("anchorDate").jsonPrimitive.content)
        assertEquals(JsonNull, JourneyBodies.setDate("j", null).getValue("anchorDate"))
        assertEquals("start_step", JourneyBodies.step("start_step", "j", "place").getValue("action").jsonPrimitive.content)
        // The client posts to the one route, with the body the web reads.
        var seen: String? = null
        var path: String? = null
        val c = JourneyClient(
            ApiHttp(
                "https://learn.example", { "tok" },
                MockEngine { req -> seen = String(req.body.toByteArray()); path = req.url.encodedPath; respond(fixture.getValue("startStep").toString(), HttpStatusCode.OK) },
            ),
        )
        val r = c.startStep("j1", "place") as JourneyResult.Ok
        assertEquals("place", r.value.journey?.stepKey)
        assertEquals("/api/journey", path)
        val sent = ContentJson.json.parseToJsonElement(seen!!).jsonObject
        assertEquals(setOf("action", "id", "stepKey"), sent.keys)
    }

    // ---------------------------------------------------------------- the words

    @Test fun copyHasNoBannedWords() {
        val copy = JourneyCopy.parse(resource("/journey-copy.json"))!!
        // The anti-goals as words (the web's journey-copy.test.ts, same lists): no readiness score, "late", streak or countdown.
        val mayNameScores = setOf("home_footer_no_scores", "share_never_included")
        val banned = listOf(
            "Rest day" to Regex("rest day", RegexOption.IGNORE_CASE),
            "late" to Regex("\\blate\\b", RegexOption.IGNORE_CASE),
            "behind" to Regex("\\bbehind\\b", RegexOption.IGNORE_CASE),
            "ready" to Regex("\\bready\\b", RegexOption.IGNORE_CASE),
            "score" to Regex("\\bscores?\\b", RegexOption.IGNORE_CASE),
            "percent" to Regex("%|\\bpercent\\b", RegexOption.IGNORE_CASE),
            "streak" to Regex("\\bstreaks?\\b", RegexOption.IGNORE_CASE),
            "countdown" to Regex("\\bcountdown\\b|\\bhurry\\b|\\blimited\\b", RegexOption.IGNORE_CASE),
            "em dash" to Regex("—"),
            "en dash" to Regex("–"),
        )
        assertTrue(copy.keys.size > 80)
        for (key in copy.keys) {
            val line = copy.line(key)!!
            assertTrue(line.isNotBlank() && line == line.trim(), key)
            for ((name, re) in banned) {
                if (name == "score" && key in mayNameScores) continue
                assertFalse(re.containsMatchIn(line), "$key contains $name")
            }
        }
        // The allowance for "scores" is not dead, and the pinned wording is intact.
        for (key in mayNameScores) assertTrue(copy.line(key)!!.contains("scores"), key)
        assertEquals("Nothing due today", copy.line("home_nothing_due"))
        assertEquals("Tutors are AI", copy.line("ai_label"))
        assertEquals("Moving to Québec, 2 of 6 steps", copy.fill("card_title", "title" to "Moving to Québec", "done" to "2", "total" to "6")?.removePrefix("Your journey: "))
    }

    @Test fun theBundledCopyIsTheSameTable() {
        val bundled = JourneyCopy.bundled!!
        val fixtureCopy = JourneyCopy.parse(resource("/journey-copy.json"))!!
        assertEquals(fixtureCopy.keys, bundled.keys)
        for (k in bundled.keys) assertEquals(fixtureCopy.line(k), bundled.line(k), k)
    }
}
