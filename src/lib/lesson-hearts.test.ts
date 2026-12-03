import { describe, expect, it } from "vitest";
import { chargesHeart, hudHeartsFor } from "./lesson-hearts";

describe("hearts in the lesson follow the Pro check", () => {
  it("free: the count is shown and a wrong answer costs a heart", () => {
    expect(hudHeartsFor("free", 3)).toBe(3);
    expect(chargesHeart("free")).toBe(true);
  });

  it("Pro: unlimited (null) and nothing is charged", () => {
    expect(hudHeartsFor("pro", 3)).toBeNull();
    expect(chargesHeart("pro")).toBe(false);
  });

  it("while the check is loading, or if it failed: no count, no infinity, nobody is charged", () => {
    for (const state of ["loading", "error"] as const) {
      expect(hudHeartsFor(state, 3)).toBe("unknown");
      expect(chargesHeart(state)).toBe(false);
    }
  });
});
