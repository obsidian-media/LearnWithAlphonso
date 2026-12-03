import { describe, expect, it } from "vitest";
import { PLACEMENT_BAR_MIN_PCT, placementBarPercent } from "./placement-bar";

describe("placementBarPercent", () => {
  it("shows a sliver at question 1 instead of an empty track", () => {
    expect(placementBarPercent(0, 15)).toBe(PLACEMENT_BAR_MIN_PCT);
    expect(PLACEMENT_BAR_MIN_PCT).toBeGreaterThan(0);
  });
  it("otherwise tracks answered over the most that could be asked", () => {
    expect(placementBarPercent(5, 10)).toBe(50);
    expect(placementBarPercent(10, 10)).toBe(100);
  });
  it("never goes past full, and survives a zero denominator", () => {
    expect(placementBarPercent(12, 10)).toBe(100);
    expect(placementBarPercent(0, 0)).toBe(PLACEMENT_BAR_MIN_PCT);
  });
});
