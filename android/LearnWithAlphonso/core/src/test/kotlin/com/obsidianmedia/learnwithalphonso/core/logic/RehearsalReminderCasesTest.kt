package com.obsidianmedia.learnwithalphonso.core.logic

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.time.Instant

/**
 * The reference reminder planner's own cases (tests/fixtures/rehearsal-reminder-cases.json, src/lib/rehearsal-reminder-plan.ts),
 * asked of the policy: the rehearsal reminder is ONE rule, so every case must come out the same through plan(). The
 * policy's rehearsal part is the planner's rules (7 days from today, the nearest event for each day, the rest day not
 * applying to the event day).
 */
class RehearsalReminderCasesTest {
    private fun fixture(name: String): JsonObject {
        val text = RehearsalReminderCasesTest::class.java.getResourceAsStream("/$name.json")!!.use { it.readBytes().toString(Charsets.UTF_8) }
        return Json.parseToJsonElement(text).jsonObject
    }

    private fun str(o: JsonObject, k: String): String? = (o[k] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content

    private fun planFor(input: JsonObject): List<NotificationPolicy.PlannedNotification> {
        val today = str(input, "today")!!
        val rehearsals = input["actives"]!!.jsonArray.map { e ->
            val a = e.jsonObject
            NotificationPolicy.RehearsalState(
                id = str(a, "id") ?: "",
                kind = str(a, "eventKind") ?: "",
                eventDate = str(a, "eventDate"),
                allStagesDone = a["allDone"]?.jsonPrimitive?.boolean ?: false,
                practisedToday = str(a, "lastRunDay") == today,
            )
        }
        val permission = when (str(input, "permission")) {
            "granted" -> NotificationPolicy.Permission.GRANTED
            "denied" -> NotificationPolicy.Permission.DENIED
            else -> NotificationPolicy.Permission.NOT_DETERMINED
        }
        return NotificationPolicy.plan(
            NotificationPolicy.PlanInput(
                nowMillis = Instant.parse("${today}T08:00:00Z").toEpochMilli(),
                timeZone = "UTC",
                prefs = NotificationPrefs(
                    streak = false,
                    practice = false,
                    rehearsal = input["enabled"]?.jsonPrimitive?.boolean ?: false,
                    hearts = false,
                    recap = false,
                    friends = false,
                    studyMinute = 18 * 60,
                ),
                permission = permission,
                state = NotificationPolicy.PlanState(
                    lastActiveDay = null,
                    streak = 0,
                    freezes = 0,
                    hearts = 5,
                    heartsRefillAtMillis = null,
                    isPro = false,
                    dueReviewCount = 0,
                    weakCategory = null,
                    rehearsals = rehearsals,
                    restDay = (input["restDay"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.int,
                ),
            ),
        )
    }

    @Test
    fun `every reminder case comes out of plan the same`() {
        val cases = fixture("rehearsal-reminder-cases")["cases"]!!.jsonArray
        assertTrue(cases.size >= 26, "the fixture has ${cases.size} cases")
        val copy = checkNotNull(RehearsalReminderCopy.bundled) { "the reviewed copy did not load" }
        var withReminders = 0
        for (c in cases) {
            val o = c.jsonObject
            val name = o["name"]!!.jsonPrimitive.content
            val planned = planFor(o["input"]!!.jsonObject)
            val expected = o["expected"]!!.jsonArray
            assertEquals(expected.size, planned.size, "$name: how many")
            if (expected.size > 0) withReminders++
            for ((got, wantElement) in planned.zip(expected)) {
                val want = wantElement.jsonObject
                val moment = want["moment"]!!.jsonPrimitive.content
                val days = want["days"]!!.jsonPrimitive.int
                assertEquals(want["day"]!!.jsonPrimitive.content, got.fireAt.substring(0, 10), name)
                assertEquals("rehearsal:${want["rehearsalId"]!!.jsonPrimitive.content}", got.deepLink, name)
                assertEquals(want["eventKind"]!!.jsonPrimitive.content, got.params["kind"], name)
                assertEquals("rehearsal.body.$moment", got.bodyKey, name)
                assertEquals(if (days >= 2) days.toString() else null, got.params["days"], name)
                // One a day, in the shared study slot, never inside quiet hours.
                assertEquals("18:00", got.fireAt.substring(11), name)
                // Every field of the planned notification, not only the ones the fixture names.
                assertEquals(NotificationPolicy.Type.REHEARSAL, got.type, name)
                assertEquals("np-study-${want["day"]!!.jsonPrimitive.content}", got.id, name)
                assertEquals("rehearsal.title", got.titleKey, name)
                assertEquals(want["rehearsalId"]!!.jsonPrimitive.content, got.rehearsalId, name)
                assertEquals(setOf("kind") + (if (days >= 2) setOf("days") else emptySet()), got.params.keys, name)
                // And the reviewed words for it exist in every language: no empty, no leftover slot, the tutor labelled as an AI.
                for (language in listOf("en", "fr", "es")) {
                    val words = checkNotNull(copy.text(got, language)) { "$name: no words in $language" }
                    assertTrue(words.second.isNotBlank() && !words.second.contains("{") && !words.second.contains("!"), "$name/$language: ${words.second}")
                    if (days >= 2) assertTrue(words.second.contains(days.toString()), "$name/$language: ${words.second}")
                    assertTrue(words.first.contains("IA") || words.first.contains("AI") || words.first.contains("de IA"), "$name/$language: ${words.first}")
                }
            }
        }
        assertTrue(withReminders >= 18, "only $withReminders cases plan anything")
    }
}
