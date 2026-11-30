import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JOURNEYS } from "./journeys";
import { quebecMove } from "./quebec-move";
import { spainJob } from "./spain-job";
import { servedTemplates, validateTemplate, type JourneyTemplate } from "@/lib/journey-templates";

const RES = "ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/Resources";
function curriculum(course: "fr" | "es") {
  const c = JSON.parse(readFileSync(`${RES}/curriculum-${course}.json`, "utf8")) as {
    units: { id: string; lessons: { id: string }[] }[];
  };
  return {
    units: new Set(c.units.map((u) => u.id)),
    lessons: new Set(c.units.flatMap((u) => u.lessons.map((l) => l.id))),
  };
}

/** Every learner-facing and brief string of a template. */
function allStrings(t: JourneyTemplate): string[] {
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

// Advice and legal-position patterns (spec 13.4): a step practises asking and saying, never states a rule.
const ADVICE =
  /vous devez|il faut|se requiere|necesita\b|permiso|\bvisa\b|bail légal|diagnostic|permis de|séjour/i;
// Scripted entities go stale and imply advice (spec 13.2).
const ENTITY = /\d\s*(€|\$|CAD)|S\.A\.|\b(rue|avenue|boulevard|calle|paseo)\b/i;

const both = [quebecMove, spainJob].map((t) => [t.id, t] as const);

describe("the two draft journeys", () => {
  it("are registered, in order, as drafts with no review", () => {
    expect(JOURNEYS.map((t) => t.id)).toEqual(["quebec-move", "spain-job"]);
    for (const t of JOURNEYS) {
      expect(t.status).toBe("draft");
      expect(t.review).toBeNull();
    }
  });

  it.each(both)("%s passes validateTemplate", (_i, t) => {
    expect(validateTemplate(t)).toEqual([]);
  });

  it("carry their variety and course", () => {
    expect([quebecMove.course, quebecMove.variety]).toEqual(["fr", "fr-CA"]);
    expect([spainJob.course, spainJob.variety]).toEqual(["es", "es-ES"]);
    expect(spainJob.voiceHint).toEqual({ accent: "Spain" });
  });

  it.each(both)("%s: lesson ids and helpsUnits exist in the course curriculum", (_i, t) => {
    const cur = curriculum(t.course as "fr" | "es");
    for (const s of t.steps) {
      for (const u of s.helpsUnits) expect(cur.units.has(u), `${s.key}: unit ${u}`).toBe(true);
      if (s.kind === "lesson")
        for (const l of s.lessonIds) expect(cur.lessons.has(l), `${s.key}: lesson ${l}`).toBe(true);
    }
  });

  it.each(both)("%s: no advice pattern and no scripted entity", (_i, t) => {
    for (const s of allStrings(t)) {
      expect(s, s).not.toMatch(ADVICE);
      expect(s, s).not.toMatch(ENTITY);
    }
  });

  it("the advice pattern can fail (guard is live)", () => {
    expect("Vous devez fournir trois documents").toMatch(ADVICE);
    expect("Se requiere un permiso").toMatch(ADVICE);
    expect("¿Puedo llegar antes?").not.toMatch(ADVICE);
  });

  it("a draft is never served to a non-preview account, and is to a preview one", () => {
    expect(servedTemplates("fr", false)).toEqual([]);
    expect(servedTemplates("es", false)).toEqual([]);
    expect(servedTemplates("fr", true).map((t) => t.id)).toEqual(["quebec-move"]);
    expect(servedTemplates("es", true).map((t) => t.id)).toEqual(["spain-job"]);
    expect(servedTemplates("en", true)).toEqual([]);
  });
});
