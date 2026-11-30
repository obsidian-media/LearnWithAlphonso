import { describe, expect, it } from "vitest";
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

describe("a question that practises is allowed", () => {
  it("French", () => {
    expect(adviceFindings(["Je dois arriver plus tôt?"], "fr")).toEqual([]);
    expect(adviceFindings(["Est-ce que c'est chauffé?"], "fr")).toEqual([]);
  });
  it("Spanish", () => {
    expect(adviceFindings(["¿Necesito llegar antes?"], "es")).toEqual([]);
    expect(adviceFindings(["¿Puedo ver la cocina?"], "es")).toEqual([]);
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
    expect(adviceFindings(["Il y a un seguro"], "fr")).toEqual([]);
    expect(adviceFindings(["Il y a un seguro"], "es")).toEqual(["Il y a un seguro"]);
    expect(adviceFindings(["Vous devez signer"], "es")).toEqual([]);
  });
  it("both lists carry the shared words, and the list is not empty (a guard that cannot fail)", () => {
    for (const lang of ["fr", "es"] as const) {
      expect(ADVICE_PATTERNS[lang].length).toBeGreaterThan(5);
      expect(adviceFindings(["un visa"], lang)).toEqual(["un visa"]);
    }
    expect(ENTITY_PATTERN.test("10 CAD")).toBe(true);
  });
});
