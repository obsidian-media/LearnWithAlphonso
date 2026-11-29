package com.obsidianmedia.learnwithalphonso.core.rehearsal

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import com.obsidianmedia.learnwithalphonso.core.net.ApiHttp
import com.obsidianmedia.learnwithalphonso.core.net.RehearsalClient
import com.obsidianmedia.learnwithalphonso.core.net.RehearsalsFlag
import com.obsidianmedia.learnwithalphonso.core.path.LearningPathDecoding
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpStatusCode
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.time.LocalDate

/**
 * Rehearsals v3 (several at once), Android side of the contract: the SAME fixtures the web and iOS read
 * (rehearsal-api.json, rehearsal-path-cases.json, byte copies of the files in tests/fixtures). The server owns the order and the cap;
 * these pin that the phone reads `actives`, `maxActivePro` and the new refusals, and never re-sorts.
 */
class RehearsalSeveralActiveTest {
    private val fixture: JsonObject = ContentJson.json.parseToJsonElement(javaClass.getResource("/rehearsal-api.json")!!.readText()).jsonObject
    private val pathCases: JsonObject = ContentJson.json.parseToJsonElement(javaClass.getResource("/rehearsal-path-cases.json")!!.readText()).jsonObject
    private val paths: JsonObject = ContentJson.json.parseToJsonElement(javaClass.getResource("/learning-path.fixtures.json")!!.readText()).jsonObject

    private fun state(key: String) = RehearsalDecoding.state(fixture.getValue(key).toString())!!

    // ---------------------------------------------------------------- the state

    @Test fun `the state carries every active rehearsal in the server's order, and active is the first`() {
        val s = state("state")
        assertEquals(3, s.maxActivePro)
        assertEquals(listOf("2026-12-01", null), s.actives.map { it.rehearsal.eventDate })
        // The phone shows what it is given: the dated one first, the undated last, no sort of its own.
        assertEquals(s.actives.first().rehearsal, s.active)
        assertEquals(s.actives.first().progress, s.progress)
        assertEquals(s.actives.first().nextStage, s.nextStage)
    }

    @Test fun `a state at the cap lists three, in the server's order`() {
        val s = state("stateAtCap")
        assertEquals(3, s.actives.size)
        assertEquals(listOf("2026-12-01", "2026-12-01", null), s.actives.map { it.rehearsal.eventDate })
        // The two on the same day keep the order the server gave (created, then id), exactly as the fixture lists them.
        val raw = fixture.getValue("stateAtCap").jsonObject.getValue("actives").jsonArray.map { it.jsonObject.getValue("rehearsal").jsonObject.getValue("id").jsonPrimitive.content }
        assertEquals(raw, s.actives.map { it.rehearsal.id })
    }

    @Test fun `the empty state has no actives and the free one available`() {
        val s = state("stateEmpty")
        assertTrue(s.actives.isEmpty())
        assertNull(s.active)
        assertEquals(3, s.maxActivePro)
    }

    @Test fun `each entry keeps its own progress, runs and hard mode, and focus reads one of them`() {
        val s = state("state")
        val second = s.actives[1]
        val f = s.focus(second.rehearsal.id)
        assertEquals(second.rehearsal, f.active)
        assertEquals(second.nextStage, f.nextStage)
        assertEquals(second.runs, f.runs)
        // The other entries and the cap stay readable from a focused view.
        assertEquals(s.actives, f.actives)
        // A stale or unknown id focuses NOTHING: it never becomes another rehearsal. No id is the state as the server sent it.
        val gone = s.focus("not-an-id")
        assertNull(gone.active)
        assertNull(gone.nextStage)
        assertTrue(gone.runs.isEmpty())
        assertEquals(s, s.focus(null))
    }

    @Test fun `an older server with only active reads as a list of one, and no cap means three`() {
        val older = RehearsalDecoding.state("""{"active":${state("state").active!!.let { ContentJson.json.encodeToString(Rehearsal.serializer(), it) }},"progress":{"warmup":"done","conversation":"todo","hard_moments":"todo"},"nextStage":"conversation","history":[],"freeAvailable":false}""")!!
        assertEquals(1, older.actives.size)
        assertEquals(older.active, older.actives.single().rehearsal)
        assertEquals(Stage.CONVERSATION, older.actives.single().next)
        assertEquals(1, older.actives.single().doneCount())
        assertEquals(3, older.maxActivePro)
    }

