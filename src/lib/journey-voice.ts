import { JOURNEYS } from "@/data/journeys/journeys";
import type { JourneyTemplate } from "@/lib/journey-templates";

/**
 * Voices and spoken lines for journey steps.
 *
 * Voice: the catalogue has no Québec French voice (two French voices, both accent "French"), so a Québec journey uses
 * the learner's normal French voice and no copy anywhere claims a Québec accent. A Spain journey asks for a Spain-accent
 * voice (`voiceHint`, resolved to `defaultVoice` by the rehearsal list) only when the learner has chosen none.
 */

export { journeyVoice } from "./journey-voice-pick";

/**
 * The lines of every approved journey that are spoken aloud, for the shared spoken-line cache (tts-cache.ts): each
 * rehearsal step's counterpart opener and key phrases, hand-written and fixed. Deduplicated, in registry order.
 */
export function journeySpokenLines(templates: readonly JourneyTemplate[] = JOURNEYS): string[] {
  const out = new Set<string>();
  for (const template of templates) {
    // A draft is shown to preview accounts only: do not pre-generate speech for it.
    if (template.status !== "approved") continue;
    for (const step of template.steps) {
      if (step.kind !== "rehearsal") continue;
      out.add(step.content.opener);
      for (const phrase of step.content.keyPhrases) out.add(phrase.text);
    }
  }
  return [...out];
}
