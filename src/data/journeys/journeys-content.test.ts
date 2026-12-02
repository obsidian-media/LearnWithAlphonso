import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JOURNEYS } from "./journeys";
import { quebecMove } from "./quebec-move";
import { spainJob } from "./spain-job";
import { servedTemplates, validateTemplate, type JourneyTemplate } from "@/lib/journey-templates";
import { adviceFindings } from "./journey-advice";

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

const both = [quebecMove, spainJob].map((t) => [t.id, t] as const);

describe("the two approved journeys", () => {
  it("are registered, in order, as approved with the AI-panel review (the English draft follows them)", () => {
    expect(JOURNEYS.map((t) => t.id)).toEqual(["quebec-move", "spain-job", "job-interview-en"]);
    for (const t of JOURNEYS.filter((j) => j.course !== "en")) {
      expect(t.status).toBe("approved");
      expect(t.review).toMatchObject({ kind: "ai-panel" });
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
    expect(adviceFindings(t)).toEqual([]);
  });

  // The guard must be able to fail: clone a real template, insert an advice line, expect it flagged.
  it.each([
    ["quebec-move", "Vous devez fournir trois documents"],
    ["quebec-move", "Il faut un permis de séjour"],
    ["spain-job", "Se requiere un permiso"],
    ["spain-job", "Necesitas el NIE y el empadronamiento"],
    ["spain-job", "Tiene que tener residencia"],
    ["spain-job", "Debe contratar un seguro"],
    ["spain-job", "Es un diagnóstico"],
  ])("the advice scan flags %s with an inserted line: %s", (id, line) => {
    const t = structuredClone(JOURNEYS.find((j) => j.id === id)!);
    const step = t.steps.find((x) => x.key === "bank")!;
    if (step.kind !== "rehearsal") throw new Error("bank is a rehearsal step");
    step.content.coreExchanges[0] = line;
    expect(adviceFindings(t)).toEqual([line]);
  });

  it("allows questions that practise rather than state a rule", () => {
    const t = structuredClone(spainJob);
    const step = t.steps.find((x) => x.key === "bank")!;
    if (step.kind !== "rehearsal") throw new Error("bank is a rehearsal step");
    step.content.coreExchanges[0] = "¿Puedo llegar antes?";
    expect(adviceFindings(t)).toEqual([]);
  });

  it("an approved journey is served to everyone on its course, and a draft only to a preview account", () => {
    expect(servedTemplates("fr", false).map((t) => t.id)).toEqual(["quebec-move"]);
    expect(servedTemplates("es", false).map((t) => t.id)).toEqual(["spain-job"]);
    const draft = (t: JourneyTemplate): JourneyTemplate => ({
      ...t,
      status: "draft",
      review: null,
    });
    expect(servedTemplates("fr", false, [draft(quebecMove)])).toEqual([]);
    expect(servedTemplates("fr", true, [draft(quebecMove)]).map((t) => t.id)).toEqual([
      "quebec-move",
    ]);
    expect(servedTemplates("fr", true).map((t) => t.id)).toEqual(["quebec-move"]);
    expect(servedTemplates("es", true).map((t) => t.id)).toEqual(["spain-job"]);
    // The English job interview is a draft: no review is recorded, so it is served to preview accounts only.
    expect(servedTemplates("en", false)).toEqual([]);
    expect(servedTemplates("en", true).map((t) => t.id)).toEqual(["job-interview-en"]);
  });
});
