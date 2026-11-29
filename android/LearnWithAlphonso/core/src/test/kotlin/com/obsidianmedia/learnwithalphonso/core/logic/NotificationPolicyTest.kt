package com.obsidianmedia.learnwithalphonso.core.logic

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.ZoneId

/**
 * Reads the SAME fixtures the TypeScript reference is pinned to (notification-policy-cases.json, notification-copy.json,
 * notification-tap-cases.json: byte-for-byte copies guarded by src/lib/rehearsal-native-fixtures.test.ts). Change the
 * policy in src/lib/notification-policy.ts first.
 */
class NotificationPolicyTest {
    private fun fixture(name: String): JsonObject {
        val text = NotificationPolicyTest::class.java.getResourceAsStream("/$name.json")!!.use { it.readBytes().toString(Charsets.UTF_8) }
        return Json.parseToJsonElement(text).jsonObject
    }

    private fun instant(text: String): Long = Instant.parse(text).toEpochMilli()

    /** The case's input: `defaults` with `override` merged in. now, timeZone and permission replace; prefs and state replace field by field. */
    private fun input(defaults: JsonObject, override: JsonObject): NotificationPolicy.PlanInput {
        val merged = defaults.toMutableMap()
        for ((key, value) in override) {
            val base = merged[key]
            merged[key] = if ((key == "prefs" || key == "state") && base is JsonObject && value is JsonObject) JsonObject(base + value) else value
        }
        val all = JsonObject(merged)
        val prefs = all["prefs"]!!.jsonObject
        val state = all["state"]!!.jsonObject
        fun str(o: JsonObject, k: String): String? = (o[k] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
        val rehearsals = (state["rehearsals"] as? JsonArray ?: JsonArray(emptyList())).map { e ->
            val r = e.jsonObject
            NotificationPolicy.RehearsalState(
                id = str(r, "id") ?: "",
                kind = str(r, "kind") ?: "",
                eventDate = str(r, "eventDate"),
                allStagesDone = r["allStagesDone"]?.jsonPrimitive?.boolean ?: false,
                practisedToday = r["practisedToday"]?.jsonPrimitive?.boolean ?: false,
            )
        }
        return NotificationPolicy.PlanInput(
            nowMillis = instant(str(all, "now")!!),
            timeZone = str(all, "timeZone")!!,
            prefs = NotificationPrefs(
                streak = prefs["streak"]?.jsonPrimitive?.boolean ?: false,
                practice = prefs["practice"]?.jsonPrimitive?.boolean ?: false,
                rehearsal = prefs["rehearsal"]?.jsonPrimitive?.boolean ?: false,
                hearts = prefs["hearts"]?.jsonPrimitive?.boolean ?: false,
                recap = prefs["recap"]?.jsonPrimitive?.boolean ?: false,
                friends = prefs["friends"]?.jsonPrimitive?.boolean ?: false,
                studyMinute = prefs["study_minute"]?.jsonPrimitive?.int ?: 0,
            ),
            permission = NotificationPolicy.Permission.fromWire(str(all, "permission")!!),
            state = NotificationPolicy.PlanState(
                lastActiveDay = str(state, "lastActiveDay"),
                streak = state["streak"]?.jsonPrimitive?.int ?: 0,
                freezes = state["freezes"]?.jsonPrimitive?.int ?: 0,
                hearts = state["hearts"]?.jsonPrimitive?.int ?: 0,
                heartsRefillAtMillis = str(state, "heartsRefillAt")?.let { instant(it) },
                isPro = state["isPro"]?.jsonPrimitive?.boolean ?: false,
                dueReviewCount = state["dueReviewCount"]?.jsonPrimitive?.int ?: 0,
                weakCategory = str(state, "weakCategory"),
                rehearsals = rehearsals,
                restDay = (state["restDay"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.int,
            ),
        )
    }

    private class Case(val name: String, val input: NotificationPolicy.PlanInput, val expected: JsonArray)

    private fun cases(): List<Case> {
        val doc = fixture("notification-policy-cases")
        val defaults = doc["defaults"]!!.jsonObject
        return doc["cases"]!!.jsonArray.map { c ->
            val o = c.jsonObject
            Case(o["name"]!!.jsonPrimitive.content, input(defaults, o["override"]?.jsonObject ?: JsonObject(emptyMap())), o["expected"]!!.jsonArray)
        }
    }

    // ---- plan() ----

    @Test
    fun `every policy case matches the reference`() {
        val list = cases()
        assertTrue(list.size >= 60, "the fixture has ${list.size} cases")
        for (c in list) {
            val planned = NotificationPolicy.plan(c.input)
            assertEquals(c.expected.size, planned.size, "${c.name}: how many")
            for ((got, wantElement) in planned.zip(c.expected)) {
                val want = wantElement.jsonObject
                assertEquals(want["id"]!!.jsonPrimitive.content, got.id, c.name)
                assertEquals(want["type"]!!.jsonPrimitive.content, got.type.wire, c.name)
                assertEquals(want["fireAt"]!!.jsonPrimitive.content, got.fireAt, c.name)
                assertEquals(want["titleKey"]!!.jsonPrimitive.content, got.titleKey, c.name)
                assertEquals(want["bodyKey"]!!.jsonPrimitive.content, got.bodyKey, c.name)
                val wantParams = want["params"]!!.jsonObject.mapValues { it.value.jsonPrimitive.content }
                assertEquals(wantParams, got.params, c.name)
                assertEquals(want["deepLink"]!!.jsonPrimitive.content, got.deepLink, c.name)
            }
        }
    }

    @Test
    fun `plan is a function of its inputs only`() {
        for (c in cases()) assertEquals(NotificationPolicy.plan(c.input), NotificationPolicy.plan(c.input), c.name)
    }

    @Test
    fun `every planned notification honours the hard rules`() {
        for (c in cases()) {
            val planned = NotificationPolicy.plan(c.input)
            val perDay = HashMap<String, Int>()
            val studyPerDay = HashMap<String, Int>()
            for (p in planned) {
                assertTrue(p.id.startsWith(NotificationPolicy.ID_PREFIX), "${c.name}: ${p.id} has the np- prefix")
                val day = p.fireAt.substring(0, 10)
                perDay[day] = (perDay[day] ?: 0) + 1
                val minuteOfDay = p.fireAt.substring(11, 13).toInt() * 60 + p.fireAt.substring(14, 16).toInt()
                assertFalse(NotificationPolicy.inQuietHours(minuteOfDay), "${c.name}: ${p.id} at ${p.fireAt} is in quiet hours")
                if (p.id.startsWith("np-study-")) studyPerDay[day] = (studyPerDay[day] ?: 0) + 1
            }
            for ((day, n) in perDay) assertTrue(n <= NotificationPolicy.DAILY_CAP, "${c.name} $day has $n (cap ${NotificationPolicy.DAILY_CAP})")
            for ((day, n) in studyPerDay) assertEquals(1, n, "${c.name} $day: one study slot")
        }
    }

    @Test
    fun `the constants are the references`() {
        assertEquals(2, NotificationPolicy.DAILY_CAP)
        assertEquals(21 * 60 + 30, NotificationPolicy.QUIET_START)
        assertEquals(8 * 60, NotificationPolicy.QUIET_END)
        assertEquals(18 * 60, NotificationPolicy.DEFAULT_STUDY_MINUTE)
        assertEquals(3, NotificationPolicy.STREAK_MIN)
        assertEquals(21 * 60, NotificationPolicy.clampStudyMinute(500 * 3))
        assertEquals(8 * 60, NotificationPolicy.clampStudyMinute(0))
        assertEquals(2, NotificationPolicy.practiceMinutes(1))
        assertEquals(3, NotificationPolicy.practiceMinutes(5))
        assertEquals(20, NotificationPolicy.practiceMinutes(40))
    }

    @Test
    fun `the study slot keeps one candidate by rank`() {
        // Tomorrow's rehearsal beats an open streak beats practice; assert the winner of each pairing directly.
        val base = cases().first { it.name == "streak of 5 open today fires at 18:00 today" }.input
        val rehearsal = NotificationPolicy.RehearsalState("r1", "interview", "2026-12-03", false, false)
        val withAll = base.copy(
            prefs = base.prefs.copy(rehearsal = true),
            state = base.state.copy(dueReviewCount = 4, rehearsals = listOf(rehearsal)),
        )
        assertEquals(NotificationPolicy.Type.REHEARSAL, NotificationPolicy.plan(withAll).first().type)
        val streakAndPractice = base.copy(state = base.state.copy(dueReviewCount = 4))
        assertEquals(NotificationPolicy.Type.STREAK, NotificationPolicy.plan(streakAndPractice).first().type)
        val practiceOnly = streakAndPractice.copy(prefs = streakAndPractice.prefs.copy(streak = false))
        assertEquals(NotificationPolicy.Type.PRACTICE, NotificationPolicy.plan(practiceOnly).first().type)
    }

    @Test
    fun `the cap keeps hearts and the study slot when a third lands on the day`() {
        // Monday 10:00 recap + the study slot + a hearts refill the same day: three candidates, two kept.
        val base = cases().first { it.name == "streak of 5 open today fires at 18:00 today" }.input
        val monday = instant("2026-12-07T05:00:00Z")
        val input = base.copy(
            nowMillis = monday,
            prefs = base.prefs.copy(recap = true, hearts = true),
            state = base.state.copy(lastActiveDay = "2026-12-06", hearts = 0, heartsRefillAtMillis = instant("2026-12-07T14:00:00Z")),
        )
        val planned = NotificationPolicy.plan(input).filter { it.fireAt.startsWith("2026-12-07") }
        assertEquals(2, planned.size)
        assertTrue(planned.any { it.type == NotificationPolicy.Type.HEARTS })
        assertTrue(planned.any { it.type == NotificationPolicy.Type.STREAK })
        assertTrue(planned.none { it.type == NotificationPolicy.Type.RECAP })
    }

    @Test
    fun `fireAtMillis is the local wall time in the zone`() {
        val p = NotificationPolicy.PlannedNotification("np-study-2026-12-02", NotificationPolicy.Type.STREAK, "2026-12-02T18:00", "k", "k", emptyMap(), "today")
        assertEquals(instant("2026-12-02T17:00:00Z"), p.fireAtMillis(ZoneId.of("Europe/Paris")))
        assertEquals(instant("2026-12-03T02:00:00Z"), p.fireAtMillis(ZoneId.of("America/Los_Angeles")))
        assertEquals(instant("2026-12-02T12:30:00Z"), p.fireAtMillis(ZoneId.of("Asia/Kolkata")))
    }

    @Test
    fun `calendar arithmetic across months and leap years`() {
        assertEquals("2027-01-01", NotificationPolicy.addDays("2026-12-31", 1))
        assertEquals("2028-02-29", NotificationPolicy.addDays("2028-02-28", 1))
        assertEquals("2027-02-28", NotificationPolicy.addDays("2027-03-01", -1))
        assertEquals(7, NotificationPolicy.daysBetween("2026-12-02", "2026-12-09"))
        assertEquals(1, NotificationPolicy.weekdayOf("2026-12-07")) // a Monday
        assertEquals(0, NotificationPolicy.weekdayOf("2026-12-06")) // a Sunday
    }

    // ---- tapDestination() ----

    @Test
    fun `every tap case matches the reference`() {
        val list = fixture("notification-tap-cases")["cases"]!!.jsonArray
        assertTrue(list.size >= 20)
        for (e in list) {
            val c = e.jsonObject
            val name = c["name"]!!.jsonPrimitive.content
            val data = c["data"]!!.jsonObject
            fun str(k: String) = (data[k] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
            val got = NotificationPolicy.tapDestination(str("type"), str("kind"), str("id"), NotificationPolicy.Build.fromWire(c["build"]!!.jsonPrimitive.content))
            val want = (c["destination"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
            assertEquals(want, got, name)
        }
    }

    // ---- copy ----

    private fun copyTable(): NotificationCopy {
        val text = NotificationPolicyTest::class.java.getResourceAsStream("/notification-copy.json")!!.use { it.readBytes().toString(Charsets.UTF_8) }
        return NotificationCopy.parse(text)!!
    }

    @Test
    fun `every planned key resolves in every language with no slot left`() {
        val table = copyTable()
        var resolved = 0
        for (c in cases()) for (p in NotificationPolicy.plan(c.input)) for (language in listOf("en", "fr", "es")) {
            val title = table.title(p, language) ?: error("no title for ${p.titleKey} $language")
            val body = table.body(p, language) ?: error("no body for ${p.bodyKey} $language")
            assertFalse(title.contains("{"), title)
            assertFalse(body.contains("{"), body)
            resolved++
        }
        assertTrue(resolved > 50)
    }

    @Test
    fun `the shipped copy is the fixture`() {
        // The core resource the app reads at run time and the test fixture are one file.
        val shipped = NotificationCopy.bundled ?: error("the shipped copy resource is missing")
        val fixtureTable = copyTable()
        assertEquals(fixtureTable.allKeys, shipped.allKeys)
        assertTrue(shipped.allKeys.size >= 20)
        for (key in fixtureTable.allKeys) for (language in listOf("en", "fr", "es")) {
            assertEquals(fixtureTable.text(key, emptyMap(), language), shipped.text(key, emptyMap(), language), key)
        }
    }

    @Test
    fun `copy fills the known slots`() {
        val table = copyTable()
        assertEquals("Your interview is in 5 days. Want 5 minutes of practice?", table.text("rehearsal.body.days", mapOf("kind" to "interview", "days" to "5"), "en"))
        assertEquals("Ton entretien est dans 5 jours. Envie de 5 minutes d'entraînement ?", table.text("rehearsal.body.days", mapOf("kind" to "interview", "days" to "5"), "fr"))
        assertEquals("Your 40-day streak", table.text("streak.title", mapOf("streak" to "40"), "en"))
        assertEquals("A friend is cheering you on", table.text("friends.nudge.title", emptyMap(), "en"))
        assertNull(table.text("no.such.key", emptyMap(), "en"))
    }

    @Test
    fun `copy language follows the device language`() {
        assertEquals("fr", NotificationCopy.language("fr"))
        assertEquals("fr", NotificationCopy.language("fr-FR"))
        assertEquals("es", NotificationCopy.language("es"))
        assertEquals("en", NotificationCopy.language("de"))
        assertEquals("en", NotificationCopy.language(null))
    }

    /** The lock-screen rules from the fixture's own `rules`: length, no `!`, no countdown or guilt words, no emoji, no banned params. */
    @Test
    fun `copy obeys its own lock screen rules`() {
        val doc = fixture("notification-copy")
        val rules = doc["rules"]!!.jsonObject
        val maxTitle = rules["maxTitleLength"]!!.jsonPrimitive.int
        val maxBody = rules["maxBodyLength"]!!.jsonPrimitive.int
        val forbiddenChars = rules["forbiddenCharacters"]!!.jsonArray.map { it.jsonPrimitive.content }
        val forbiddenWords = rules["forbiddenWords"]!!.jsonObject.mapValues { (_, v) -> v.jsonArray.map { it.jsonPrimitive.content } }
        val banned = rules["bannedParams"]!!.jsonArray.map { it.jsonPrimitive.content }
        val keys = doc["keys"]!!.jsonObject
        assertTrue(keys.isNotEmpty())
        for ((key, entryElement) in keys) {
            val entry = entryElement.jsonObject
            for (p in (entry["params"] as? JsonArray ?: JsonArray(emptyList()))) assertFalse(banned.contains(p.jsonPrimitive.content), "$key {${p.jsonPrimitive.content}}")
            for (language in listOf("en", "fr", "es")) {
                val text = entry[language]!!.jsonPrimitive.content
                assertTrue(text.codePointCount(0, text.length) <= (if (key.endsWith(".title")) maxTitle else maxBody), "$key $language is too long")
                for (ch in forbiddenChars) assertFalse(text.contains(ch), "$key $language has $ch")
                // Whole words only, like the reference's lint: not preceded or followed by a letter.
                for (word in forbiddenWords[language] ?: emptyList()) {
                    val regex = Regex("(^|[^\\p{L}])${Regex.escape(word)}([^\\p{L}]|$)", RegexOption.IGNORE_CASE)
                    assertNull(regex.find(text), "$key $language says \"$word\"")
                }
                text.codePoints().forEach { cp ->
                    assertFalse(Character.getType(cp) == Character.OTHER_SYMBOL.toInt() && cp >= 0x1F000, "$key $language has an emoji")
                    assertFalse(cp in 0x2600..0x27BF, "$key $language has a symbol that renders as an emoji")
                }
            }
        }
    }

    @Test
    fun `no old identifiers are planned`() {
        for (c in cases()) for (p in NotificationPolicy.plan(c.input)) {
            assertFalse(NotificationPolicy.LEGACY_IDS.contains(p.id), p.id)
        }
    }
}
