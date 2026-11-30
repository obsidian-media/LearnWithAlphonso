package com.obsidianmedia.learnwithalphonso.ui.learn

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** TalkBack: the journey sections carry their reviewed label (the web's aria-label), and Learn never talks to /api/journey itself. */
class JourneyLearnSourceGuardsTest {
    private val dir = "src/main/java/com/obsidianmedia/learnwithalphonso/ui/learn/"

    @Test
    fun `the card, the offer and the strip carry their label as the section's content description`() {
        val src = File(dir + "JourneyLearn.kt").readText()
        assertTrue("is JourneyCardModel.Active -> DsCard(Modifier.semantics { contentDescription = model.label }" in src)
        assertTrue("is JourneyCardModel.Offer -> DsCard(Modifier.semantics { contentDescription = model.label }" in src)
        assertTrue("Modifier.fillMaxWidth().semantics { contentDescription = model.title }" in src)
    }

    @Test
    fun `Learn reaches the journey API only through the switch-gated loader`() {
        val src = File(dir + "LearnScreen.kt").readText() + File(dir + "JourneyLearn.kt").readText()
        assertEquals(0, Regex("""JourneyClient|journeyClient""").findAll(src).count())
        assertTrue("container.journeyLearnLoader.load(" in src)
    }
}
