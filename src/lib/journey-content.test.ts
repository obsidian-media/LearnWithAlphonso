import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JOURNEYS } from "@/data/journeys/journeys";
import { templateStrings } from "@/data/journeys/journey-advice";
import { systemPrompt } from "./content-panel/panel";
import { LANGUAGE_CHECKLIST, rubric } from "./content-review/rubric";
import { VARIETY_RULES } from "./content-review/variety";
import { adviceFindings } from "./journey-advice-guard";
import {
  AI_PANEL_REPORT_PATTERN,
  aiPanelReportProblems,
  journeyReviewLabel,
  validateTemplate,
  type JourneyTemplate,
} from "./journey-templates";
import { existsSync } from "node:fs";

const RES = "ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/Resources";
function curriculum(course: "en" | "fr" | "es") {
  const c = JSON.parse(readFileSync(`${RES}/curriculum-${course}.json`, "utf8")) as {
    units: { id: string; lessons: { id: string }[] }[];
  };
  return {
    units: new Set(c.units.map((u) => u.id)),
    lessons: new Set(c.units.flatMap((u) => u.lessons.map((l) => l.id))),
  };
}

/** The journeys that carry a recorded review. The English job interview is a draft and is pinned in its own test. */
const APPROVED = JOURNEYS.filter((t) => t.status === "approved");

const named = { name: "Native Reviewer", date: "2026-12-01" };
const approvedWith = (t: JourneyTemplate, native: typeof named | null): JourneyTemplate => ({
  ...structuredClone(t),
  status: "approved",
  review: { drafter: "Claude", reviewerAgent: named, native },
});

