package com.obsidianmedia.learnwithalphonso.core.logic

import com.obsidianmedia.learnwithalphonso.core.content.ContentJson
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/** Every string comes from the shared fixture, never from a copy typed here, so a drift fails. */
class LessonLeaveCopyTest {
    private val fixture: JsonObject = ContentJson.json.parseToJsonElement(
        LessonLeaveCopyTest::class.java.getResource("/lesson-leave-copy.json")!!.readText(),
    ).jsonObject

    private fun confirmation(key: String): LessonLeaveCopy.Confirmation {
        val o = fixture.getValue(key).jsonObject
        fun s(k: String) = o.getValue(k).jsonPrimitive.content
        return LessonLeaveCopy.Confirmation(s("title"), s("body"), s("stay"), s("leave"))
    }

    @Test
    fun `the lesson and placement words are the fixture's`() {
        assertEquals(confirmation("lessonLeave"), LessonLeaveCopy.LESSON)
        assertEquals(confirmation("placementLeave"), LessonLeaveCopy.PLACEMENT)
    }

    @Test
    fun `the out-of-hearts Not now is the fixture's`() {
        assertEquals(fixture.getValue("outOfHeartsNotNow").jsonPrimitive.content, LessonLeaveCopy.OUT_OF_HEARTS_NOT_NOW)
    }

    @Test
    fun `only an answered run needs the question`() {
        assertFalse(LessonLeaveCopy.needsConfirmation(0))
        assertTrue(LessonLeaveCopy.needsConfirmation(1))
    }
}
