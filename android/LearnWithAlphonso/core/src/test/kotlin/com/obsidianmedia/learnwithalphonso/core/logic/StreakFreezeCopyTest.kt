package com.obsidianmedia.learnwithalphonso.core.logic

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/** Every string and case comes from the shared fixture, never from a copy typed here, so a drift fails. */
class StreakFreezeCopyTest {
    private fun resource(name: String): String = StreakFreezeCopyTest::class.java.getResource(name)!!.readText()
    private val fixture: JsonObject = ContentJson.json.parseToJsonElement(resource("/streak-freeze-copy.json")).jsonObject
    private fun str(key: String) = fixture.getValue(key).jsonPrimitive.content
    private fun cases(key: String): JsonArray = fixture.getValue(key).jsonArray

    @Test
    fun `the sheet and card strings are the fixture's`() {
        assertEquals(str("sheetTitle"), StreakFreezeCopy.SHEET_TITLE)
        assertEquals(str("sheetSubtitle"), StreakFreezeCopy.SHEET_SUBTITLE)
        assertEquals(str("sheetDone"), StreakFreezeCopy.SHEET_DONE)
        assertEquals(str("savedKicker"), StreakFreezeCopy.SAVED_KICKER)
        assertEquals(str("savedTitle"), StreakFreezeCopy.SAVED_TITLE)
        assertEquals(str("savedDone"), StreakFreezeCopy.SAVED_DONE)
    }

    @Test
    fun `the four facts are the fixture's, in order`() {
        val facts = fixture.getValue("facts").jsonArray
        assertEquals(4, facts.size)
        assertEquals(facts.size, StreakFreezeCopy.FACTS.size)
        facts.forEachIndexed { i, f ->
            assertEquals(f.jsonObject.getValue("title").jsonPrimitive.content, StreakFreezeCopy.FACTS[i].title)
            assertEquals(f.jsonObject.getValue("body").jsonPrimitive.content, StreakFreezeCopy.FACTS[i].body)
        }
    }

    @Test
    fun `the count text follows the fixture cases`() {
        assertTrue(cases("countCases").isNotEmpty())
        for (c in cases("countCases")) {
            assertEquals(c.jsonObject.getValue("text").jsonPrimitive.content, StreakFreezeCopy.countText(c.jsonObject.getValue("freezes").jsonPrimitive.int))
        }
    }

    @Test
    fun `the zero-freezes line follows the fixture cases`() {
        assertTrue(cases("zeroLineCases").isNotEmpty())
        for (c in cases("zeroLineCases")) {
            assertEquals(c.jsonObject.getValue("line").jsonPrimitive.content, StreakFreezeCopy.zeroFreezesLine(c.jsonObject.getValue("streak").jsonPrimitive.int))
        }
    }

    @Test
    fun `the saved body follows the fixture cases`() {
        assertTrue(cases("savedBodyCases").isNotEmpty())
        for (c in cases("savedBodyCases")) {
            val o = c.jsonObject
            assertEquals(
                o.getValue("body").jsonPrimitive.content,
                StreakFreezeCopy.savedBody(o.getValue("savedToday").jsonPrimitive.boolean, o.getValue("streak").jsonPrimitive.int, o.getValue("freezes").jsonPrimitive.int),
            )
        }
    }

    @Test
    fun `the next milestone is the next multiple of ten above the streak`() {
        assertEquals(10, StreakFreezeCopy.nextMilestone(0))
        assertEquals(10, StreakFreezeCopy.nextMilestone(9))
        assertEquals(20, StreakFreezeCopy.nextMilestone(10))
        assertEquals(110, StreakFreezeCopy.nextMilestone(100))
    }

    @Test
    fun `the saved card shows for a day not yet seen and never for none`() {
        assertTrue(StreakFreezeCopy.shouldShowSaved("2026-12-01", null))
        assertTrue(StreakFreezeCopy.shouldShowSaved("2026-12-02", "2026-12-01"))
        assertFalse(StreakFreezeCopy.shouldShowSaved("2026-12-01", "2026-12-01"))
        assertFalse(StreakFreezeCopy.shouldShowSaved(null, null))
        assertFalse(StreakFreezeCopy.shouldShowSaved(null, "2026-12-01"))
    }
}
