import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JOURNEYS } from "./journeys";
import { jobInterviewEn } from "./job-interview-en";
import { adviceFindings, templateStrings } from "./journey-advice";
import {
  findJourneyTemplate,
  journeyReviewKind,
  servedTemplates,
  validateTemplate,
} from "@/lib/journey-templates";

const RES = "ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/Resources";

describe("job-interview-en", () => {
  it("pins the step keys, kinds, offsets and event kinds", () => {
    expect(jobInterviewEn.steps.map((s) => s.key)).toEqual([
      "smalltalk",
      "aboutyou",
      "strengths",
      "salary",
      "followup",
    ]);
    expect(jobInterviewEn.steps.every((s) => s.kind === "rehearsal")).toBe(true);
    expect(jobInterviewEn.steps.map((s) => s.offsetDays)).toEqual([-7, -5, -3, -1, 1]);
    expect(
      jobInterviewEn.steps.flatMap((s) => (s.kind === "rehearsal" ? [s.eventKind] : [])),
    ).toEqual(["interview", "interview", "interview", "interview", "other"]);
    expect(jobInterviewEn.dateLabel).toBe("Interview date");
  });

  it("is British English for the English course, and passes validateTemplate", () => {
    expect([jobInterviewEn.course, jobInterviewEn.variety]).toEqual(["en", "en-GB"]);
    expect(jobInterviewEn.voiceHint).toEqual({ accent: "British" });
    expect(validateTemplate(jobInterviewEn)).toEqual([]);
    for (const s of jobInterviewEn.steps) {
      if (s.kind === "rehearsal") expect(s.content.tone).toContain("British English");
    }
  });

  it("is a draft with no review: it cannot be approved without a recorded review", () => {
    expect(jobInterviewEn.status).toBe("draft");
    expect(jobInterviewEn.review).toBeNull();
    expect(journeyReviewKind(jobInterviewEn.review)).toBeNull();
    // Mutation check on the right axis: flipping the status with no review is rejected by the validator.
    expect(validateTemplate({ ...jobInterviewEn, status: "approved" })).toContain(
      "approved needs a recorded review",
    );
  });

  it("is registered, and only a preview account on the English course is served it", () => {
    expect(findJourneyTemplate("job-interview-en")).toBe(jobInterviewEn);
    expect(JOURNEYS).toContain(jobInterviewEn);
    expect(servedTemplates("en", false).map((t) => t.id)).toEqual([]);
    expect(servedTemplates("en", true).map((t) => t.id)).toEqual(["job-interview-en"]);
    // Not offered on the other courses, even to a preview account.
    expect(servedTemplates("fr", true).map((t) => t.id)).not.toContain("job-interview-en");
    expect(servedTemplates("es", true).map((t) => t.id)).not.toContain("job-interview-en");
  });

  it("every helpsUnits id exists in the English curriculum", () => {
    const c = JSON.parse(readFileSync(`${RES}/curriculum-en.json`, "utf8")) as {
      units: { id: string }[];
    };
    const ids = new Set(c.units.map((u) => u.id));
    for (const s of jobInterviewEn.steps) {
      for (const u of s.helpsUnits) expect(ids.has(u), `${s.key}: unit ${u}`).toBe(true);
    }
  });

  it("has no advice pattern and no scripted entity, and names no figure", () => {
    expect(adviceFindings(jobInterviewEn)).toEqual([]);
    for (const s of templateStrings(jobInterviewEn)) {
      expect(s, "a digit followed by a currency").not.toMatch(/\d\s*(€|\$|£|CAD)|£\s*\d/);
    }
  });

  it("the English advice scan can fail: an inserted rule or a pay fact is flagged", () => {
    for (const line of [
      "You must bring two references",
      "It is illegal to ask about your age",
      "A fair salary is the average for the role",
      "The salary is £30,000",
    ]) {
      const t = structuredClone(jobInterviewEn);
      const step = t.steps.find((x) => x.key === "salary")!;
      if (step.kind !== "rehearsal") throw new Error("salary is a rehearsal step");
      step.content.coreExchanges[0] = line;
      expect(adviceFindings(t), line).toEqual([line]);
    }
  });
});
