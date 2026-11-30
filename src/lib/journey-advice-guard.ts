/**
 * The advice scan for journey content (spec 13.2 and 13.4): a step practises asking and saying, never states a rule or
 * a fact about a system (what is required, what a permit allows, what a diagnosis is). Hand-written patterns per
 * language; a reviewer extends them. A question that practises ("Je dois arriver plus tôt?", "¿Necesito llegar antes?")
 * uses the speaker's own first-person verb and is not matched.
 */
export type AdviceLang = "fr" | "es";

export const ADVICE_PATTERNS: Record<AdviceLang, readonly RegExp[]> = {
  fr: [
    /vous devez/i,
    /il faut/i,
    /bail légal/i,
    /diagnostic/i,
    /permis de/i,
    /séjour/i,
    /vous avez besoin/i,
    /\bvisa\b/i,
    /\bNIE\b/,
  ],
  es: [
    /se requiere/i,
    /\bnecesitas\b/i,
    /\bnecesita\b/i,
    /\btiene que\b/i,
    /\bdebe\b/i,
    /diagnóstico/i,
    /residencia/i,
    /empadronamiento/i,
    /\bseguro\b/i,
    /permiso/i,
    /\bvisa\b/i,
    /\bNIE\b/,
  ],
};

/** Scripted entities go stale and imply advice (spec 13.2): prices, company suffixes, street words. */
export const ENTITY_PATTERN = /\d\s*(€|\$|CAD)|S\.A\.|\b(rue|avenue|boulevard|calle|paseo)\b/i;

/** The strings that match an advice pattern of the language or a scripted entity (empty = clean). */
export function adviceFindings(strings: readonly string[], lang: AdviceLang): string[] {
  return strings.filter(
    (s) => ADVICE_PATTERNS[lang].some((p) => p.test(s)) || ENTITY_PATTERN.test(s),
  );
}