    @Test fun `an entry that cannot be read is dropped, never the whole answer, and a bad cap falls back`() {
        val raw = fixture.getValue("state").jsonObject
        val broken = buildJsonObject {
            raw.forEach { (k, v) -> if (k != "actives" && k != "maxActivePro") put(k, v) }
            put("actives", kotlinx.serialization.json.buildJsonArray { add(raw.getValue("actives").jsonArray[0]); add(buildJsonObject { put("rehearsal", "nope") }) })
            put("maxActivePro", "three")
        }
        val s = RehearsalDecoding.state(broken.toString())!!
        assertEquals(1, s.actives.size)
        assertEquals(3, s.maxActivePro)
    }

    @Test fun `unknown keys a newer server adds are ignored`() {
        val raw = fixture.getValue("state").jsonObject
        val extra = buildJsonObject { raw.forEach { (k, v) -> put(k, v) }; put("somethingNew", "x") }
        assertEquals(2, RehearsalDecoding.state(extra.toString())!!.actives.size)
    }

    // ---------------------------------------------------------------- the refusals

    @Test fun `every v3 refusal in the contract maps to its meaning`() {
        val v3 = fixture.getValue("errorsV3").jsonArray
        assertEquals(3, v3.size)
        for (e in v3) {
            val o = e.jsonObject
            val status = o.getValue("status").jsonPrimitive.content.toInt()
            val body = o.getValue("body").toString()
            val means = o.getValue("means").jsonPrimitive.content.uppercase()
            assertEquals(RehearsalError.valueOf(means), RehearsalError.of(status, RehearsalDecoding.refusal(body)), body)
        }
    }

    @Test fun `a free learner who lost a double-tap race is not told about the Pro cap`() {
        // limit 1 is the free learner's cap: "already going", never "You have 3 rehearsals going".
        assertEquals(RehearsalError.ACTIVE_EXISTS, RehearsalError.of(409, RehearsalDecoding.refusal("""{"error":"limit_reached","limit":1,"active":1}""")))
        assertEquals(RehearsalError.LIMIT_REACHED, RehearsalError.of(409, RehearsalDecoding.refusal("""{"error":"limit_reached","limit":3,"active":3}""")))
        // A build that gets no limit still reads it as the cap (the server always sends one).
        assertEquals(RehearsalError.LIMIT_REACHED, RehearsalError.of(409, "limit_reached"))
        // Old answers are unchanged.
        assertEquals(RehearsalError.ACTIVE_EXISTS, RehearsalError.of(409, "active_exists"))
        assertEquals(RehearsalError.CLOSED, RehearsalError.of(409, "closed"))
        assertEquals(RehearsalError.PAYWALL, RehearsalError.of(402, "paywall"))
        assertEquals(RehearsalError.PAYWALL, RehearsalError.of(402, "paywall", "free_used"))
        assertEquals(RehearsalError.PRO_NEEDED, RehearsalError.of(402, "paywall", "pro_needed"))
    }

    @Test fun `the cap words carry the server's number`() {
        assertTrue(RehearsalCopy.errorText(RehearsalError.LIMIT_REACHED, 3).startsWith("You have 3 rehearsals going."))
        assertTrue(RehearsalCopy.errorText(RehearsalError.LIMIT_REACHED, 5).startsWith("You have 5 rehearsals going."))
        assertEquals("You have 5 rehearsals going", RehearsalCopy.capTitle(5))
        assertEquals("2 of 3 rehearsals going", RehearsalCopy.counterLine(2, 3))
        assertEquals("3 of 3 in use", RehearsalCopy.addRowAtCap(3, 3))
    }

    private fun client(status: HttpStatusCode, body: String) = RehearsalClient(ApiHttp("https://learn.example", { "tok" }, MockEngine { respond(body, status) }))
    private val intake = (RehearsalRules.validate("en", EventKind.INTERVIEW, null, "a manager", "") as IntakeCheck.Valid).intake

