// Server-side copy for the friends pushes, resolved from KEYS in the learner's language. A hand-kept subset of
// tests/fixtures/notification-copy.json (the contract, owned by the notification foundation): an Edge Function cannot import
// from tests/, so src/lib/notification-copy-server.test.ts holds this table equal to the fixture, word for word, and fails
// when either side changes alone. A push built from here never contains a friend's name or anything a person wrote: the
// friends keys have no parameters.
export type CopyLanguage = "en" | "fr" | "es";

export const FRIEND_COPY: Record<string, Record<CopyLanguage, string>> = {
  "friends.gift.title": {
    en: "Streak freeze",
    fr: "Protection de série",
    es: "Protección de racha",
  },
  "friends.gift.body": {
    en: "A friend sent you a streak freeze.",
    fr: "Un ami t'a envoyé une protection de série.",
    es: "Un amigo te ha enviado una protección de racha.",
  },
  "friends.duel.title": {
    en: "Duel",
    fr: "Duel",
    es: "Duelo",
  },
  "friends.duel.body": {
    en: "A friend challenged you to a duel. Join whenever you like.",
    fr: "Un ami t'a lancé un duel. Rejoins-le quand tu veux.",
    es: "Un amigo te ha retado a un duelo. Únete cuando quieras.",
  },
  "friends.nudge.title": {
    en: "A friend is cheering you on",
    fr: "Un ami t'encourage",
    es: "Un amigo te anima",
  },
  "friends.nudge.body": {
    en: "A short lesson today would make their day.",
    fr: "Une courte leçon aujourd'hui lui ferait plaisir.",
    es: "Una lección corta hoy le alegraría el día.",
  },
  "friends.overtake.title": {
    en: "Leaderboard",
    fr: "Classement",
    es: "Clasificación",
  },
  "friends.overtake.body": {
    en: "A friend moved ahead of you on the leaderboard.",
    fr: "Un ami est passé devant toi au classement.",
    es: "Un amigo te ha pasado en la clasificación.",
  },
};

/**
 * SERVER-ONLY keys: not in tests/fixtures/notification-copy.json (the shared contract is not edited here), no parameters,
 * no name. The support-reply push, so it can wait out quiet hours in the outbox as keys. The English is what the support
 * notifier already sends; FR and ES are drafts for a person to review. The copy test pins that these stay out of the
 * fixture's namespace and carry no placeholder. The tap type stays `support`, which every shipped build routes.
 */
export const SERVER_ONLY_COPY: Record<string, Record<CopyLanguage, string>> = {
  "product.support.title": {
    en: "Support team",
    fr: "Équipe d'assistance",
    es: "Equipo de soporte",
  },
  "product.support.body": {
    en: "You have a reply in Help",
    fr: "Tu as une réponse dans l'Aide.",
    es: "Tienes una respuesta en Ayuda",
  },
};

export function productKeys(): { titleKey: string; bodyKey: string } {
  return { titleKey: "product.support.title", bodyKey: "product.support.body" };
}

/** The copy languages; anything else (or nothing) falls back to English. */
export function copyLanguage(value: unknown): CopyLanguage {
  return value === "fr" || value === "es" ? value : "en";
}

/** The text for a key in a language, falling back to English; null for a key this table does not hold. */
export function copyFor(key: string, language: CopyLanguage): string | null {
  const entry = FRIEND_COPY[key] ?? SERVER_ONLY_COPY[key];
  return entry ? (entry[language] ?? entry.en) : null;
}

/** The title and body keys of a friends push type (gift, duel, nudge, overtake). */
export function friendKeys(type: string): { titleKey: string; bodyKey: string } {
  return { titleKey: `friends.${type}.title`, bodyKey: `friends.${type}.body` };
}
