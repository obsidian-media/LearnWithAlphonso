import { describe, expect, it } from "vitest";
import { spainJob } from "./spain-job";

describe("spain-job", () => {
  it("pins the step keys, kinds, offsets and event kinds", () => {
    expect(spainJob.steps.map((s) => s.key)).toEqual([
      "room",
      "firstday",
      "bank",
      "office",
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
    expect(spainJob.steps.map((s) => s.offsetDays)).toEqual([-30, 0, 1, 2, 3, 14]);
    expect(spainJob.steps.flatMap((s) => (s.kind === "rehearsal" ? [s.eventKind] : []))).toEqual([
      "housing",
      "first_day",
      "appointment",
      "appointment",
      "meeting",
    ]);
    expect(spainJob.dateLabel).toBe("Start date");
  });
});