    @Test fun `the client turns the three v3 answers into their errors, and never throws`() = runTest {
        for (e in fixture.getValue("errorsV3").jsonArray) {
            val o = e.jsonObject
            val r = client(HttpStatusCode.fromValue(o.getValue("status").jsonPrimitive.content.toInt()), o.getValue("body").toString()).create(intake)
            assertEquals(RehearsalResult.Failed(RehearsalError.valueOf(o.getValue("means").jsonPrimitive.content.uppercase())), r)
        }
    }

    @Test fun `the client decodes a state with several actives`() = runTest {
        val r = client(HttpStatusCode.OK, fixture.getValue("stateAtCap").toString()).state("en") as RehearsalResult.Ok
        assertEquals(3, r.value.actives.size)
    }

    // ---------------------------------------------------------------- who may add

    @Test fun `Pro adds until the cap, then the cap sheet`() {
        val two = state("state")
        assertEquals(AddGate.ALLOWED, AddGate.decide(two, isPro = true))
        assertEquals(AddGate.CAP, AddGate.decide(state("stateAtCap"), isPro = true))
        // The number comes from the server, not from the app.
        assertEquals(AddGate.ALLOWED, AddGate.decide(state("stateAtCap").copy(maxActivePro = 4), isPro = true))
        assertEquals(AddGate.CAP, AddGate.decide(two.copy(maxActivePro = 2), isPro = true))
    }

    @Test fun `a free learner never meets the cap sheet and a Pro learner never meets the free one`() {
        val atCap = state("stateAtCap")
        assertEquals(AddGate.FREE_USED, AddGate.decide(atCap.copy(freeAvailable = false), isPro = false))
        assertEquals(AddGate.PRO_NEEDED, AddGate.decide(atCap.copy(freeAvailable = true), isPro = false))
        assertEquals(AddGate.ALLOWED, AddGate.decide(state("stateEmpty"), isPro = false))
        assertEquals(AddGate.FREE_USED, AddGate.decide(state("stateEmpty").copy(freeAvailable = false), isPro = false))
        for (gate in listOf(AddGate.FREE_USED, AddGate.PRO_NEEDED)) assertFalse(gate == AddGate.CAP)
        assertEquals(AddGate.ALLOWED, AddGate.decide(state("stateEmpty").copy(freeAvailable = false), isPro = true))
    }

    @Test fun `Pro that ended with prepared rehearsals going shows the banner, a free learner's own free one does not`() {
        val actives = state("state").actives
        val lapsed = state("state").copy(actives = actives.map { it.copy(rehearsal = it.rehearsal.copy(free = false)) })
        assertTrue(lapsed.proLapsed(isPro = false))
        assertFalse(lapsed.proLapsed(isPro = true))
        val freeOnly = state("state").copy(actives = actives.take(1).map { it.copy(rehearsal = it.rehearsal.copy(free = true)) })
        assertFalse(freeOnly.proLapsed(isPro = false))
        assertFalse(state("stateEmpty").proLapsed(isPro = false))
    }

    // ---------------------------------------------------------------- the controller

    private class Fake(var state: RehearsalState, var createResult: RehearsalResult<Rehearsal>) : RehearsalApi {
        var loads = 0
        override suspend fun state(course: String): RehearsalResult<RehearsalState> { loads++; return RehearsalResult.Ok(state) }
        override suspend fun create(intake: RehearsalIntake) = createResult
        override suspend fun presets(course: String): RehearsalResult<List<RehearsalPreset>> = RehearsalResult.Ok(emptyList())
        override suspend fun createFromPreset(course: String, presetId: String, eventDate: String?) = createResult
        override suspend fun setDate(id: String, eventDate: String?) = createResult
        override suspend fun adjust(id: String, intake: RehearsalIntake) = createResult
        override suspend fun cancel(id: String) = createResult
        override suspend fun outcome(id: String, choice: OutcomeChoice, newDate: String?) = createResult
        override suspend fun delete(id: String): RehearsalResult<Unit> = RehearsalResult.Ok(Unit)
    }

    private val made get() = state("state").actives.first().rehearsal

