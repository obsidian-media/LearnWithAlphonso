package com.obsidianmedia.learnwithalphonso.ui.learn

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * TalkBack: the journey sections carry their reviewed label (the web's aria-label), and the app never talks to /api/journey
 * from a screen itself. The journey strip and card moved from Learn to Practice (Learn tab "Option A"): the read is the
 * always-on RehearsalSideState's, the rows are drawn by Practice's section.
 */
class JourneyLearnSourceGuardsTest {
    private val ui = "src/main/java/com/obsidianmedia/learnwithalphonso/ui/"
    private val dir = ui + "learn/"

    @Test
    fun `the card, the offer and the strip carry their label as the section's content description`() {
        val src = File(dir + "JourneyLearn.kt").readText()
        assertTrue("is JourneyCardModel.Active -> DsCard(Modifier.semantics { contentDescription = model.label }" in src)
        assertTrue("is JourneyCardModel.Offer -> DsCard(Modifier.semantics { contentDescription = model.label }" in src)
        assertTrue("Modifier.fillMaxWidth().semantics { contentDescription = model.title }" in src)
    }

    @Test
    fun `the journey API is reached only through the switch-gated loader`() {
        val src = File(dir + "LearnSideState.kt").readText() + File(dir + "JourneyLearn.kt").readText() +
            File(dir + "LearnScreen.kt").readText() + File(ui + "practice/PracticePlanSection.kt").readText()
        assertEquals(0, Regex("""JourneyClient|journeyClient""").findAll(src).count())
        assertTrue("container.journeyLearnLoader.load(" in src)
    }

    @Test
    fun `Learn itself no longer draws the journey strip or card`() {
        val learn = File(dir + "LearnScreen.kt").readText()
        assertEquals(0, Regex("""JourneySituationsStrip|JourneyLearnCard|journeyLearnLoader""").findAll(learn).count())
        val plan = File(ui + "practice/PracticePlanSection.kt").readText()
        assertTrue("JourneySituationsStrip(" in plan && "JourneyLearnCard(" in plan)
    }
}
