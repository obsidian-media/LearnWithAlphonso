/**
 * The advice scan for journey content (spec 13.2 and 13.4): a step practises asking and saying, never states a rule or
 * a fact about a system (what is required, what a permit allows, what a diagnosis is). Hand-written patterns per
 * language; a reviewer extends them. A question that practises ("Je dois arriver plus tôt?", "¿Necesito llegar antes?")
 * uses the speaker's own first-person verb and is not matched. The English notes and meanings of a step are scanned
 * with the English list as well, whatever the course language.
 *
 * Polite idioms are not advice: "con permiso" (excuse me) and "¿Está seguro?" (are you sure) must stay allowed, so the
 * Spanish `permiso` and `seguro` patterns are narrow.
 */
export type AdviceLang = "fr" | "es" | "en";

export const ADVICE_PATTERNS: Record<AdviceLang | "en", readonly RegExp[]> = {
  fr: [
    /vous devez/i,
    /tu dois/i,
    /\bon doit\b/i,
    /il faut/i,
    /obligatoire/i,
    /nécessaire/i,
    /vous aurez besoin/i,
    /vous avez besoin/i,
    /bail légal/i,
    /diagnostic/i,
    /permis de/i,
    /séjour/i,
    /\bvisa\b/i,
    /\bNIE\b/,
  ],
  es: [
    /se requiere/i,
    /\bnecesitas\b/i,
    /\bnecesita\b/i,
    /\btiene que\b/i,
    /\btienes que\b/i,
    /\bdebe\b/i,
    /\bdebes\b/i,
    /\bhay que\b/i,
    /\bes obligatori[oa]\b/i,
    /\bobligatori[oa]s?\b/i,
    /\bes necesario\b/i,
    /\bes preciso\b/i,
    /diagnóstico/i,
    /residencia/i,
    /empadronamiento/i,
    // Insurance only: "¿Está seguro?" and "estoy seguro" (sure) are ordinary speech.
    /\bseguro (médico|de salud|de vida|privado|social)\b/i,
    /\b(contratar|tener|pagar|necesitar) (un|el) seguro\b/i,
    /seguridad social/i,
    // A permit, but not the polite "con permiso" (excuse me).
    /(?<!con )\bpermiso\b/i,
    /\bvisa\b/i,
    /\bNIE\b/,
  ],
  en: [
    /\byou must\b/i,
    /\byou need to\b/i,
    /\byou have to\b/i,
    /\byou('ll| will) need\b/i,
    /\byou('re| are) required\b/i,
    /\b(is|are) required\b/i,
    /\bmandatory\b/i,
    /\bcompulsory\b/i,
    // A fact about pay or employment law, where a step may only practise asking and saying.
    /\b(is|are) (illegal|against the law)\b/i,
    /\byou('re| are) entitled\b/i,
    /\bthe law (says|requires)\b/i,
    /\b(a )?fair (salary|wage|rate)\b/i,
    /\bthe (average|going rate|minimum wage)\b/i,
    /\bvisa\b/i,
    /\bNIE\b/,
  ],
};

/** Scripted entities go stale and imply advice (spec 13.2): prices, company suffixes, street words. */
export const ENTITY_PATTERN =
  /\d\s*(€|\$|£|CAD)|£\s*\d|S\.A\.|\b(rue|avenue|boulevard|calle|paseo)\b/i;

/**
 * The strings that match an advice pattern of the language, the English list or a scripted entity (empty = clean).
 * An unknown language (a course with no journeys) is scanned with every list rather than throwing.
 */
export function adviceFindings(strings: readonly string[], lang: AdviceLang | undefined): string[] {
  const lists =
    lang === "en"
      ? [ADVICE_PATTERNS.en]
      : lang === "fr" || lang === "es"
        ? [ADVICE_PATTERNS[lang], ADVICE_PATTERNS.en]
        : [ADVICE_PATTERNS.fr, ADVICE_PATTERNS.es, ADVICE_PATTERNS.en];
  return strings.filter(
    (s) => lists.some((l) => l.some((p) => p.test(s))) || ENTITY_PATTERN.test(s),
  );
}