    @Test fun `tapping Add opens the sheet the learner's situation needs, and nothing when allowed`() = runTest {
        val cap = RehearsalController(Fake(state("stateAtCap"), RehearsalResult.Ok(made)), "en").also { it.load() }
        assertEquals(AddGate.CAP, cap.addTapped(isPro = true))
        assertTrue(cap.ui.value.capSheet)
        assertFalse(cap.ui.value.paywall)
        cap.dismissCapSheet()
        assertFalse(cap.ui.value.capSheet)

        val free = RehearsalController(Fake(state("stateAtCap").copy(freeAvailable = false), RehearsalResult.Ok(made)), "en").also { it.load() }
        assertEquals(AddGate.FREE_USED, free.addTapped(isPro = false))
        assertTrue(free.ui.value.paywall)
        assertEquals(PaywallReason.FREE_USED, free.ui.value.paywallReason)
        assertFalse(free.ui.value.capSheet)

        val lapsed = RehearsalController(Fake(state("stateAtCap").copy(freeAvailable = true), RehearsalResult.Ok(made)), "en").also { it.load() }
        assertEquals(AddGate.PRO_NEEDED, lapsed.addTapped(isPro = false))
        assertEquals(PaywallReason.PRO_NEEDED, lapsed.ui.value.paywallReason)

        val room = RehearsalController(Fake(state("state"), RehearsalResult.Ok(made)), "en").also { it.load() }
        assertEquals(AddGate.ALLOWED, room.addTapped(isPro = true))
        assertFalse(room.ui.value.capSheet || room.ui.value.paywall)
    }

    @Test fun `a refusal from the server opens the right sheet and re-reads the list`() = runTest {
        val api = Fake(state("state"), RehearsalResult.Failed(RehearsalError.LIMIT_REACHED))
        val c = RehearsalController(api, "en").also { it.load() }
        val loadsBefore = api.loads
        assertFalse(c.create(RehearsalIntake("en", EventKind.INTERVIEW, null, "a manager", null)))
        assertTrue(c.ui.value.capSheet)
        assertFalse(c.ui.value.paywall)
        // The list is read again so the Add row tells the truth, and the refusal stays visible.
        assertEquals(loadsBefore + 1, api.loads)
        assertEquals(RehearsalError.LIMIT_REACHED, c.ui.value.error)

        api.createResult = RehearsalResult.Failed(RehearsalError.PRO_NEEDED)
        assertFalse(c.createFromPreset("job_interview", null))
        assertTrue(c.ui.value.paywall)
        assertEquals(PaywallReason.PRO_NEEDED, c.ui.value.paywallReason)

        api.createResult = RehearsalResult.Failed(RehearsalError.ACTIVE_EXISTS)
        val c2 = RehearsalController(api, "en").also { it.load() }
        assertFalse(c2.create(RehearsalIntake("en", EventKind.INTERVIEW, null, "a manager", null)))
        assertFalse(c2.ui.value.capSheet || c2.ui.value.paywall)
    }

    @Test fun `a create remembers the new rehearsal so its plan can open`() = runTest {
        val c = RehearsalController(Fake(state("state"), RehearsalResult.Ok(made)), "en").also { it.load() }
        assertTrue(c.create(RehearsalIntake("en", EventKind.INTERVIEW, null, "a manager", null)))
        assertEquals(made.id, c.ui.value.lastCreatedId)
    }

    @Test fun `the runs a call starts from are those of its own rehearsal, not the first one`() = runTest {
        val base = state("state")
        val withRuns = base.copy(actives = base.actives.mapIndexed { i, a ->
            if (i == 1) a.copy(runs = listOf(RunMemory(stage = "warmup", finishedAt = "2026-11-27T10:00:00Z"), RunMemory(stage = "warmup", finishedAt = "2026-11-28T10:00:00Z"))) else a.copy(runs = emptyList())
        })
        val c = RehearsalController(Fake(withRuns, RehearsalResult.Ok(made)), "en").also { it.load() }
        val secondId = withRuns.actives[1].rehearsal.id
        assertEquals(2, c.runsBefore("call-b", Stage.WARMUP, secondId))
        assertEquals(0, c.runsBefore("call-a", Stage.WARMUP, withRuns.actives[0].rehearsal.id))
    }

    // ---------------------------------------------------------------- the words

    @Test fun `the Learn links and the chip count the others`() {
        assertEquals("+1 more rehearsal", RehearsalCopy.moreLink(1))
        assertEquals("+2 more rehearsals", RehearsalCopy.moreLink(2))
        assertEquals("Your rehearsals (2)", RehearsalCopy.standaloneLink(1))
        assertNull(RehearsalCopy.goingChip(0))
        assertNull(RehearsalCopy.goingChip(1))
        assertEquals("2 going", RehearsalCopy.goingChip(2))
        assertEquals("3 going", RehearsalCopy.goingChip(3))
    }

