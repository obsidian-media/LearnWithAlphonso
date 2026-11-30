package com.obsidianmedia.learnwithalphonso.ui.journey

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * The journey screens are Compose, which the JVM tests do not run, so these read the Kotlin source for the properties a journey must
 * keep (the logic itself is tested in :core, JourneyControllerTest). Each is shown to go red when its fix is removed (see the pull
 * request).
 *  - nothing in the journey screens picks "the first" of anything: a step is found by key, a rehearsal by id;
 *  - no device clock in the plan display: every "days from now" starts at the server's `today` (the pick list, which has no
 *    journey yet, is the one place that reads the day);
 *  - the journeys switch gates everything: the journey screen and the Rehearse screens ask [journeysEnabledOrNull], and only the
 *    rehearsal controller asks for `?v=4`;
 *  - no "Rest day", no urgency words, and the AI label is on every new screen.
 */
class JourneySourceGuardsTest {
    private val ui = File("src/main/java/com/obsidianmedia/learnwithalphonso/ui")
    private val core = File("../core/src/main/kotlin/com/obsidianmedia/learnwithalphonso/core")
    private fun read(f: File) = f.readText().replace("\r\n", "\n")
    private fun code(text: String) = text.replace(Regex("(?s)/\\*.*?\\*/"), "").lines().filterNot { it.trimStart().startsWith("//") || it.trimStart().startsWith("*") }.joinToString("\n")

    private val journeyUi get() = File(ui, "journey").listFiles { f -> f.extension == "kt" }!!.sortedBy { it.name }
    private val journeyCore get() = File(core, "journey").listFiles { f -> f.extension == "kt" }!!.sortedBy { it.name }

    private fun firstOfAnything(): List<String> = (journeyUi + journeyCore.filter { it.name == "JourneyController.kt" || it.name == "JourneyText.kt" || it.name == "JourneyListSection.kt" }).flatMap { f ->
        Regex("""\.(first|firstOrNull|single|singleOrNull)\(\s*\)""").findAll(code(read(f))).map { "${f.name}: ${it.value}" }.toList()
    }

    @Test fun `no journey screen picks the first of anything`() {
        assertEquals(emptyList<String>(), firstOfAnything())
    }

    private fun clockProblems(): List<String> = journeyUi.filter { it.name != "JourneyScreen.kt" }.flatMap { f ->
        Regex("""LocalDate\.now|System\.currentTimeMillis|\bDate\(\)|Instant\.now|Clock\.""").findAll(code(read(f))).map { "${f.name}: ${it.value}" }.toList()
    } + journeyCore.flatMap { f -> Regex("""LocalDate\.now|System\.currentTimeMillis|Instant\.now""").findAll(code(read(f))).map { "${f.name}: ${it.value}" }.toList() }

    @Test fun `the plan display never reads the device clock`() {
        assertEquals(emptyList<String>(), clockProblems())
    }

    private fun gateProblems(): List<String> {
        val out = mutableListOf<String>()
        if (!read(File(ui, "journey/JourneyScreen.kt")).contains("{ container.journeysEnabledOrNull() }")) out += "the journey screen does not ask the journeys switch"
        for (name in listOf("rehearsal/RehearsalScreens.kt", "rehearsal/RehearsalCall.kt")) {
            if (!read(File(ui, name)).contains("{ container.journeysEnabledOrNull() }")) out += "$name builds the rehearsal controller without the journeys switch"
        }
        if (!read(File(core, "journey/JourneyController.kt")).contains("if (enabled() != true)")) out += "the journey controller reads the journey with the switch not a clear true"
        if (!read(File(core, "rehearsal/RehearsalController.kt")).contains("journeysOn() == true")) out += "the rehearsal controller asks for journey rows without a clear true"
        // Only the rehearsal controller (and the client that sends it) knows ?v=4.
        val askers = File("src/main").walkTopDown().plus(core.walkTopDown()).filter { it.extension == "kt" && read(it).contains("stateWithJourneys") }.map { it.name }.toSortedSet()
        if (askers != sortedSetOf("RehearsalClient.kt", "RehearsalController.kt")) out += "stateWithJourneys is used in $askers"
        return out
    }

    @Test fun `the journeys switch gates every journey read and the v4 state`() {
        assertEquals(emptyList<String>(), gateProblems())
    }

    private fun wordsProblems(): List<String> {
        val out = mutableListOf<String>()
        for (f in journeyUi + journeyCore) {
            val text = code(read(f))
            if (Regex("(?i)rest day").containsMatchIn(text)) out += "${f.name} says Rest day"
            if (Regex("(?i)\\b(hurry|last chance|only \\d+ left|expires)\\b").containsMatchIn(text)) out += "${f.name} has urgency words"
        }
        for (name in listOf("JourneyHome.kt", "JourneyPick.kt")) if (!read(File(ui, "journey/$name")).contains("ai_label")) out += "$name has no AI label"
        return out
    }

    @Test fun `the words are calm and the tutor is labelled AI`() {
        assertEquals(emptyList<String>(), wordsProblems())
    }

    @Test fun `a journey step's plan hides Adjust and shows the banner and the footer`() {
        val screens = read(File(ui, "rehearsal/RehearsalScreens.kt"))
        val problems = mutableListOf<String>()
        if (!screens.contains("if (r.journey == null) TextButton(onClick = onAdjust)")) problems += "Adjust is offered on a journey step"
        if (!screens.contains("JourneyBanner(j,")) problems += "no banner on a journey step's plan"
        if (!screens.contains("JourneyBannerFooter()")) problems += "no journey footer"
        assertEquals(emptyList<String>(), problems)
    }
}
