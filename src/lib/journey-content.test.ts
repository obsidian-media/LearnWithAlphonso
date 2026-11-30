import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JOURNEYS } from "@/data/journeys/journeys";
import { templateStrings } from "@/data/journeys/journey-advice";
import { systemPrompt } from "./content-panel/panel";
import { LANGUAGE_CHECKLIST, rubric } from "./content-review/rubric";
import { VARIETY_RULES } from "./content-review/variety";
import { adviceFindings } from "./journey-advice-guard";
import { validateTemplate, type JourneyTemplate } from "./journey-templates";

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

const named = { name: "Native Reviewer", date: "2026-12-01" };
const approvedWith = (t: JourneyTemplate, native: typeof named | null): JourneyTemplate => ({
  ...structuredClone(t),
  status: "approved",
  review: { drafter: "Claude", reviewerAgent: named, native },
});

describe("the real registry", () => {
  it("has the two journeys, both still drafts (an accidental flip fails CI until reviewers exist)", () => {
    expect(JOURNEYS.map((t) => t.id)).toEqual(["quebec-move", "spain-job"]);
    for (const t of JOURNEYS) {
      expect(t.status).toBe("draft");
      expect(t.review).toBeNull();
    }
  });

  it.each(JOURNEYS.map((t) => [t.id, t] as const))(
    "%s: lesson ids and helpsUnits exist in the course curriculum",
    (_id, t) => {
      const cur = curriculum(t.course as "fr" | "es");
      for (const s of t.steps) {
        for (const u of s.helpsUnits) expect(cur.units.has(u), `${s.key}: unit ${u}`).toBe(true);
        if (s.kind === "lesson")
          for (const l of s.lessonIds)
            expect(cur.lessons.has(l), `${s.key}: lesson ${l}`).toBe(true);
      }
    },
  );

  it.each(JOURNEYS.map((t) => [t.id, t] as const))(
    "%s: no string matches the advice guard, and no scripted entity",
    (_id, t) => {
      expect(adviceFindings(templateStrings(t), t.course as "fr" | "es")).toEqual([]);
      for (const s of templateStrings(t)) {
        expect(s, "a digit followed by a currency").not.toMatch(/\d\s*(€|\$|CAD)/);
        expect(s, "a company suffix").not.toMatch(/S\.A\./);
        expect(s, "a street word").not.toMatch(/\b(rue|avenue|boulevard|calle|paseo)\b/i);
      }
    },
  );

  it("the advice guard is wired to the registry: an inserted line in a step is found", () => {
    const t = structuredClone(JOURNEYS[0]!);
    const step = t.steps.find((s) => s.key === "bank")!;
    if (step.kind !== "rehearsal") throw new Error("bank is a rehearsal step");
    step.content.coreExchanges[1] = "Vous devez fournir trois documents";
    expect(adviceFindings(templateStrings(t), "fr")).toEqual([
      "Vous devez fournir trois documents",
    ]);
  });
});

describe("the native-review gate", () => {
  it.each(JOURNEYS.map((t) => [t.id, t] as const))(
    "%s: approved with a named native reviewer and a date is valid",
    (_id, t) => {
      expect(validateTemplate(approvedWith(t, named))).toEqual([]);
    },
  );

  it.each(JOURNEYS.map((t) => [t.id, t] as const))(
    "%s: approved without a native reviewer fails",
    (_id, t) => {
      expect(validateTemplate(approvedWith(t, null))).toContain(
        "approved needs a native reviewer with a name and a date",
      );
    },
  );

  it("approved needs the native's name AND date, and the reviewer agent's", () => {
    const t = JOURNEYS[0]!;
    expect(validateTemplate(approvedWith(t, { name: "", date: "2026-12-01" }))).not.toEqual([]);
    expect(validateTemplate(approvedWith(t, { name: "N", date: "" }))).not.toEqual([]);
    const noAgent = approvedWith(t, named);
    noAgent.review = { drafter: "Claude", reviewerAgent: { name: "", date: "" }, native: named };
    expect(validateTemplate(noAgent)).toContain("review has no reviewer agent and date");
  });
});

describe("the variety rubric", () => {
  it("fr-CA: Québec forms are accepted and the Europe-only forms are the ones to flag", () => {
    const text = rubric("fr", "review", { variety: "fr-CA" });
    const lines = text.split("\n");
    const accept = lines.find((l) => l.includes("Accepted local forms"))!;
    const flag = lines.find((l) => l.includes("Flag as 'regional'"))!;
    for (const f of ["fin de semaine", "dépanneur", "courriel", "souper"]) {
      expect(accept).toContain(f);
      expect(flag).not.toContain(f);
    }
    for (const f of ["week-end", "parking"]) {
      expect(flag).toContain(f);
      expect(accept).not.toContain(f);
    }
    expect(text).not.toContain("standard European French");
  });

  it("es-ES: vosotros is accepted and the Latin-American-only forms are the ones to flag", () => {
    const text = rubric("es", "review", { variety: "es-ES" });
    const lines = text.split("\n");
    const accept = lines.find((l) => l.includes("Accepted local forms"))!;
    const flag = lines.find((l) => l.includes("Flag as 'regional'"))!;
    expect(accept).toContain("vosotros");
    expect(accept).toContain("piso");
    expect(accept).toContain("cita previa");
    for (const f of ["celular", "computadora"]) expect(flag).toContain(f);
    expect(flag).not.toContain("vosotros");
    expect(text).not.toContain("never vosotros or vos");
  });

  it("keeps every other line of the course checklist (register, agreement, accents)", () => {
    for (const course of ["fr", "es"] as const) {
      const variety = course === "fr" ? "fr-CA" : "es-ES";
      const text = rubric(course, "review", { variety });
      for (const l of LANGUAGE_CHECKLIST[course].filter((x) => !x.startsWith("Variety:"))) {
        expect(text).toContain(l);
      }
    }
  });

  it("the course rubric, with no variety, is unchanged and still holds the course's variety lines", () => {
    expect(rubric("fr")).toBe(rubric("fr", "review", {}));
    expect(rubric("fr")).toContain("standard European French; Quebec-only");
    expect(rubric("fr")).not.toContain("Accepted local forms");
    expect(rubric("es")).toContain("never vosotros or vos");
    expect(rubric("es")).not.toContain("Accepted local forms");
  });

  it("a variety of the other course is refused", () => {
    expect(() => rubric("es", "review", { variety: "fr-CA" })).toThrow();
    expect(() => systemPrompt("fr", { variety: "es-ES" })).toThrow();
  });

  it("the panel takes the same variety, and without one is the course prompt", () => {
    expect(systemPrompt("fr", { variety: "fr-CA" })).toContain("fin de semaine");
    expect(systemPrompt("fr", { variety: "fr-CA" })).not.toContain("standard European French");
    expect(systemPrompt("es", { variety: "es-ES" })).toContain("vosotros");
    expect(systemPrompt("fr")).toBe(systemPrompt("fr", {}));
    expect(systemPrompt("fr")).toContain("standard European French");
    expect(systemPrompt("es")).toContain("no vosotros");
  });

  it("each journey's variety belongs to its course", () => {
    for (const t of JOURNEYS) expect(VARIETY_RULES[t.variety].course).toBe(t.course);
  });
});
