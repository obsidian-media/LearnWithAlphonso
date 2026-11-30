import type { JourneyTemplate } from "@/lib/journey-templates";
import { adviceFindings as findInStrings, type AdviceLang } from "@/lib/journey-advice-guard";

export { ADVICE_PATTERNS, ENTITY_PATTERN } from "@/lib/journey-advice-guard";

/** Every learner-facing and brief string of a template. */
export function templateStrings(t: JourneyTemplate): string[] {
  const out: string[] = [t.title, t.blurb, t.dateLabel];
  for (const s of t.steps) {
    out.push(s.title);
    if (s.kind === "rehearsal") {
      const c = s.content;
      out.push(s.counterpart, s.note, c.setting, c.role, c.tone, c.opener, ...c.coreExchanges);
      for (const p of c.keyPhrases) out.push(p.text, p.meaning);
      for (const h of c.hardMoments) out.push(h.label, h.prompt);
    }
  }
  return out;
}

/**
 * The strings of a template that match an advice pattern or a scripted entity (empty = clean). The patterns live in
 * src/lib/journey-advice-guard.ts; the meanings and notes are English and the phrases are in the course language, so
 * both are scanned with the course language's list.
 */
export function adviceFindings(t: JourneyTemplate): string[] {
  const lang: AdviceLang | undefined =
    t.course === "fr" || t.course === "es" ? t.course : undefined;
  return findInStrings(templateStrings(t), lang);
}