    @Test fun `a card says its date, its stages and its partner as AI`() {
        val today = LocalDate.of(2026, 11, 28)
        assertEquals("Today", RehearsalCopy.cardWhen("2026-11-28", today))
        assertEquals("Tomorrow", RehearsalCopy.cardWhen("2026-11-29", today))
        assertEquals("Tue 1 Dec · in 3 days", RehearsalCopy.cardWhen("2026-12-01", today))
        assertEquals("No date yet", RehearsalCopy.cardWhen(null, today))
        assertTrue(RehearsalCopy.isOverdue("2026-11-27", today))
        assertFalse(RehearsalCopy.isOverdue("2026-11-28", today))
        assertFalse(RehearsalCopy.isOverdue(null, today))
        val entry = state("state").actives.first()
        assertEquals("Job interview, Tue 1 Dec · in 3 days, ${entry.doneCount()} of 3 stages done", RehearsalCopy.cardSpoken(entry, today))
        assertTrue(RehearsalCopy.partnerLine(entry).endsWith("(AI)"))
        assertEquals("Hector (AI)", RehearsalCopy.partnerLine(entry.copy(runs = listOf(RunMemory(stage = "warmup", finishedAt = "2026-11-27T10:00:00Z", persona = "hector")))))
    }

    @Test fun `a Past item shows the learner's tap or Closed`() {
        val past = state("state").history.single()
        assertEquals("Went well", RehearsalCopy.pastChip(past))
        assertEquals("Closed", RehearsalCopy.pastChip(past.copy(outcome = null)))
        assertEquals("It was hard", RehearsalCopy.pastChip(past.copy(outcome = buildJsonObject { put("choice", "hard") })))
    }

    // ---------------------------------------------------------------- the path's "+N more"

    private fun pathWith(pinnedJson: kotlinx.serialization.json.JsonElement, more: Int?): com.obsidianmedia.learnwithalphonso.core.path.LearningPath {
        val base = paths.getValue("onTrack").jsonObject
        val body = buildJsonObject {
            base.forEach { (k, v) -> if (k != "pinned" && k != "pinnedMore") put(k, v) }
            put("pinned", pinnedJson)
            // The server leaves pinnedMore out when it is 0.
            if (more != null && more > 0) put("pinnedMore", more)
        }
        return LearningPathDecoding.path(buildJsonObject { put("path", body) }.toString())!!
    }

    @Test fun `every case of the shared path fixture decodes, the nearest's pinned item and the count of the others`() {
        val cases = pathCases.getValue("cases").jsonArray
        assertTrue(cases.size >= 12)
        var withMore = 0
        for (c in cases) {
            val o = c.jsonObject
            val expected = o.getValue("expected").jsonObject
            val more = expected.getValue("pinnedMore").jsonPrimitive.content.toInt()
            val path = pathWith(expected.getValue("pinned"), more)
            assertEquals(more, path.pinnedMore, o.getValue("name").jsonPrimitive.content)
            assertEquals(expected.getValue("pinned").jsonArray.size, path.pinned.size, o.getValue("name").jsonPrimitive.content)
            for ((i, item) in expected.getValue("pinned").jsonArray.withIndex()) {
                val want = item.jsonObject
                assertEquals(want.getValue("kind").jsonPrimitive.content, path.pinned[i].kind)
                assertEquals(want.getValue("rehearsalId").jsonPrimitive.content, path.pinned[i].rehearsalId)
                assertEquals(want.getValue("title").jsonPrimitive.content, path.pinned[i].title)
                assertEquals(want.getValue("minutes").jsonPrimitive.content.toInt(), path.pinned[i].minutes)
            }
            if (more > 0) withMore++
        }
        assertTrue(withMore >= 5, "the fixture must exercise the count")
    }

    @Test fun `a path with no pinnedMore, or from an older server, means no others`() {
        assertEquals(0, pathWith(kotlinx.serialization.json.JsonArray(emptyList()), null).pinnedMore)
        assertEquals(0, LearningPathDecoding.path(buildJsonObject { put("path", paths.getValue("onTrack")) }.toString())!!.pinnedMore)
    }

