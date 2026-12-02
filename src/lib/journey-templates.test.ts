import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JOURNEYS } from "@/data/journeys/journeys";
import { testJourney } from "@/data/journeys/test-journey";
import {
  findJourneyTemplate,
  journeyReviewKind,
  journeyReviewLabel,
  servedTemplates,
  validateTemplate,
  type JourneyTemplate,
  type NativeReview,
} from "./journey-templates";

const clone = (t: JourneyTemplate = testJourney): JourneyTemplate => structuredClone(t);
const draft = (): JourneyTemplate => ({ ...clone(), status: "draft", review: null });
const aiPanel = (): JourneyTemplate => ({
  ...clone(),
  status: "approved",
  review: {
    kind: "ai-panel",
    report: "docs/content-review/journeys-ai-panel.md",
    date: "2026-12-03",
  },
});
const approved = (): JourneyTemplate => ({
  ...clone(),
  status: "approved",
  review: {
    drafter: "Claude",
    reviewerAgent: { name: "Reviewer", date: "2026-12-01" },
    native: { name: "A. Native", date: "2026-12-02" },
  },
});

describe("every template in the registry and the test placeholder is well formed", () => {
  it.each([...JOURNEYS, testJourney].map((t) => [t.id, t] as const))("%s", (_id, t) => {
    expect(validateTemplate(t)).toEqual([]);
  });

  it("the placeholder is a draft with no review, and is not in the registry", () => {
    expect(testJourney.status).toBe("draft");
    expect(testJourney.review).toBeNull();
    expect(JOURNEYS.map((t) => t.id)).not.toContain(testJourney.id);
  });

  it("registry ids are unique and every journey is a draft until a review is recorded", () => {
    const ids = JOURNEYS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of JOURNEYS) {
      if (t.status === "approved") expect(journeyReviewKind(t.review)).not.toBeNull();
    }
  });

  it("the placeholder's lessons and units exist in the French curriculum", () => {
    const fr = JSON.parse(
      readFileSync(
        new URL(
          "../../ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/Resources/curriculum-fr.json",
          import.meta.url,
        ),
        "utf8",
      ),
    ) as { units: { id: string; lessons: ({ id: string } | string)[] }[] };
    const units = new Set(fr.units.map((u) => u.id));
    const lessons = new Set(
      fr.units.flatMap((u) => u.lessons.map((l) => (typeof l === "string" ? l : l.id))),
    );
    for (const step of testJourney.steps) {
      for (const u of step.helpsUnits) expect(units.has(u)).toBe(true);
      if (step.kind === "lesson") for (const l of step.lessonIds) expect(lessons.has(l)).toBe(true);
    }
  });
});

