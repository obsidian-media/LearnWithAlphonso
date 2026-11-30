import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { testJourney } from "@/data/journeys/test-journey";
import { buildShareView, validShareLabel, type ShareRow } from "./journey-share";
import type { JourneyTemplate } from "./journey-templates";

/* eslint-disable @typescript-eslint/no-explicit-any -- the fixture is loose JSON */
const fixture = JSON.parse(
  readFileSync(path.join(process.cwd(), "tests/fixtures/journey-share-cases.json"), "utf8"),
) as any;

describe("buildShareView over the shared cases", () => {
  it("names the placeholder template the cases are written against", () => {
    expect(fixture.template).toBe(testJourney.id);
  });

  it.each(fixture.cases.map((c: any) => [c.name, c]) as [string, any][])("%s", (_name, c: any) => {
    expect(buildShareView(c.row as ShareRow, testJourney)).toEqual(c.expected);
  });

  it("never included: the view of a row full of learner words equals the view of the clean row", () => {
    const dirty = fixture.cases.find((c: any) => c.name.startsWith("never included"));
    const clean = structuredClone(dirty.row);
    for (const k of ["said", "corrections", "email", "durationMs", "streak", "outcome"])
      delete clean[k];
    for (const s of clean.steps) {
      for (const k of ["said", "corrections", "durationMs", "outcome"]) delete s[k];
    }
    expect(buildShareView(dirty.row, testJourney)).toEqual(buildShareView(clean, testJourney));
    const text = JSON.stringify(buildShareView(dirty.row, testJourney));
    for (const word of ["50k", "secret", "learner@example.com", "91000", "hard", "12"]) {
      expect(text.includes(word), word).toBe(false);
    }
  });

  it("shows no lesson step and nothing about a retired step", () => {
    const view = buildShareView(fixture.cases[0].row, testJourney);
    expect(view.steps?.map((s) => s.title)).not.toContain("Test step C");
  });
});

describe("phrases", () => {
  const distinct: JourneyTemplate = {
    ...testJourney,
    steps: testJourney.steps.map((s, i) =>
      s.kind === "rehearsal"
        ? {
            ...s,
            content: {
              ...s.content,
              keyPhrases: s.content.keyPhrases.map((p, j) => ({
                text: `s${i}-p${j}`,
                meaning: `secret meaning ${i}${j}`,
              })),
            },
          }
        : s,
    ),
  };
  const row = (steps: unknown[], include_phrases = true): ShareRow => ({
    label: "Sam",
    template_id: distinct.id,
    anchor_date: null,
    include_stages: true,
    include_phrases,
    steps,
  });

  it("returns at most five, in plan order, from started steps only, and never the meanings", () => {
    const view = buildShareView(
      row([
        { key: "testb", stages_done: 0, started: true },
        { key: "testd", stages_done: 0, started: true },
      ]),
      distinct,
    );
    expect(view.phrases).toEqual(["s1-p0", "s1-p1", "s1-p2", "s1-p3", "s1-p4"]);
    expect(JSON.stringify(view)).not.toContain("meaning");
  });

  it("an untouched step contributes nothing, a step with a stage done counts as started", () => {
    expect(buildShareView(row([]), distinct).phrases).toEqual([]);
    expect(
      buildShareView(row([{ key: "testd", stages_done: 1, started: false }]), distinct).phrases,
    ).toEqual(["s3-p0", "s3-p1", "s3-p2", "s3-p3", "s3-p4"]);
  });

  it("is empty when the learner turned phrases off", () => {
    expect(
      buildShareView(row([{ key: "testa", stages_done: 3, started: true }], false), distinct)
        .phrases,
    ).toEqual([]);
  });
});

describe("the label is held verbatim (escaping is the page's job)", () => {
  it("a label with markup characters is not altered or dropped by the view", () => {
    const view = buildShareView(
      { label: "<b>x</b>", template_id: "test-journey", steps: [] },
      testJourney,
    );
    expect(view.label).toBe("<b>x</b>");
  });
});

describe("validShareLabel", () => {
  it.each(fixture.labels.valid as string[])("accepts %j", (label: string) => {
    expect(validShareLabel(label)).toEqual({ ok: true, value: label.trim() });
  });
  it.each(fixture.labels.invalid as string[])("rejects %j", (label: string) => {
    expect(validShareLabel(label)).toEqual({ ok: false });
  });
  it("accepts 24 characters and rejects 25", () => {
    expect(validShareLabel(fixture.labelCounts["24"]).ok).toBe(true);
    expect(validShareLabel(fixture.labelCounts["25"]).ok).toBe(false);
  });
  it("counts characters, not UTF-16 units", () => {
    expect(validShareLabel("é".repeat(24)).ok).toBe(true);
    expect(validShareLabel("é".repeat(25)).ok).toBe(false);
  });
  it("trims, and treats blank as the empty label", () => {
    expect(validShareLabel("   ")).toEqual({ ok: true, value: "" });
    expect(validShareLabel("  Sam ")).toEqual({ ok: true, value: "Sam" });
  });
  it("rejects a non-string", () => {
    expect(validShareLabel(5 as unknown as string)).toEqual({ ok: false });
  });
});
