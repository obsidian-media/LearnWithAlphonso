package com.obsidianmedia.learnwithalphonso.core.journey

import com.obsidianmedia.learnwithalphonso.core.voice.VoiceCatalog
import com.obsidianmedia.learnwithalphonso.core.voice.VoiceCharacter
import com.obsidianmedia.learnwithalphonso.core.voice.VoicePrefs

/**
 * The voice that speaks a journey step: the twin of `journeyVoice` in src/lib/journey-voice.ts.
 *
 * Order: the learner's own, still-allowed choice for this character and course; else the journey's `defaultVoice` when it is a
 * real voice of this course (Alphonso only: Hector's voice is a Pro feature a journey never picks for anyone); else the
 * character's default. A missing or unknown `defaultVoice` (null, empty, another course's voice, a retired id) is never silence
 * and never an error.
 */
object JourneyVoice {
    fun of(prefs: VoicePrefs, character: VoiceCharacter, course: String, defaultVoice: String?): String {
        val chosen = prefs.choices[character]?.get(course)
        if (VoiceCatalog.isAllowed(chosen, course)) return chosen!!
        if (character == VoiceCharacter.Alphonso && VoiceCatalog.isAllowed(defaultVoice, course)) return defaultVoice!!
        return VoiceCatalog.defaultVoice(character, course)
    }
}