    // ---------------------------------------------------------------- the switch

    @Test fun `the switch tells off from could-not-tell, and caches only a real answer for the ttl`() = runTest {
        var clock = 0L
        var answer: Boolean? = null
        var reads = 0
        val flag = RehearsalsFlag({ reads++; answer }, { clock }, ttlMs = 1_000)
        // Could not read: null (not false), nothing cached, asked again at once.
        assertNull(flag.enabledOrNull())
        assertNull(flag.enabledOrNull())
        assertEquals(2, reads)
        assertFalse(flag.enabled())
        // A real "off" is an answer: cached inside the window, re-read after it.
        answer = false
        assertEquals(false, flag.enabledOrNull())
        val afterOff = reads
        answer = true
        clock = 999
        assertEquals(false, flag.enabledOrNull())
        assertEquals(afterOff, reads)
        clock = 1_000
        assertEquals(true, flag.enabledOrNull())
        assertEquals(afterOff + 1, reads)
        // A failed read inside a later window forgets the old answer: null, never the old yes.
        answer = null
        clock = 5_000
        assertNull(flag.enabledOrNull())
    }

    // ---------------------------------------------------------------- the selection is decided once

    private fun reordered(base: RehearsalState, moveId: String, newDate: String): RehearsalState {
        val moved = base.actives.map { if (it.rehearsal.id == moveId) it.copy(rehearsal = it.rehearsal.copy(eventDate = newDate)) else it }
        return base.copy(actives = moved.sortedBy { it.rehearsal.eventDate ?: "9999" })
    }

    @Test fun `an Adjust that reorders the list keeps the plan on the rehearsal that was open`() {
        val before = state("state")
        val firstId = before.actives[0].rehearsal.id
        val secondId = before.actives[1].rehearsal.id
        // Open with no id: the nearest right now, resolved ONCE.
        val opened = RehearsalSelection.resolve(before, "")
        assertEquals(firstId, opened)
        // The learner adds an earlier date to the OTHER rehearsal (its Adjust): the server's order flips.
        val after = reordered(before, secondId, "2026-11-30")
        assertEquals(secondId, after.actives.first().rehearsal.id)
        // The bug: resolving "nothing" again lands on the other rehearsal. The fix: the stored id still resolves to itself.
        assertEquals(secondId, RehearsalSelection.resolve(after, ""))
        assertEquals(firstId, RehearsalSelection.resolve(after, opened))
        assertEquals(firstId, after.focus(opened).active!!.id)
    }

    @Test fun `a closed or unknown id resolves to nothing, never to another rehearsal`() {
        val s = state("state")
        assertNull(RehearsalSelection.resolve(s, "no-such-id"))
        val closed = s.copy(actives = s.actives.drop(1))
        assertNull(RehearsalSelection.resolve(closed, s.actives[0].rehearsal.id))
        assertNull(RehearsalSelection.resolve(null, ""))
        assertNull(RehearsalSelection.resolve(state("stateEmpty"), ""))
        assertEquals(s.actives[0].rehearsal.id, RehearsalSelection.resolve(s, null))
    }

    // ---------------------------------------------------------------- Pro that is not known yet

    @Test fun `an unknown Pro state never blocks, labels or hides, and a known one does`() {
        assertEquals(ProState.UNKNOWN, ProState.of(known = false, isPro = false))
        assertEquals(ProState.UNKNOWN, ProState.of(known = false, isPro = true))
        assertEquals(ProState.FREE, ProState.of(known = true, isPro = false))
        assertEquals(ProState.PRO, ProState.of(known = true, isPro = true))
        assertTrue(ProState.UNKNOWN.maybePro)
        assertFalse(ProState.FREE.maybePro)

        val prepared = state("stateAtCap").let { s -> s.copy(freeAvailable = false, actives = s.actives.map { it.copy(rehearsal = it.rehearsal.copy(free = false)) }) }
        // Known free: the lapse banner and the limit sheet. Unknown: neither, the server decides.
        assertTrue(prepared.proLapsed(ProState.FREE))
        assertFalse(prepared.proLapsed(ProState.UNKNOWN))
        assertFalse(prepared.proLapsed(ProState.PRO))
        assertEquals(AddGate.FREE_USED, AddGate.decide(prepared, ProState.FREE))
        assertEquals(AddGate.ALLOWED, AddGate.decide(prepared, ProState.UNKNOWN))
        // Entry: unknown opens the intake, not the paywall.
        val none = state("stateEmpty").copy(freeAvailable = false)
        assertEquals(RehearsalEntry.PAYWALL, RehearsalEntry.decide(none, ProState.FREE))
        assertEquals(RehearsalEntry.INTAKE, RehearsalEntry.decide(none, ProState.UNKNOWN))
    }

