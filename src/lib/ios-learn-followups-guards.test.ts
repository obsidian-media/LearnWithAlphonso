import fs from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * iOS Learn follow-ups (after Option A): the course chip in the status row, the hero's compress-on-scroll, the return-to-
 * Learn animation, and five review nits. The Swift cannot run here, so the wiring is pinned from source; the logic itself
 * (scroll curve, map memory, refresh coalescing) is tested in the Kit (LearnFollowUpsTests).
 */
const read = (p: string) => fs.readFileSync(p, "utf8");
const IOS = "ios/LearnWithAlphonso/Sources";
const norm = (s: string) => s.replace(/\r\n/g, "\n");
/** The text from the first `a` to the next `b` after it ("" when either is missing). */
function between(text: string, a: string, b: string): string {
  const i = text.indexOf(a);
  if (i < 0) return "";
  const j = text.indexOf(b, i + a.length);
  return j < 0 ? "" : text.slice(i, j);
}

const browser = norm(read(`${IOS}/LessonBrowserView.swift`));
const status = norm(read(`${IOS}/StatusHeaderView.swift`));
const map = norm(read(`${IOS}/LearnClimbMap.swift`));
const hub = norm(read(`${IOS}/RehearsalHub.swift`));
const profile = norm(read(`${IOS}/ProfileHubView.swift`));
const scroll = norm(read(`${IOS}/LearnHeroScroll.swift`));

describe("course chip in the status row", () => {
  it("every layout of the ViewThatFits carries the chip, so each still fits it", () => {
    const fits = between(
      status,
      "ViewThatFits(in: .horizontal) {",
      "// The greeting that used to be",
    );
    expect(fits.match(/courseChip/g)?.length).toBe(3);
  });
  it("the chip is a Menu with a minimum touch height, and shows before the first sync too", () => {
    const chip = between(status, "struct CourseChip", "\n}\n");
    expect(chip).toContain("Menu {");
    expect(chip).toContain("minHeight: AlphonsoDS.Space.minTouch");
    expect(status).toContain("if progress == nil, let course {");
  });
  it("Learn passes its course binding and no longer has the toolbar picker", () => {
    expect(between(browser, "StatusHeaderView(progress:", ".listRowInsets")).toContain(
      "course: $activeCourse.course",
    );
    expect(browser).not.toContain("CoursePicker(");
    expect(browser).not.toContain(".topBarLeading");
  });
});

describe("hero compress-on-scroll", () => {
  it("reads the list offset with onScrollGeometryChange on iOS 18 and a GeometryReader preference before", () => {
    expect(scroll).toContain("onScrollGeometryChange(for: CGFloat.self)");
    expect(scroll).toContain("PreferenceKey");
    expect(scroll).toContain("GeometryReader");
  });
  it("uses the Kit curve, which returns the hero at rest under Reduce Motion", () => {
    expect(scroll).toContain(
      "LearnHeroCompress.values(offset: Double(scroll.offset), reduceMotion: reduceMotion)",
    );
    expect(scroll).toContain("@Environment(\\.accessibilityReduceMotion)");
  });
  it("the list reads the offset and only the hero is compressed", () => {
    expect(browser).toContain(".modifier(LearnHeroScrollReader(scroll: heroScroll))");
    expect(between(browser, "private func heroRow(", "private var canPresentPathReady")).toContain(
      ".modifier(LearnHeroCompressModifier(scroll: heroScroll))",
    );
  });
});

describe("return-to-Learn animation", () => {
  it("starts from what the map last drew, then moves to the real count", () => {
    expect(map).toContain(
      "memory.startCount(userID: userID, unitID: climb.unitID, done: climb.strip.done)",
    );
    expect(map).toContain(
      "LearnClimbMapMemory.memory.record(userID: userID, unitID: climb.unitID, done: done)",
    );
    expect(map).toContain(
      "withAnimation(.easeInOut(duration: 0.9).delay(delay)) { shownDone = done }",
    );
  });
  it("waits for Learn's own covered state, not the list row's onDisappear", () => {
    expect(map).toContain("if !covered { settleDrawnState(animatedAfter: 0.1) }");
    expect(map).toContain(".onChange(of: covered)");
    expect(map).not.toContain("onDisappear");
    expect(browser).toContain("covered: !learnVisible || openedLesson != nil");
    expect(browser).toContain(".onDisappear { learnVisible = false }");
  });
  it("the memory is per account, and a sign-out empties it", () => {
    expect(browser).toContain("userID: session.userID");
    expect(norm(read(`${IOS}/Session.swift`))).toContain("LearnClimbMapMemory.memory.reset()");
    expect(scroll).toContain("LearnHeroCompress.clamped(offset:");
  });
  it("is skipped under Reduce Motion (the drawn count is the real one, the badge does not pop)", () => {
    expect(map).toContain("reduceMotion ? doneCount : min(shownDone, doneCount)");
    expect(between(map, "private struct PopIn", "\n}\n")).toContain("!reduceMotion");
  });
  it("draws the gold trail to the drawn count and pops the finished node's check", () => {
    expect(map).toContain("LearnMapMemory.trailFraction(");
    expect(map).toContain("pop: justFinished.contains(index)");
  });
});

describe("review nits", () => {
  it("the path-ready watchdog looks again before putting the sheet away", () => {
    const task = between(
      browser,
      "private func presentPathReadyIfNew()",
      "/// Recorded when the sheet",
    );
    expect(task).toContain("for _ in 0..<PathReadySheet.watchdogChecks");
    expect(task).not.toContain("Task.sleep(for: .seconds(2))");
    expect(task).toMatch(/pathReadyAppeared \{ return \}/);
  });
  it("the weekly section shows when the overview failed to load", () => {
    const failed = between(
      profile,
      "} else if loadFailed {",
      "/// The row that opens a full screen",
    );
    expect(failed).toContain("ProfileWeeklySection(");
  });
  it("pull to refresh reads the overview and the weekly numbers in parallel", () => {
    const refresh = between(profile, ".refreshable {", "// The card depends on Pro");
    expect(refresh).toContain("async let overviewRead: Void = load()");
    expect(refresh).toContain("async let weeklyRead: Void");
  });
  it("climbMap is computed once per render, not in the fold loop", () => {
    expect(browser).toContain("let climb = climbMap");
    const loop = between(browser, "ForEach(foldRows, id: \\.key)", "if hiddenFoldRooms > 0");
    expect(loop).toContain("climb == nil"); // the region is really the fold loop, and it reads the one value
    expect(loop).not.toContain("climbMap");
    expect((browser.match(/\bclimbMap\b/g) ?? []).length).toBe(2); // its declaration and the one read
  });
  it("overlapping hub refreshes go through the coalescer, forced ones re-run after", () => {
    expect(hub).toContain("coalescer.request(force: force)");
    expect(hub).toContain("while coalescer.finish()");
  });
});
