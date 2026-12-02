import { describe, expect, it } from "vitest";
import { adviceFindings as templateFindings } from "@/data/journeys/journey-advice";
import { quebecMove } from "@/data/journeys/quebec-move";
import type { JourneyTemplate } from "./journey-templates";
import { ADVICE_PATTERNS, ENTITY_PATTERN, adviceFindings } from "./journey-advice-guard";

describe("adviceFindings flags a statement of a rule or a fact about a system", () => {
  it.each([
    ["fr", "Vous devez fournir trois documents"],
    ["fr", "Il faut un permis de séjour"],
    ["fr", "C'est un bail légal"],
    ["fr", "Vous avez besoin d'un visa"],
    ["es", "Se requiere un permiso"],
    ["es", "Necesitas el NIE y el empadronamiento"],
    ["es", "Tiene que tener residencia"],
    ["es", "Debe contratar un seguro"],
    ["es", "Es un diagnóstico"],
  ] as const)("%s: %s", (lang, line) => {
    expect(adviceFindings([line], lang)).toEqual([line]);
  });

  it("returns only the matching strings, in order", () => {
    expect(adviceFindings(["Bonjour", "Vous devez signer", "Merci"], "fr")).toEqual([
      "Vous devez signer",
    ]);
  });
});

describe("gaps the first list missed", () => {
  it.each([
    ["es", "Debes llevar el contrato"],
    ["es", "Tienes que pedir cita previa"],
    ["es", "Hay que pagar una fianza"],
    ["es", "Es obligatorio firmar"],
    ["es", "El contrato es obligatorio"],
    ["es", "Es necesario llegar pronto"],
    ["es", "Tiene seguro médico"],
    ["es", "Hay que contratar un seguro"],
    ["es", "Es un seguro de salud"],
    ["fr", "Tu dois signer ici"],
    ["fr", "On doit payer d'avance"],
    ["fr", "C'est obligatoire"],
    ["fr", "Le dépôt est nécessaire"],
    ["fr", "Vous aurez besoin d'une pièce d'identité"],
  ] as const)("%s: %s", (lang, line) => {
    expect(adviceFindings([line], lang)).toEqual([line]);
  });

  it.each([
    "You must bring two documents",
    "You need to register first",
    "You have to pay a deposit",
    "A deposit is required",
    "Photo ID is mandatory",
    "You will need a visa",
  ])("English notes and meanings are scanned too, in either course: %s", (line) => {
    expect(adviceFindings([line], "fr")).toEqual([line]);
    expect(adviceFindings([line], "es")).toEqual([line]);
  });

  it("English meanings that only describe the practice are clean", () => {
    for (const ok of [
      "Ask if the bills are included.",
      "The clerk asks what the learner needs and the learner says it simply",
      "Ask whether a deposit is needed.",
    ]) {
      expect(adviceFindings([ok], "es")).toEqual([]);
    }
  });
});

describe("false positives that must stay allowed", () => {
  it.each([
    ["es", "Con permiso, ¿puedo pasar?"],
    ["es", "con permiso"],
    ["es", "¿Está seguro?"],
    ["es", "Estoy seguro, gracias"],
    ["es", "No estoy seguro, ¿me lo repite?"],
    ["fr", "Je dois arriver plus tôt?"],
    ["fr", "Est-ce que c'est chauffé?"],
    ["es", "¿Necesito llegar antes?"],
    ["es", "¿Puedo ver la cocina?"],
  ] as const)("%s: %s", (lang, line) => {
    expect(adviceFindings([line], lang)).toEqual([]);
  });

  it("a bare permit is still flagged, only the polite idiom is allowed", () => {
    expect(adviceFindings(["Es un permiso especial"], "es")).toHaveLength(1);
    expect(adviceFindings(["Sin permiso no se puede"], "es")).toHaveLength(1);
  });
});

describe("scripted entities are flagged in either language", () => {
  it.each([
    ["fr", "C'est 900 € par mois"],
    ["fr", "Au 12 rue Principale"],
    ["es", "Son 50 $ al mes"],
    ["es", "Vivo en la calle Mayor"],
    ["fr", "Dupont S.A."],
  ] as const)("%s: %s", (lang, line) => {
    expect(adviceFindings([line], lang)).toEqual([line]);
  });
});

describe("the patterns are per language", () => {
  it("a French line is not judged by the Spanish list and the other way round", () => {
    expect(adviceFindings(["Il y a un seguro médico"], "fr")).toEqual([]);
    expect(adviceFindings(["Il y a un seguro médico"], "es")).toHaveLength(1);
    expect(adviceFindings(["Vous devez signer"], "es")).toEqual([]);
  });
  it("every list is non-empty and carries the shared words (a guard that cannot fail)", () => {
    for (const lang of ["fr", "es", "en"] as const) {
      expect(ADVICE_PATTERNS[lang].length).toBeGreaterThan(5);
      expect(adviceFindings(["un visa"], lang === "en" ? "fr" : lang)).toEqual(["un visa"]);
    }
    expect(ENTITY_PATTERN.test("10 CAD")).toBe(true);
  });
});

describe("an unknown course does not throw", () => {
  it("adviceFindings scans every list", () => {
    expect(adviceFindings(["Vous devez signer", "Es obligatorio", "Bonjour"], undefined)).toEqual([
      "Vous devez signer",
      "Es obligatorio",
    ]);
  });
  it("the template scan of a template with a course outside en, fr and es", () => {
    const odd = { ...structuredClone(quebecMove), course: "de" } as unknown as JourneyTemplate;
    expect(() => templateFindings(odd)).not.toThrow();
    odd.title = "Vous devez signer";
    expect(templateFindings(odd)).toEqual(["Vous devez signer"]);
  });
});
