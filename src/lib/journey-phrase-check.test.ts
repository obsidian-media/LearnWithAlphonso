import { describe, expect, it } from "vitest";
import { JOURNEYS } from "@/data/journeys/journeys";
import { checkPhrase, phraseTokens } from "./phrase-check";

/**
 * Spec 13.3, speech checking: the phrase check compares what was heard with the EXPECTED phrase, token by token, and
 * takes no course language. So it can never hold a journey's local phrase against the course's accepted forms, and no
 * allow-list is needed. This pins that: every key phrase of every journey, said exactly, is "clear", and the local
 * form is not replaced by the course form.
 */
describe("every journey key phrase is understood clearly when said as written", () => {
  const phrases = JOURNEYS.flatMap((t) =>
    t.steps.flatMap((s) =>
      s.kind === "rehearsal"
        ? s.content.keyPhrases.map((p) => [`${t.id}/${s.key}: ${p.text}`, p.text] as const)
        : [],
    ),
  );
  it("has phrases from both journeys", () => {
    expect(phrases.length).toBeGreaterThanOrEqual(80);
  });
  it.each(phrases)("%s", (_name, text) => {
    expect(phraseTokens(text).length).toBeGreaterThan(0);
    expect(checkPhrase(text, text, null).result).toBe("clear");
    // Not vacuous: the same phrase heard as something else is NOT clear (a check that always said "clear" fails here).
    expect(checkPhrase(text, "xqzv", null).result).toBe("not_yet");
    expect(checkPhrase(text, "", null).result).toBe("not_yet");
  });
});

describe("per-journey cases: the local form is the one expected", () => {
  const cases: { expected: string; heard: string; clear: boolean }[] = [
    // Québec: "chauffé" is the local form; the plain recogniser text with accents dropped is still the same phrase.
    { expected: "Est-ce que c'est chauffé?", heard: "est-ce que c'est chauffe", clear: true },
    { expected: "Est-ce que c'est chauffé?", heard: "est ce que c'est chaud", clear: false },
    // Spain: "os" is the local form with colleagues; the course form ("se") does not stand in for it.
    {
      expected: "Hola a todos, ¿cómo os llamáis?",
      heard: "hola a todos como os llamais",
      clear: true,
    },
    {
      expected: "Hola a todos, ¿cómo os llamáis?",
      heard: "hola a todos como se llaman",
      clear: false,
    },
  ];
  it.each(cases.map((c) => [`${c.expected} / ${c.heard}`, c] as const))("%s", (_n, c) => {
    expect(checkPhrase(c.expected, c.heard, null).result === "clear").toBe(c.clear);
  });
});