    @Test fun `the controller opens no sheet for an unknown Pro state`() = runTest {
        val none = state("stateEmpty").copy(freeAvailable = false)
        val unknown = RehearsalController(Fake(none, RehearsalResult.Ok(made)), "en").also { it.load() }
        assertEquals(RehearsalEntry.INTAKE, unknown.entryTapped(ProState.UNKNOWN))
        assertFalse(unknown.ui.value.paywall)
        val atCap = RehearsalController(Fake(state("stateAtCap").copy(freeAvailable = false), RehearsalResult.Ok(made)), "en").also { it.load() }
        assertEquals(AddGate.ALLOWED, atCap.addTapped(ProState.UNKNOWN))
        assertFalse(atCap.ui.value.paywall || atCap.ui.value.capSheet)
    }

    @Test fun `the sheet's reason does not outlive the sheet`() = runTest {
        val c = RehearsalController(Fake(state("stateAtCap").copy(freeAvailable = true), RehearsalResult.Ok(made)), "en").also { it.load() }
        c.addTapped(ProState.FREE)
        assertEquals(PaywallReason.PRO_NEEDED, c.ui.value.paywallReason)
        c.dismissPaywall()
        assertEquals(PaywallReason.FREE_USED, c.ui.value.paywallReason)
        // The entry's own sheet is the free-used one, whatever the last reason was.
        val e = RehearsalController(Fake(state("stateEmpty").copy(freeAvailable = false), RehearsalResult.Ok(made)), "en").also { it.load() }
        e.addTapped(ProState.FREE)
        e.entryTapped(ProState.FREE)
        assertEquals(PaywallReason.FREE_USED, e.ui.value.paywallReason)
    }

    // ---------------------------------------------------------------- Learn's rail, the phrasebook, TalkBack

    @Test fun `a failed re-read keeps the card that was showing, off removes it`() {
        val s = state("state")
        assertEquals(s, RehearsalEntryLoader.merge(s, EntryLoad.Failed))
        assertNull(RehearsalEntryLoader.merge(null, EntryLoad.Failed))
        assertNull(RehearsalEntryLoader.merge(s, EntryLoad.Off))
        assertEquals(state("stateAtCap"), RehearsalEntryLoader.merge(s, EntryLoad.Loaded(state("stateAtCap"))))
    }

    @Test fun `every rehearsal with phrases gets its own offline snapshot`() {
        val s = state("stateAtCap")
        val shots = Phrasebook.snapshots(s)
        val expected = s.actives.filter { it.isDone(Stage.WARMUP) && it.rehearsal.brief?.keyPhrases?.any { p -> p.isNotBlank() } == true }
        assertEquals(expected.map { it.rehearsal.id }, shots.map { it.rehearsalId })
        for (shot in shots) {
            val entry = s.actives.first { it.rehearsal.id == shot.rehearsalId }
            assertEquals(Phrasebook.entries(entry.rehearsal.brief), shot.entries)
        }
        // The phrases of a later entry are its own, not the first one's.
        val later = s.copy(actives = s.actives.mapIndexed { i, a -> if (i == 1) a.copy(progress = mapOf("warmup" to "done"), rehearsal = a.rehearsal.copy(brief = RehearsalBrief(keyPhrases = listOf("Only mine")))) else a })
        assertEquals(listOf("Only mine"), Phrasebook.snapshots(later).first { it.rehearsalId == later.actives[1].rehearsal.id }.entries.map { it.text })
    }

    @Test fun `an overdue card's button names the rehearsal for a screen reader`() {
        val entry = state("state").actives.first()
        val label = RehearsalCopy.followUpLabel(entry, LocalDate.of(2026, 12, 3))
        assertTrue(label.startsWith("How did it go?"))
        assertTrue(label.contains("Job interview"))
        assertTrue(label.contains("Tue 1 Dec"))
    }
}
