import { JOURNEYS } from "@/data/journeys/journeys";
import type { Course } from "@/data/course-meta";
import {
  DEFAULT_VOICES,
  isAllowedVoice,
  type VoiceCharacter,
  type VoicePrefs,
} from "./voice-catalog";

/**
 * Voices and spoken lines for journey steps.
 *
 * Voice: the catalogue has no Québec French voice (two French voices, both accent "French"), so a Québec journey uses
 * the learner's normal French voice and no copy anywhere claims a Québec accent. A Spain journey asks for a Spain-accent
 * voice (`voiceHint`, resolved to `defaultVoice` by the rehearsal list) only when the learner has chosen none.
 */

/**
 * The voice that speaks a journey step. Order: the learner's explicit, still-allowed choice for this character and
 * course; else the journey's `defaultVoice` when it is a real voice of this course (Alphonso only: Hector's voice is a
 * Pro feature the journey never picks for anyone); else the character's default. A missing or unknown `defaultVoice`
 * (null, undefined, another course's voice, a retired id) is never silence and never an error.
 */
export function journeyVoice(
  prefs: VoicePrefs,
  character: VoiceCharacter,
  course: Course,
  defaultVoice: string | null | undefined,
): string {
  const chosen = prefs[character]?.[course];
  if (isAllowedVoice(course, chosen)) return chosen;
  if (character === "alphonso" && isAllowedVoice(course, defaultVoice)) return defaultVoice;
  return DEFAULT_VOICES[character][course];
}

/**
 * The lines of every registered journey that are spoken aloud, for the shared spoken-line cache (tts-cache.ts): each
 * rehearsal step's counterpart opener and key phrases, hand-written and fixed. Deduplicated, in registry order.
 */
export function journeySpokenLines(): string[] {
  const out = new Set<string>();
  for (const template of JOURNEYS) {
    for (const step of template.steps) {
      if (step.kind !== "rehearsal") continue;
      out.add(step.content.opener);
      for (const phrase of step.content.keyPhrases) out.add(phrase.text);
    }
  }
  return [...out];
}
