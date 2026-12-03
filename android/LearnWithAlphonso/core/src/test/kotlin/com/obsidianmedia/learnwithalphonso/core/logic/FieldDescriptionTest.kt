package com.obsidianmedia.learnwithalphonso.core.logic

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

class FieldDescriptionTest {
    @Test
    fun `an empty field reads only its name`() {
        assertEquals("Your answer", FieldDescription.describe("Your answer", ""))
    }

    @Test
    fun `a typed field reads its name and what was typed, so the text is not hidden from TalkBack`() {
        assertEquals("Your answer, bonjour", FieldDescription.describe("Your answer", "bonjour"))
        assertEquals("Message Hector, hola, que tal", FieldDescription.describe("Message Hector", "hola, que tal"))
    }
}