describe("validateTemplate refuses what the authoring rules forbid", () => {
  const fails = (t: unknown, part: string) => {
    const errors = validateTemplate(t);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join(" | ")).toContain(part);
  };

  it("fewer than 4 or more than 8 steps", () => {
    const few = clone();
    few.steps = few.steps.slice(0, 3);
    fails(few, "steps");
    const many = clone();
    const extra = many.steps[0];
    many.steps = Array.from({ length: 9 }, (_, i) => ({ ...extra, key: `s${i}` }));
    fails(many, "steps");
  });

  it("step 1 must be a rehearsal step", () => {
    const t = clone();
    const lesson = t.steps.find((s) => s.kind === "lesson")!;
    t.steps = [lesson, ...t.steps.filter((s) => s !== lesson)];
    fails(t, "first step");
  });

  it("keys must be unique, and well formed", () => {
    const dup = clone();
    dup.steps[1].key = dup.steps[0].key;
    fails(dup, "unique");
    const bad = clone();
    bad.steps[1].key = "Bad Key";
    fails(bad, "key");
  });

  it("phrase, exchange and hard-moment counts", () => {
    const p = clone();
    const rs = p.steps[0];
    if (rs.kind !== "rehearsal") throw new Error("fixture");
    rs.content.keyPhrases = rs.content.keyPhrases.slice(0, 5);
    fails(p, "phrases");
    const p2 = clone();
    const r2 = p2.steps[0];
    if (r2.kind !== "rehearsal") throw new Error("fixture");
    r2.content.keyPhrases = [...r2.content.keyPhrases, ...r2.content.keyPhrases].slice(0, 11);
    fails(p2, "phrases");
    const e = clone();
    const re = e.steps[0];
    if (re.kind !== "rehearsal") throw new Error("fixture");
    re.content.coreExchanges = re.content.coreExchanges.slice(0, 4);
    fails(e, "exchanges");
    const h = clone();
    const rh = h.steps[0];
    if (rh.kind !== "rehearsal") throw new Error("fixture");
    rh.content.hardMoments = rh.content.hardMoments.slice(0, 2);
    fails(h, "hard moments");
  });

  it("a string over 200 characters, anywhere", () => {
    const t = clone();
    t.blurb = "x".repeat(201);
    fails(t, "200");
    const u = clone();
    const r = u.steps[0];
    if (r.kind !== "rehearsal") throw new Error("fixture");
    r.content.keyPhrases[0].meaning = "y".repeat(201);
    fails(u, "200");
    const ok = clone();
    ok.blurb = "x".repeat(200);
    expect(validateTemplate(ok)).toEqual([]);
  });

  it("a lesson step needs exactly three distinct lesson ids", () => {
    const t = clone();
    const l = t.steps.find((s) => s.kind === "lesson")!;
    if (l.kind !== "lesson") throw new Error("fixture");
    (l as { lessonIds: string[] }).lessonIds = l.lessonIds.slice(0, 2);
    fails(t, "lessonIds");
    const d = clone();
    const ld = d.steps.find((s) => s.kind === "lesson")!;
    if (ld.kind !== "lesson") throw new Error("fixture");
    ld.lessonIds = [ld.lessonIds[0], ld.lessonIds[0], ld.lessonIds[1]];
    fails(d, "lessonIds");
  });

  it("an event kind outside the seven", () => {
    const t = clone();
    const r = t.steps[0];
    if (r.kind !== "rehearsal") throw new Error("fixture");
    (r as { eventKind: string }).eventKind = "wedding";
    fails(t, "eventKind");
  });

  it("a variety that does not belong to the course; an English journey is en-GB; an unknown course fails", () => {
    const t = clone();
    t.variety = "es-ES";
    fails(t, "variety");
    const en = clone();
    en.course = "en";
    fails(en, "variety must be en-GB");
    en.variety = "en-GB";
    expect(validateTemplate(en)).toEqual([]);
    const fr = clone();
    fr.variety = "en-GB";
    fails(fr, "variety must be fr-CA");
    const de = clone();
    (de as { course: string }).course = "de";
    fails(de, "course must be en, fr or es");
  });

  it("approved with an AI-panel review passes; without a report path or a date it fails", () => {
    expect(validateTemplate(aiPanel())).toEqual([]);
    const noReport = aiPanel();
    noReport.review = { kind: "ai-panel", report: "", date: "2026-12-03" };
    fails(noReport, "report");
    const outsideDocs = aiPanel();
    outsideDocs.review = { kind: "ai-panel", report: "../secret.md", date: "2026-12-03" };
    fails(outsideDocs, "report");
    const noDate = aiPanel();
    noDate.review = { kind: "ai-panel", report: "docs/x.md", date: " " };
    fails(noDate, "date");
    const bogus = approved();
    (bogus.review as { kind?: string }).kind = "rubber-stamp";
    fails(bogus, "kind");
  });

  it("approved without a recorded review: no record, a native with no name or date", () => {
    const none = { ...approved(), review: null };
    fails(none, "review");
    const noNative = approved();
    noNative.review = { ...(noNative.review as NativeReview), native: null };
    fails(noNative, "recorded review");
    const noDate = approved();
    noDate.review = { ...(noDate.review as NativeReview), native: { name: "A. Native", date: "" } };
    fails(noDate, "recorded review");
    expect(validateTemplate(approved())).toEqual([]);
  });

  it("an id must be a slug of 2 to 40 characters (the SQL CHECK's range)", () => {
    for (const id of ["a", "A-b", "1abc", "has space", "x".repeat(41), ""]) {
      const t = clone();
      t.id = id;
      fails(t, "id");
    }
    for (const id of ["ab", "quebec-move", `a${"b".repeat(39)}`]) {
      const t = clone();
      t.id = id;
      expect(validateTemplate(t)).toEqual([]);
    }
  });

  it("is not a template at all", () => {
    for (const v of [null, undefined, 3, "x", [], {}])
      expect(validateTemplate(v).length).toBeGreaterThan(0);
  });
});

