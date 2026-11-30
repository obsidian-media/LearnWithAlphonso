// A journey carries its own language variety (spec 13.3): "Moving to Québec" teaches Québec French and "New job in
// Spain" teaches Spain Spanish, while the courses teach European French and Latin American Spanish. The content review
// rubric and the content panel take the journey's variety as a parameter instead of the course's; without one, both
// are exactly what they were. The form lists are hand-written starting points: the native reviewer extends them.

export const VARIETIES = ["fr-CA", "es-ES"] as const;
export type Variety = (typeof VARIETIES)[number];

export type VarietyRules = {
  course: "fr" | "es";
  /** What the reviewer is told this variety is. */
  name: string;
  /** Forms that are correct here because they are the normal local usage: never flag them. */
  accept: string[];
  /** Forms that belong to another variety: flag them as 'regional'. */
  flag: string[];
};

export const VARIETY_RULES: Record<Variety, VarietyRules> = {
  "fr-CA": {
    course: "fr",
    name: "Québec French as spoken in everyday life in Québec",
    accept: [
      "fin de semaine",
      "dépanneur",
      "courriel",
      "stationnement",
      "souper (the evening meal)",
      "dîner (the midday meal)",
      "magasiner",
    ],
    flag: ["week-end", "parking", "petit-déjeuner", "e-mail"],
  },
  "es-ES": {
    course: "es",
    name: "Spanish as spoken in everyday life in Spain",
    accept: [
      "vosotros/vosotras with its os/éis forms (with colleagues and friends)",
      "coger",
      "piso",
      "cita previa",
      "móvil",
      "ordenador",
    ],
    flag: ["celular", "computadora", "departamento (for a flat)", "manejar", "carro", "platicar"],
  },
};

/** The variety lines of a reviewer checklist: what is correct here and what is the one to flag. */
export function varietyChecklist(variety: Variety): string[] {
  const r = VARIETY_RULES[variety];
  return [
    `Variety: this item is written in ${r.name}, on purpose, and is NOT judged against the course's variety.`,
    `Accepted local forms (correct here, never flag them): ${r.accept.join("; ")}.`,
    `Flag as 'regional' a form that belongs to another variety, for example: ${r.flag.join("; ")}.`,
  ];
}
