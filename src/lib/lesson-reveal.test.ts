import { describe, expect, it } from "vitest";
import { answerRevealDelta } from "./lesson-reveal";

// A phone: the top bar ends at 72, the verdict sheet starts at 520.
const TOP = 72;
const BOTTOM = 520;

describe("answerRevealDelta", () => {
  it("does nothing when both rows already sit between the bar and the sheet", () => {
    expect(
      answerRevealDelta({ top: 200, bottom: 280 }, { top: 300, bottom: 380 }, TOP, BOTTOM),
    ).toBe(0);
  });

  it("scrolls down so the right answer clears the sheet", () => {
    expect(answerRevealDelta(null, { top: 560, bottom: 640 }, TOP, BOTTOM)).toBe(120);
  });

  it("keeps the wrong pick in view too when both fit", () => {
    // wrong at 90-170 (above the sheet), right at 560-640: scrolling 120 puts wrong at -30 (hidden), so both
    // do NOT fit in 448 px of room (90 to 640 is 550): the right answer wins.
    expect(
      answerRevealDelta({ top: 90, bottom: 170 }, { top: 560, bottom: 640 }, TOP, BOTTOM),
    ).toBe(120);
    // wrong at 400-480, right at 560-640: the pair spans 240 px, fits, scrolled by 120 both stay visible.
    expect(
      answerRevealDelta({ top: 400, bottom: 480 }, { top: 560, bottom: 640 }, TOP, BOTTOM),
    ).toBe(120);
  });

  it("scrolls up when the wrong pick is above the top bar and both fit", () => {
    // wrong at 20-100 (under the bar), right at 200-280: the pair fits, so scroll up 52 to reveal the wrong pick.
    expect(
      answerRevealDelta({ top: 20, bottom: 100 }, { top: 200, bottom: 280 }, TOP, BOTTOM),
    ).toBe(-52);
  });

  it("does nothing without a right answer on screen", () => {
    expect(answerRevealDelta({ top: 200, bottom: 280 }, null, TOP, BOTTOM)).toBe(0);
  });
});
