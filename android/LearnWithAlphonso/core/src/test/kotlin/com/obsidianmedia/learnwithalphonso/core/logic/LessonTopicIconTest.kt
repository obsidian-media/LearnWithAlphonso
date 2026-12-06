package com.obsidianmedia.learnwithalphonso.core.logic

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import java.io.File

class LessonTopicIconTest {
    @Test
    fun `known lessons get their topic`() {
        assertEquals("hot_beverage", LessonTopicIcon.slugForTitle("Morning Habits"))
        assertEquals("briefcase", LessonTopicIcon.slugForTitle("At Work"))
        assertEquals("headphone", LessonTopicIcon.slugForTitle("Free Time"))
        assertEquals("star", LessonTopicIcon.slugForTitle("Evening & Sleep"))
        assertEquals("waving_hand", LessonTopicIcon.slugForTitle("Saying Hello"))
        assertEquals("hot_beverage", LessonTopicIcon.slugForTitle("At a Café"))
        assertEquals("compass", LessonTopicIcon.slugForTitle("Asking for Directions"))
        assertEquals("airplane", LessonTopicIcon.slugForTitle("Travel Trouble"))
        assertEquals("stethoscope", LessonTopicIcon.slugForTitle("Body & Health 3"))
        assertEquals("studio_microphone", LessonTopicIcon.slugForTitle("Speaking: Everyday Phrases 2"))
        assertEquals("headphone", LessonTopicIcon.slugForTitle("Listening: Everyday Sentences 1"))
    }

    @Test
    fun `unknown titles fall back to books`() {
        assertEquals("books", LessonTopicIcon.slugForTitle("Animals 4"))
        assertEquals("books", LessonTopicIcon.slugForTitle(""))
    }

    @Test
    fun `matching is case-insensitive`() {
        assertEquals("briefcase", LessonTopicIcon.slugForTitle("AT WORK"))
    }

    @Test
    fun `the asset path is namespaced`() {
        assertEquals("icons3d/briefcase.png", LessonTopicIcon.assetPath(LessonTopicIcon.slugForTitle("At Work")))
    }

    @Test
    fun `every slug has its picture in the bundled icon set`() {
        // Gradle runs a module's tests with the module directory as the working directory.
        val dir = File("../app/src/main/assets/icons3d").takeIf { it.isDirectory } ?: File("android/LearnWithAlphonso/app/src/main/assets/icons3d")
        assertTrue(dir.isDirectory, "icons3d asset folder not found from ${File(".").absolutePath}")
        for (slug in LessonTopicIcon.allSlugs) {
            assertTrue(File(dir, "$slug.png").isFile, "$slug.png is not in the bundled 3D icon set")
        }
    }
}
