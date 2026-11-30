package com.obsidianmedia.learnwithalphonso.core.journey

import com.obsidianmedia.learnwithalphonso.core.voice.VoiceCatalog
import com.obsidianmedia.learnwithalphonso.core.voice.VoiceCharacter
import com.obsidianmedia.learnwithalphonso.core.voice.VoicePrefs
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/** The twin of the "journeyVoice" block of src/lib/journey-voice.test.ts. */
class JourneyVoiceTest {
    private val spain = "aura-2-alvaro-es"

    private fun prefs(character: VoiceCharacter, course: String, id: String) = VoicePrefs(mapOf(character to mapOf(course to id)))

    @Test fun anExplicitAllowedChoiceAlwaysWins() {
        assertEquals("aura-2-javier-es", JourneyVoice.of(prefs(VoiceCharacter.Alphonso, "es", "aura-2-javier-es"), VoiceCharacter.Alphonso, "es", spain))
        assertEquals("aura-2-diana-es", JourneyVoice.of(prefs(VoiceCharacter.Alphonso, "es", "aura-2-diana-es"), VoiceCharacter.Alphonso, "es", spain))
    }

    @Test fun noChoiceUsesTheJourneysVoice() {
        assertEquals(spain, JourneyVoice.of(VoicePrefs(), VoiceCharacter.Alphonso, "es", spain))
    }

    @Test fun aMissingOrUnknownJourneyVoiceFallsBackToTheLearnersOwnVoiceNeverNothing() {
        for (bad in listOf(null, "", "aura-2-nobody-es", "aura-2-agathe-fr")) {
            assertEquals(VoiceCatalog.defaultVoice(VoiceCharacter.Alphonso, "es"), JourneyVoice.of(VoicePrefs(), VoiceCharacter.Alphonso, "es", bad), "default=$bad")
        }
        assertEquals("aura-2-agathe-fr", JourneyVoice.of(prefs(VoiceCharacter.Alphonso, "fr", "aura-2-agathe-fr"), VoiceCharacter.Alphonso, "fr", null))
    }

    @Test fun aChoiceForAnotherCourseOrACharacterIsNotUsed() {
        // A French pick says nothing about a Spain journey; Hector's pick says nothing about Alphonso.
        assertEquals(spain, JourneyVoice.of(prefs(VoiceCharacter.Alphonso, "fr", "aura-2-agathe-fr"), VoiceCharacter.Alphonso, "es", spain))
        assertEquals(spain, JourneyVoice.of(prefs(VoiceCharacter.Hector, "es", "aura-2-diana-es"), VoiceCharacter.Alphonso, "es", spain))
    }

    @Test fun hectorKeepsHectorsVoiceTheJourneyVoiceIsNeverAppliedToTheProCharacter() {
        val other = "aura-2-agustina-es"
        assertNotEquals(VoiceCatalog.defaultVoice(VoiceCharacter.Hector, "es"), other)
        assertEquals(VoiceCatalog.defaultVoice(VoiceCharacter.Hector, "es"), JourneyVoice.of(VoicePrefs(), VoiceCharacter.Hector, "es", other))
    }

    @Test fun theSpainJourneyAsksForASpainVoiceAndNoQuebecVoiceExists() {
        assertEquals("Spain", VoiceCatalog.find(spain)?.accent)
        val french = VoiceCatalog.voicesFor("fr")
        assertTrue(french.isNotEmpty())
        assertTrue(french.all { it.accent == "French" })
    }
}
