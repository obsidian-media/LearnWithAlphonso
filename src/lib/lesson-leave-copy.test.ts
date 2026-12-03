import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  LESSON_LEAVE_COPY,
  OUT_OF_HEARTS_NOT_NOW,
  PLACEMENT_LEAVE_COPY,
} from "./lesson-leave-copy";

/** The words every platform's tests read: tests/fixtures/lesson-leave-copy.json (byte-copied into the native suites). */
const fixture = JSON.parse(
  readFileSync(new URL("../../tests/fixtures/lesson-leave-copy.json", import.meta.url), "utf8"),
);

describe("the leave-confirmation words match the shared fixture", () => {
  it("lesson, placement and out-of-hearts", () => {
    expect(LESSON_LEAVE_COPY).toEqual(fixture.lessonLeave);
    expect(PLACEMENT_LEAVE_COPY).toEqual(fixture.placementLeave);
    expect(OUT_OF_HEARTS_NOT_NOW).toBe(fixture.outOfHeartsNotNow);
  });
});