describe("servedTemplates (Review Focus 5: flag on, only drafts exist)", () => {
  it("excludes a draft for an ordinary learner", () => {
    expect(servedTemplates("fr", false, [draft()])).toEqual([]);
  });

  it("includes a draft for a preview account", () => {
    expect(servedTemplates("fr", true, [draft()]).map((t) => t.id)).toEqual([testJourney.id]);
  });

  it("always serves an approved journey, in the order of the list", () => {
    const a = approved();
    const b = { ...approved(), id: "second-one" };
    expect(servedTemplates("fr", false, [a, draft(), b]).map((t) => t.id)).toEqual([a.id, b.id]);
  });

  it("serves only the asked course, and nothing for English", () => {
    const es = { ...approved(), id: "es-one", course: "es" as const, variety: "es-ES" as const };
    expect(servedTemplates("fr", true, [approved(), es]).map((t) => t.id)).toEqual([
      testJourney.id,
    ]);
    expect(servedTemplates("es", true, [approved(), es]).map((t) => t.id)).toEqual(["es-one"]);
    expect(servedTemplates("en", true, [approved(), draft(), es])).toEqual([]);
  });

  it("an approved-looking template with neither review kind is not served as approved", () => {
    const sneaky = { ...approved(), review: null };
    expect(servedTemplates("fr", false, [sneaky])).toEqual([]);
    expect(servedTemplates("fr", true, [sneaky]).length).toBe(1);
    const noNative = approved();
    noNative.review = { ...(noNative.review as NativeReview), native: null };
    const hollowPanel = aiPanel();
    hollowPanel.review = { kind: "ai-panel", report: "", date: "" };
    expect(servedTemplates("fr", false, [noNative, hollowPanel])).toEqual([]);
  });

  it("an approved template with an AI-panel review is served to everyone, and is labelled AI-reviewed", () => {
    expect(servedTemplates("fr", false, [aiPanel()]).map((t) => t.id)).toEqual([testJourney.id]);
    expect(journeyReviewLabel(aiPanel().review)).toBe("AI-reviewed");
    expect(journeyReviewLabel(approved().review)).toBe("Reviewed by a native speaker");
    expect(journeyReviewLabel(null)).toBeNull();
    expect(journeyReviewLabel(draft().review)).toBeNull();
  });

  it("a draft is never served to a non-preview learner, even one carrying an AI-panel review", () => {
    const d = { ...aiPanel(), status: "draft" as const };
    expect(servedTemplates("fr", false, [d])).toEqual([]);
    expect(servedTemplates("fr", true, [d]).length).toBe(1);
  });

  it("the live registry never serves a non-preview learner a draft or an unreviewed template", () => {
    for (const course of ["en", "fr", "es"] as const) {
      for (const t of servedTemplates(course, false)) {
        expect(t.status).toBe("approved");
        expect(journeyReviewKind(t.review)).not.toBeNull();
      }
    }
    // flag on, only drafts exist: the default list serves an ordinary learner nothing
    if (JOURNEYS.every((t) => t.status === "draft")) {
      expect(servedTemplates("fr", false)).toEqual([]);
      expect(servedTemplates("es", false)).toEqual([]);
    }
  });
});

describe("findJourneyTemplate", () => {
  it("finds by id and answers null for an unknown id (a retired template must not throw)", () => {
    expect(findJourneyTemplate(testJourney.id, [testJourney])?.id).toBe(testJourney.id);
    expect(findJourneyTemplate("gone", [testJourney])).toBeNull();
  });
});
