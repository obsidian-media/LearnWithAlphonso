package com.obsidianmedia.learnwithalphonso.ui.rehearsal

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * The screens are Compose, which the JVM tests do not run, so these read the source for the properties of "several at once"
 * and the two Learn discoverability fixes. Each is a property that, removed, turns exactly one named check red.
 *  - Learn's rail puts the rehearsal card FIRST, and a failed read is retried on resume through the loader;
 *  - the list shows the server's order (no sort of its own) and keys cards by rehearsal id;
 *  - the cap sheet and the free limit sheet take their numbers from the state, never a literal 3;
 *  - the Add tap goes through the controller's gate, so the free learner never meets the cap sheet.
 */
class RehearsalSeveralGuardsTest {
    private val root = File("src/main/java/com/obsidianmedia/learnwithalphonso/ui")
    private fun read(path: String) = File(root, path).readText().replace("\r\n", "\n")

    internal fun problems(learn: String, screens: String, cards: String): List<String> {
        val out = mutableListOf<String>()
        if (!learn.contains("ForYouRail(listOfNotNull(rehearsalItem) + cards)")) out += "the rehearsal card is not first in the For you rail"
        if (!learn.contains("shouldRetryOnResume()") || !learn.contains("RehearsalEntryLoader")) out += "Learn does not retry a failed rehearsals read on resume"
        if (!learn.contains("goingChip(")) out += "the rail card has no going chip"
        val list = screens.substringAfter("fun RehearsalList(").substringBefore("fun RehearsalLimitSheet(")
        if (Regex("\\.sorted|sortedBy|sortedWith|sortedDescending|\\.reversed\\(").containsMatchIn(list)) out += "the list sorts rehearsals itself (the server owns the order)"
        if (!list.contains("key(entry.rehearsal.id)")) out += "the list cards are not keyed by rehearsal id"
        val sheets = screens.substringAfter("fun RehearsalLimitSheet(")
        if (Regex("\\b3 rehearsals\\b|== 3\\b|>= 3\\b").containsMatchIn(list + sheets.substringBefore("fun entryOpensPaywall"))) out += "a screen hard-codes the cap of 3"
        if (!screens.contains("c.addTapped(isPro) == AddGate.ALLOWED")) out += "the Add row does not go through the add gate"
        if (!screens.contains("RehearsalCapSheet(ui.state?.maxActivePro")) out += "the cap sheet does not take the server's number"
        if (!cards.contains("MoreRehearsalsLink(") || !cards.contains("pinnedMore")) out += "Learn's path cards have no +N more link"
        return out
    }

    private fun current() = problems(read("learn/LearnScreen.kt"), read("rehearsal/RehearsalScreens.kt"), read("path/LearnPathCards.kt"))

    @Test fun `several at once and the rail fixes keep their properties`() {
        assertEquals(emptyList<String>(), current())
    }

    @Test fun `each property goes red when its fix is removed`() {
        val learn = read("learn/LearnScreen.kt")
        val screens = read("rehearsal/RehearsalScreens.kt")
        val cards = read("path/LearnPathCards.kt")
        assertEquals(1, problems(learn.replace("ForYouRail(listOfNotNull(rehearsalItem) + cards)", "ForYouRail(cards + listOfNotNull(rehearsalItem))"), screens, cards).size)
        assertEquals(1, problems(learn.replace("shouldRetryOnResume()", "neverRetry()"), screens, cards).size)
        assertEquals(1, problems(learn, screens.replace("state.actives.forEach {", "state.actives.sortedBy { it.rehearsal.id }.forEach {"), cards).size)
        assertEquals(1, problems(learn, screens.replace("c.addTapped(isPro) == AddGate.ALLOWED", "true"), cards).size)
        assertEquals(1, problems(learn, screens.replace("RehearsalCapSheet(ui.state?.maxActivePro", "RehearsalCapSheet(3"), cards).size)
        assertEquals(1, problems(learn, screens, cards.replace("MoreRehearsalsLink(", "Unit(")).size)
    }
}
