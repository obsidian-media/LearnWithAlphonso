import type { Course } from "@/data/course-meta";
import {
  DEFAULT_VOICES,
  isAllowedVoice,
  type VoiceCharacter,
  type VoicePrefs,
} from "./voice-catalog";

/**
 * The voice that speaks a journey step. Order: the learner's explicit, still-allowed choice for this character and
 * course; else the journey's `defaultVoice` when it is a real voice of this course (Alphonso only: Hector's voice is a
 * Pro feature the journey never picks for anyone); else the character's default. A missing or unknown `defaultVoice`
 * (null, undefined, another course's voice, a retired id) is never silence and never an error.
 *
 * Kept apart from journey-voice.ts (which holds the journey templates for the spoken-line cache) so the call screen
 * can use it without pulling the templates into its chunk.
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
