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

    // Any way of taking "the first" of a list without naming it: first(), first { }, firstOrNull(), [0], take(1), minBy, last.
    private val firstPicks = Regex("""\.(firstOrNull|singleOrNull|lastOrNull)\s*\(\s*\)|\.(first|single|last|minBy|minByOrNull|maxBy|maxByOrNull|elementAt)\s*[({]|\[0\]|\.take\(1\)|\.getOrNull\(0\)""")

    private fun picks(f: File, onlyJourneyLines: Boolean): List<String> =
        code(read(f)).lines().filter { !onlyJourneyLines || it.contains("journey", ignoreCase = true) }.flatMap { line -> firstPicks.findAll(line).map { "${f.name}: ${it.value}" }.toList() }

    private fun firstOfAnything(): List<String> =
        (journeyUi + journeyCore.filter { it.name == "JourneyController.kt" || it.name == "JourneyText.kt" || it.name == "JourneyListSection.kt" || it.name == "JourneyVoice.kt" }).flatMap { picks(it, false) } +
            // The shared rehearsal files have their own firsts; only the lines that touch a journey are held to the rule.
            listOf(File(ui, "rehearsal/RehearsalScreens.kt"), File(ui, "rehearsal/RehearsalCall.kt"), File(core, "rehearsal/RehearsalController.kt"), File(core, "rehearsal/RehearsalEntryLoader.kt")).flatMap { picks(it, true) }

    @Test fun `no journey screen picks the first of anything`() {
        assertEquals(emptyList<String>(), firstOfAnything())
    }

    private fun clockProblems(): List<String> = journeyUi.flatMap { f ->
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
        // Only the two rehearsal feeders (the Rehearse controller and Learn's entry loader), and the client that sends it, know ?v=4.
        val askers = File("src/main").walkTopDown().plus(core.walkTopDown()).filter { it.extension == "kt" && read(it).contains("stateWithJourneys") }.map { it.name }.toSortedSet()
        if (askers != sortedSetOf("RehearsalClient.kt", "RehearsalController.kt", "RehearsalEntryLoader.kt")) out += "stateWithJourneys is used in $askers"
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