describe("the real registry", () => {
  it("has the three approved journeys on the AI-panel review (AI-reviewed, never native-reviewed)", () => {
    expect(JOURNEYS.map((t) => t.id)).toEqual(["quebec-move", "spain-job", "job-interview-en"]);
    expect(APPROVED.map((t) => t.id)).toEqual(["quebec-move", "spain-job", "job-interview-en"]);
    for (const t of APPROVED) {
      expect(t.status).toBe("approved");
      expect(t.review).toEqual(
        t.id === "job-interview-en"
          ? {
              kind: "ai-panel",
              report: "docs/content-review/job-interview-en-ai-panel.md",
              date: "2026-12-02",
            }
          : {
              kind: "ai-panel",
              report: "docs/content-review/journeys-notification-ai-panel.md",
              date: "2026-11-30",
            },
      );
      expect(journeyReviewLabel(t.review)).toBe("AI-reviewed");
      const report = readFileSync((t.review as { report: string }).report, "utf8");
      expect(aiPanelReportProblems(report, t.id)).toEqual([]);
    }
  });

  it.each(JOURNEYS.map((t) => [t.id, t] as const))(
    "%s: lesson ids and helpsUnits exist in the course curriculum",
    (_id, t) => {
      const cur = curriculum(t.course);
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
      expect(adviceFindings(templateStrings(t), t.course)).toEqual([]);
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

describe("the review gate (a named native reviewer, or an AI-panel report)", () => {
  it.each(JOURNEYS.map((t) => [t.id, t] as const))(
    "%s: approved with an AI-panel review is valid, and its report must exist when the registry uses one",
    (_id, t) => {
      const panel: JourneyTemplate = {
        ...structuredClone(t),
        status: "approved",
        review: { kind: "ai-panel", report: "docs/content-review/x.md", date: "2026-12-03" },
      };
      expect(validateTemplate(panel)).toEqual([]);
      if (t.review?.kind === "ai-panel") {
        expect(existsSync(t.review.report)).toBe(true);
        expect(aiPanelReportProblems(readFileSync(t.review.report, "utf8"), t.id)).toEqual([]);
      }
    },
  );

  // Run for every build, not only when a registry journey is ai-panel: a record may not point at any other file.
  it("a record pointing at another markdown file, or one that escapes docs/, is rejected", () => {
    const playbook = readFileSync("docs/CONTENT-PLAYBOOK.md", "utf8");
    expect(aiPanelReportProblems(playbook, "quebec-move")).toContain(
      "not an AI review panel report",
    );
    for (const bad of [
      "docs/../README.md",
      "docs/a/../../x.md",
      "docs/./x.md",
      "docs/a..b.md",
      "docs//x.md",
      "/docs/x.md",
      "docs/x.txt",
    ]) {
      expect(AI_PANEL_REPORT_PATTERN.test(bad), bad).toBe(false);
    }
    for (const good of [
      "docs/CONTENT-PLAYBOOK.md",
      "docs/content-review/journeys-notification-ai-panel.md",
    ]) {
      expect(AI_PANEL_REPORT_PATTERN.test(good), good).toBe(true);
    }
    const bad = {
      ...structuredClone(JOURNEYS[0]!),
      status: "approved" as const,
      review: { kind: "ai-panel" as const, report: "docs/../README.md", date: "2026-12-03" },
    };
    expect(validateTemplate(bad)).not.toEqual([]);
  });

  it("a report of another journey is rejected, and a real panel report for this journey passes", () => {
    const report =
      "# AI review panel: journeys (2026-12-03)\n\n## Items reviewed\n\n- `fr:journey:quebec-move/header`\n";
    expect(aiPanelReportProblems(report, "quebec-move")).toEqual([]);
    expect(aiPanelReportProblems(report, "spain-job")).toContain("does not list journey spain-job");
  });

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
        "approved needs a recorded review: a named native reviewer with a date, or an AI-panel review",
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
    for (const f of [
      "fin de semaine",
      "dépanneur",
      "courriel",
      "souper",
      "déjeuner (breakfast)",
      "dîner",
      "chauffé",
      "4 et demi",
      "cellulaire",
      "bonne journée",
    ]) {
      expect(accept).toContain(f);
      expect(flag).not.toContain(f);
    }
    for (const f of ["petit-déjeuner", "e-mail"]) {
      expect(flag).toContain(f);
      expect(accept).not.toContain(f);
    }
    // week-end and parking are common in Québec: a preference, never a flag.
    for (const f of ["week-end", "parking"]) expect(flag).not.toContain(f);
    const soft = lines.find((l) => l.startsWith("- Soft note only"))!;
    expect(soft).toContain("week-end");
    expect(soft).toContain("never a 'regional' defect");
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
    expect(accept).toContain("coger (Spain only");
    for (const f of [
      "celular",
      "computadora",
      "ustedes for a group of peers (use vosotros)",
      "jugo",
      "papa (potato)",
      "ahorita",
      "frijoles",
      "manejar (to drive)",
    ]) {
      expect(flag).toContain(f);
      expect(accept).not.toContain(f);
    }
    expect(text).not.toContain("never vosotros or vos");
    // Spain has distinción: the course's seseo/yeísmo listening line must not reach a Spain journey.
    expect(text).not.toMatch(/seseo|yeísmo/);
    expect(text).toContain("distinción");
  });

  it("keeps every other line of the course checklist (register, agreement, accents)", () => {
    for (const course of ["fr", "es"] as const) {
      const variety = course === "fr" ? "fr-CA" : "es-ES";
      const text = rubric(course, "review", { variety });
      for (const l of LANGUAGE_CHECKLIST[course].filter(
        (x) => !x.startsWith("Variety:") && !(course === "es" && x.startsWith("Listening:")),
      )) {
        expect(text).toContain(l);
      }
    }
  });

  // golden: tests/fixtures/course-rubric-golden.json was computed by running main's rubric.ts and panel.ts (before the
  // variety parameter existed). Mutation: edit any course checklist line, or leak a variety line into the course
  // prompt, and these go red.
  const golden = JSON.parse(
    readFileSync(
      new URL("../../tests/fixtures/course-rubric-golden.json", import.meta.url),
      "utf8",
    ),
  ) as Record<string, string>;

  it("the course rubric and panel prompt, with no variety, are byte-for-byte what main produced", () => {
    expect(Object.keys(golden)).toHaveLength(6);
    expect(rubric("en")).toBe(golden["rubric en review"]);
    expect(rubric("fr")).toBe(golden["rubric fr review"]);
    expect(rubric("es")).toBe(golden["rubric es review"]);
    expect(rubric("fr", "verify")).toBe(golden["rubric fr verify"]);
    expect(rubric("fr", "review", { variety: undefined })).toBe(golden["rubric fr review"]);
    expect(systemPrompt("fr")).toBe(golden["panel fr"]);
    expect(systemPrompt("es")).toBe(golden["panel es"]);
  });

  it("a variety of the other course is refused", () => {
    expect(() => rubric("es", "review", { variety: "fr-CA" })).toThrow();
    expect(() => systemPrompt("fr", { variety: "es-ES" })).toThrow();
  });

  it("the panel takes the same variety, and without one is the course prompt", () => {
    expect(systemPrompt("fr", { variety: "fr-CA" })).toContain("fin de semaine");
    expect(systemPrompt("fr", { variety: "fr-CA" })).not.toContain("standard European French");
    expect(systemPrompt("es", { variety: "es-ES" })).toContain("vosotros");
    expect(systemPrompt("fr", { variety: "fr-CA" })).toContain(
      "Never flag a mere preference as 'regional'",
    );
  });

  it("each journey's variety belongs to its course", () => {
    for (const t of APPROVED) {
      if (t.variety === "en-GB") expect(t.course).toBe("en");
      else expect(VARIETY_RULES[t.variety].course).toBe(t.course);
    }
  });
});
