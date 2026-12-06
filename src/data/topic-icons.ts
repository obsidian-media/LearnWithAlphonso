/**
 * Which 3D icon (public/icons3d/<slug>.png) a lesson's node wears on Learn's climbing map: the lesson's topic at a
 * glance. One shared place, so every lesson of every course gets an icon from the same rules; iOS and Android mirror
 * the same table. A lesson no rule recognises wears the books (never a blank node).
 */

/** The icon a lesson uses when nothing else fits. */
export const TOPIC_ICON_FALLBACK = "books";

/**
 * Keyword rules, read top to bottom against the lesson's title, one-line coverage and unit title (lower-cased, English
 * and the French/Spanish words the other courses use). The first rule that matches wins, so the most specific topics come first.
 */
const RULES: readonly (readonly [slug: string, pattern: RegExp])[] = [
  [
    "waving_hand",
    /\b(hello|hi\b|greet|goodbye|bye|introduc|about me|bonjour|salut|hola|saludo|présent|presenta)/,
  ],
  [
    "stethoscope",
    /\b(health|doctor|body|medic|ill\b|sick|pharmac|santé|médec|salud|médic|cuerpo|corps)/,
  ],
  [
    "airplane",
    /\b(travel|airport|flight|plane|trip|holiday|journey|tour|voyage|viaje|aéroport|aeropuerto|vacanc)/,
  ],
  [
    "hotel",
    /\b(hotel|hôtel|accommodation|apartment|house|home|rent|flat|maison|casa|hogar|logement|alojamiento)/,
  ],
  [
    "spaghetti",
    /\b(food|restaurant|cook|dinner|lunch|eat|meal|menu|recipe|nourriture|comida|cuisine|cocina|manger|comer)/,
  ],
  ["hot_beverage", /\b(caf[eé]|coffee|tea\b|breakfast|drink|morning|petit.d[ée]j|desayuno)/],
  [
    "shopping_bags",
    /\b(shop|buy|cloth|market|store|price|money|bank|achat|compra|magasin|tienda|dinero|argent)/,
  ],
  [
    "compass",
    /\b(direction|around town|get(ting)? around|places?|city|street|map|where|itinér|ciudad|ville|calle|rue)/,
  ],
  [
    "briefcase",
    /\b(work|job|office|business|career|interview|meeting|colleague|boss|travail|trabajo|bureau|oficina|empleo|emploi|entreprise)/,
  ],
  [
    "handshake",
    /\b(polite|please|thank|request|agree|negotiat|apolog|favou?r|courtes|cortes|gracias|merci)/,
  ],
  [
    "busts_in_silhouette",
    /\b(family|friend|people|team|relationship|neighbou?r|famille|familia|amigo|ami\b|gente|personnes)/,
  ],
  [
    "speech_balloon",
    /\b(small talk|talk|chat|conversation|opinion|debate|say|phrase|express|discuss|parler|hablar|opini)/,
  ],
  [
    "studio_microphone",
    /\b(music|song|pronunc|speak|radio|news|podcast|sing|música|musique|prononc)/,
  ],
  ["headphone", /\b(listen|audio|hear|écout|escuch)/],
  [
    "sparkles",
    /\b(free time|hobb|fun|party|celebrat|holiday|weekend|game|sport|leisure|loisir|ocio|fiesta|fête|plan|invitation|evening|sleep)/,
  ],
  [
    "world_map",
    /\b(world|countr|culture|geograph|weather|season|nature|environment|monde|mundo|pays|país|tiempo|temps|clima)/,
  ],
  ["file_folder", /\b(writ|email|letter|form|document|report|essay|écri|escrib|carta|lettre)/],
  ["bullseye", /\b(goal|target|aim|objective|plan ahead|objetivo|objectif)/],
  ["gear", /\b(tech|computer|phone|internet|machine|device|process|science|ordinateur|tecnolog)/],
  ["key", /\b(key|secur|safe|rule|law|clé|llave|ley|loi)/],
];

/** The 3D icon slug for a lesson. `unitTitle` is optional; it widens the match for a lesson whose own title is terse. */
export function topicIconSlug(
  lesson: { title: string; subtitle?: string },
  unitTitle = "",
): string {
  const own = `${lesson.title} ${lesson.subtitle ?? ""}`.toLowerCase();
  for (const [slug, pattern] of RULES) if (pattern.test(own)) return slug;
  const unit = unitTitle.toLowerCase();
  for (const [slug, pattern] of RULES) if (pattern.test(unit)) return slug;
  return TOPIC_ICON_FALLBACK;
}

/** The icon's image path. */
export const topicIconSrc = (slug: string) => `/icons3d/${slug}.png`;
