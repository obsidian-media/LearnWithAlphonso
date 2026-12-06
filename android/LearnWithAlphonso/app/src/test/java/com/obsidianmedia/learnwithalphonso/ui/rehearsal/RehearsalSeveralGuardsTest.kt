package com.obsidianmedia.learnwithalphonso.ui.rehearsal

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * The screens are Compose, which the JVM tests do not run, so these read the source (comments stripped, so a comment can never
 * satisfy or break a check) for the properties of "several at once" and the discoverability fixes. The behaviour itself is
 * tested in core (selection, Pro state, loader merge, phrasebook snapshots); these pin that the screens USE it.
 *
 * Rehearsals moved from Learn to Practice with the Learn tab "Option A" redesign: the always-on loading is RehearsalSideState
 * (ui/learn/LearnSideState.kt), the rows are PracticePlanSection (ui/practice/PracticePlanSection.kt).
 */
class RehearsalSeveralGuardsTest {
    private val root = File("src/main/java/com/obsidianmedia/learnwithalphonso/ui")
    private fun read(path: String) = strip(File(root, path).readText().replace("\r\n", "\n"))

    /** Block and line comments removed (a `//` inside a string literal is not a comment: it must follow whitespace or a line start). */
    internal fun strip(src: String): String = src.replace(Regex("(?s)/\\*.*?\\*/"), "").replace(Regex("(?m)(^|\\s)//.*$"), "$1")

    internal fun problems(side: String, plan: String, screens: String, call: String = ""): List<String> {
        val out = mutableListOf<String>()
        if (!side.contains("shouldRetryOnResume()") || !side.contains("RehearsalEntryLoader")) out += "the tab host does not retry a failed rehearsals read on resume"
        if (!side.contains("RehearsalEntryLoader.merge(")) out += "a failed re-read can clear the row that was showing"
        if (!plan.contains("goingChip(")) out += "the rehearsal row has no going chip"
        if (!plan.contains("onOpenRehearsal(\"outcome:\${p.rehearsalId}\")")) out += "the follow-up row does not name its rehearsal"
        val list = screens.substringAfter("fun RehearsalList(").substringBefore("fun RehearsalLimitSheet(")
        if (Regex("\\.sorted|sortedBy|sortedWith|sortedDescending|\\.reversed\\(").containsMatchIn(list)) out += "the list sorts rehearsals itself (the server owns the order)"
        if (!list.contains("key(entry.rehearsal.id)")) out += "the list cards are not keyed by rehearsal id"
        if (!list.contains("description = RehearsalCopy.followUpLabel(")) out += "an overdue card's button does not name its rehearsal for TalkBack"
        val sheets = screens.substringAfter("fun RehearsalLimitSheet(")
        if (Regex("\\b3 rehearsals\\b|== 3\\b|>= 3\\b").containsMatchIn(list + sheets.substringBefore("fun entryOpensPaywall"))) out += "a screen hard-codes the cap of 3"
        if (!screens.contains("c.addTapped(pro) == AddGate.ALLOWED")) out += "the Add row does not go through the add gate"
        if (!screens.contains("RehearsalCapSheet(ui.state?.maxActivePro")) out += "the cap sheet does not take the server's number"
        if (!screens.contains("RehearsalSelection.resolve(")) out += "the selected rehearsal is not resolved once and stored"
        if (!screens.contains("phraseStore.replaceAll(")) out += "the offline phrasebook is not kept per rehearsal"
        if (!plan.contains("MoreRehearsalsLink(") || !plan.contains("pinnedMore")) out += "Practice's rehearsal section has no +N more link"
        // Pro is read from the reactive store state with a known flag, never as a plain read that is false while it loads.
        for ((name, src) in listOf("LearnSideState" to side, "PracticePlanSection" to plan, "RehearsalScreens" to screens, "RehearsalCall" to call)) {
            if (src.isNotEmpty() && src.contains("entitlements.isPro")) out += "$name reads entitlements.isPro directly (false while the store loads)"
        }
        if (!screens.contains("ProState.of(entitlement.known, entitlement.isPro)")) out += "the rehearsal screens do not carry the known flag"
        if (!plan.contains("ProState.of(entitlement.known, entitlement.isPro)")) out += "Practice's rehearsal section does not carry the known flag"
        return out
    }

    private fun current() = problems(read("learn/LearnSideState.kt"), read("practice/PracticePlanSection.kt"), read("rehearsal/RehearsalScreens.kt"), read("rehearsal/RehearsalCall.kt"))

    @Test fun `several at once and the discoverability fixes keep their properties`() {
        assertEquals(emptyList<String>(), current())
    }

    @Test fun `a comment cannot satisfy a check`() {
        assertEquals("val a = 1\n\n", strip("val a = 1\n// RehearsalEntryLoader.merge(a, b)\n"))
        assertEquals("val u = \"https://x\"", strip("val u = \"https://x\""))
        assertEquals("a  b", strip("a /* goingChip( */ b"))
    }

    @Test fun `each property goes red when its fix is removed`() {
        val side = read("learn/LearnSideState.kt")
        val plan = read("practice/PracticePlanSection.kt")
        val screens = read("rehearsal/RehearsalScreens.kt")
        val call = read("rehearsal/RehearsalCall.kt")
        fun one(d: String = side, p: String = plan, s: String = screens, k: String = call) = problems(d, p, s, k).size
        assertEquals(1, one(d = side.replace("shouldRetryOnResume()", "neverRetry()")))
        assertEquals(1, one(d = side.replace("RehearsalEntryLoader.merge(", "Unit.let(")))
        assertEquals(1, one(p = plan.replace("goingChip(", "noChip(")))
        assertEquals(1, one(s = screens.replace("state.actives.forEach {", "state.actives.sortedBy { it.rehearsal.id }.forEach {")))
        assertEquals(1, one(s = screens.replace("c.addTapped(pro) == AddGate.ALLOWED", "true")))
        assertEquals(1, one(s = screens.replace("RehearsalCapSheet(ui.state?.maxActivePro", "RehearsalCapSheet(3")))
        assertEquals(1, one(s = screens.replace("RehearsalSelection.resolve(", "Unit.let(")))
        assertEquals(1, one(s = screens.replace("phraseStore.replaceAll(", "Unit.let(")))
        assertEquals(1, one(s = screens.replace("description = RehearsalCopy.followUpLabel(", "description = (")))
        assertEquals(1, one(p = plan.replace("MoreRehearsalsLink(", "Unit(")))
        assertEquals(1, one(k = call + "\nval x = container.entitlements.isPro"))
        assertEquals(1, one(d = side + "\nval x = container.entitlements.isPro"))
        assertEquals(1, one(p = plan + "\nval x = container.entitlements.isPro"))
    }
}
