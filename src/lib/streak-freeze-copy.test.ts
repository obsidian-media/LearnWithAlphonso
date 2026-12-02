import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FREEZE_FACTS,
  FREEZE_SAVED_DONE,
  FREEZE_SAVED_KICKER,
  FREEZE_SAVED_TITLE,
  FREEZE_SHEET_DONE,
  FREEZE_SHEET_SUBTITLE,
  FREEZE_SHEET_TITLE,
  freezeCountText,
  freezeSavedBody,
  nextFreezeMilestone,
  shouldShowFreezeSaved,
  zeroFreezesLine,
} from "./streak-freeze-copy";
import { computeStreakUpdate } from "./progress-math";

/** The words every platform's tests read: tests/fixtures/streak-freeze-copy.json (byte-copied into the native suites). */
const fixture = JSON.parse(
  readFileSync(new URL("../../tests/fixtures/streak-freeze-copy.json", import.meta.url), "utf8"),
);

describe("the streak-freeze words match the shared fixture", () => {
  it("sheet and saved-card strings and the four facts", () => {
    expect(FREEZE_SHEET_TITLE).toBe(fixture.sheetTitle);
    expect(FREEZE_SHEET_SUBTITLE).toBe(fixture.sheetSubtitle);
    expect(FREEZE_SHEET_DONE).toBe(fixture.sheetDone);
    expect(FREEZE_SAVED_KICKER).toBe(fixture.savedKicker);
    expect(FREEZE_SAVED_TITLE).toBe(fixture.savedTitle);
    expect(FREEZE_SAVED_DONE).toBe(fixture.savedDone);
    expect(FREEZE_FACTS.map(({ title, body }) => ({ title, body }))).toEqual(fixture.facts);
  });
  it.each(fixture.countCases as { freezes: number; text: string }[])(
    "count text $freezes",
    ({ freezes, text }) => {
      expect(freezeCountText(freezes)).toBe(text);
    },
  );
  it.each(fixture.zeroLineCases as { streak: number; line: string }[])(
    "zero line at streak $streak",
    ({ streak, line }) => {
      expect(zeroFreezesLine(streak)).toBe(line);
    },
  );
  it.each(
    fixture.savedBodyCases as {
      savedToday: boolean;
      streak: number;
      freezes: number;
      body: string;
    }[],
  )("saved body $body", (c) => {
    expect(freezeSavedBody(c)).toBe(c.body);
  });
});

describe("the facts the explainer states are what the server rule does", () => {
  const step = (last: string, today: string, streak: number, freezes: number) =>
    computeStreakUpdate({
      lastActiveDate: last,
      today,
      streak,
      longestStreak: streak,
      freezes,
      bridgeUtcDay: false,
    });
  it("one missed day with a freeze keeps the streak and uses the freeze", () => {
    expect(step("2026-11-18", "2026-11-20", 5, 2)).toMatchObject({ streak: 6, freezes: 1 });
  });
  it("two days in a row missed resets the streak even with freezes", () => {
    expect(step("2026-11-17", "2026-11-20", 5, 3)).toMatchObject({ streak: 1, freezes: 3 });
  });
  it("a freeze is earned on every 10th streak day", () => {
    for (const day of [10, 20, 30]) {
      expect(step("2026-11-19", "2026-11-20", day - 1, 0).freezes).toBe(1);
    }
    expect(step("2026-11-19", "2026-11-20", 10, 0).freezes).toBe(0);
  });
  it("the next milestone is the next multiple of 10 above the streak", () => {
    for (let streak = 0; streak < 60; streak++) {
      const milestone = nextFreezeMilestone(streak);
      expect(milestone % 10).toBe(0);
      expect(milestone).toBeGreaterThan(streak);
      // The server earns the freeze on exactly that day, and on none of the days in between.
      let freezes = 0;
      for (let s = streak; s < milestone; s++) {
        freezes += step("2026-11-19", "2026-11-20", s, 0).freezes;
      }
      expect(freezes).toBe(1);
    }
  });
});

describe("shouldShowFreezeSaved", () => {
  it("shows for a recorded spend this device has not dismissed", () => {
    expect(shouldShowFreezeSaved("2026-11-20", null)).toBe(true);
    expect(shouldShowFreezeSaved("2026-11-23", "2026-11-20")).toBe(true);
  });
  it("does not show with no recorded spend, or once that day is dismissed", () => {
    expect(shouldShowFreezeSaved(null, null)).toBe(false);
    expect(shouldShowFreezeSaved("2026-11-20", "2026-11-20")).toBe(false);
  });
});
