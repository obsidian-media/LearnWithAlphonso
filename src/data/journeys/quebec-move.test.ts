import { describe, expect, it } from "vitest";
import { quebecMove } from "./quebec-move";

describe("quebec-move", () => {
  it("pins the step keys, kinds, offsets and event kinds", () => {
    expect(quebecMove.steps.map((s) => s.key)).toEqual([
      "place",
      "bank",
      "counter",
      "clinic",
      "firstday",
      "chat",
    ]);
    expect(quebecMove.steps.map((s) => s.kind)).toEqual([
      "rehearsal",
      "rehearsal",
      "rehearsal",
      "rehearsal",
      "rehearsal",
      "lesson",
    ]);
    expect(quebecMove.steps.map((s) => s.offsetDays)).toEqual([-30, -10, 4, 12, 18, 21]);
    expect(quebecMove.steps.flatMap((s) => (s.kind === "rehearsal" ? [s.eventKind] : []))).toEqual([
      "housing",
      "appointment",
      "appointment",
      "appointment",
      "first_day",
    ]);
    expect(quebecMove.dateLabel).toBe("Move date");
  });
});
