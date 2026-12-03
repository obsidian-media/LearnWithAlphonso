package com.obsidianmedia.learnwithalphonso.ui

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * The five labelled switches have an accessible name exactly once, and "Lesson not found" has a Back that calls onExit.
 * Compose is not run on the JVM, so these read the source; each has a detects_* test that mutates the source to prove red.
 *  - Journey share, Analytics, Avatar: the switch carries the contentDescription (their rows do not merge).
 *  - Buddy, Duels: the row merges descendants and holds the label Text, so the switch must NOT repeat it (TalkBack read it twice).
 */
class AccessibleNamesSourceGuardsTest {
    private val base = File("src/main/java/com/obsidianmedia/learnwithalphonso/ui")
    private fun read(p: String) = File(base, p).readText().replace("\r\n", "\n")

    private fun switchLine(src: String) = src.lineSequence().firstOrNull { it.contains("DsSwitch(") && !it.contains("fun DsSwitch") }.orEmpty()

    fun namedOnSwitch(src: String, who: String): List<String> =
        if (!switchLine(src).contains("contentDescription = ")) listOf("$who: the switch has no accessible name") else emptyList()

    fun namedByMergedRow(src: String, who: String): List<String> {
        val out = mutableListOf<String>()
        if (switchLine(src).contains("contentDescription")) out += "$who: the switch repeats the merged row's label (read twice)"
        if (!src.contains("mergeDescendants = true")) out += "$who: the row no longer merges, so the switch has no name"
        return out
    }

    fun lessonNotFoundProblems(src: String): List<String> {
        val block = src.substringAfter("Text(\"Lesson not found\"", "").substringBefore("return")
        return if (!block.contains("AlphonsoSecondaryButton(\"Back\", onClick = onExit)")) listOf("Lesson not found has no Back that calls onExit") else emptyList()
    }

    @Test fun journey_share_switch_is_named() = assertEquals(emptyList<String>(), namedOnSwitch(read("journey/JourneyShareSheet.kt"), "share"))
    @Test fun analytics_switch_is_named() = assertEquals(emptyList<String>(), namedOnSwitch(read("settings/AnalyticsSection.kt"), "analytics"))
    @Test fun avatar_switch_is_named() = assertEquals(emptyList<String>(), namedOnSwitch(read("settings/AvatarSection.kt"), "avatar"))
    @Test fun buddy_switch_is_named_once() = assertEquals(emptyList<String>(), namedByMergedRow(read("friends/BuddySection.kt"), "buddy"))
    @Test fun duels_switch_is_named_once() = assertEquals(emptyList<String>(), namedByMergedRow(read("friends/DuelsScreen.kt"), "duels"))
    @Test fun lesson_not_found_has_back() = assertEquals(emptyList<String>(), lessonNotFoundProblems(read("lesson/LessonScreen.kt")))

    @Test fun detects_unnamed_switch() =
        assertEquals(1, namedOnSwitch(read("settings/AvatarSection.kt").replace(", modifier = Modifier.semantics { contentDescription = TITLE }", ""), "avatar").size)
    @Test fun detects_doubled_label() =
        assertEquals(1, namedByMergedRow(read("friends/BuddySection.kt").replace("DsSwitch(ageConfirmed, { ageConfirmed = it })", "DsSwitch(ageConfirmed, { ageConfirmed = it }, modifier = Modifier.semantics { contentDescription = \"x\" })"), "buddy").size)
    @Test fun detects_missing_back() =
        assertEquals(1, lessonNotFoundProblems(read("lesson/LessonScreen.kt").replace("AlphonsoSecondaryButton(\"Back\", onClick = onExit)", "Text(\"\")")).size)
}
