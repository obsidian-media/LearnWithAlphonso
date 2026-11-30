import type { JourneyTemplate } from "@/lib/journey-templates";

/**
 * The advice scan for journey content (spec 13.2 and 13.4): a step practises asking and saying, never states a rule or
 * a fact about a system (what is required, what a permit allows, what a diagnosis is). Hand-written patterns, French
 * and Spanish; a reviewer extends them. Questions such as "¿Puedo llegar antes?" must stay allowed.
 */
export const ADVICE_PATTERNS: readonly RegExp[] = [
  // French
  /vous devez|il faut|bail légal|diagnostic|permis de|séjour|vous avez besoin/i,
  // Spanish
  /se requiere|\bnecesitas\b|\bnecesita\b|\btiene que\b|\bdebe\b|diagnóstico|residencia|empadronamiento|\bseguro\b|permiso/i,
  // Both
  /\bvisa\b|\bNIE\b/,
];

/** Scripted entities go stale and imply advice (spec 13.2): prices, company suffixes, street words. */
export const ENTITY_PATTERN = /\d\s*(€|\$|CAD)|S\.A\.|\b(rue|avenue|boulevard|calle|paseo)\b/i;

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

/** The strings of a template that match an advice pattern or a scripted entity (empty = clean). */
export function adviceFindings(t: JourneyTemplate): string[] {
  return templateStrings(t).filter(
    (s) => ADVICE_PATTERNS.some((p) => p.test(s)) || ENTITY_PATTERN.test(s),
  );
}
