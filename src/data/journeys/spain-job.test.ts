import { describe, expect, it } from "vitest";
import { spainJob } from "./spain-job";

describe("spain-job", () => {
  it("pins the step keys, kinds, offsets and event kinds", () => {
    expect(spainJob.steps.map((s) => s.key)).toEqual([
      "room",
      "bank",
      "office",
      "firstday",
      "lunch",
      "oneone",
    ]);
    expect(spainJob.steps.map((s) => s.kind)).toEqual([
      "rehearsal",
      "rehearsal",
      "rehearsal",
      "rehearsal",
      "lesson",
      "rehearsal",
    ]);
    expect(spainJob.steps.map((s) => s.offsetDays)).toEqual([-30, -14, -5, 0, 3, 14]);
    expect(spainJob.steps.flatMap((s) => (s.kind === "rehearsal" ? [s.eventKind] : []))).toEqual([
      "housing",
      "appointment",
      "appointment",
      "first_day",
      "meeting",
    ]);
    expect(spainJob.dateLabel).toBe("Start date");
  });
});
