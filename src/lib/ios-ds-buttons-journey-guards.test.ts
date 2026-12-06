import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * UI/UX audit 2026-12-02 (iOS P2-1, P2-11, P2-12), owner "Go" on the batch plan. These read the Swift sources, which
 * cannot be built on every machine, and pin what the audit found wrong:
 *  - Journeys, Rehearsals, the paywall CTA, the share sheet and the path cards used the old navy/coral
 *    `.alphonsoPrimary/Secondary/Ember` buttons instead of the gold design-system `.dsButton`;
 *  - the journey states "signed out", "journey is in another course" and "nothing available" were text with no action;
 *  - the share sheet's close button said "Not now", and Stop sharing, which kills the link for everyone who has it,
 *    needed no confirmation.
 */
const read = (p: string) =>
  readFileSync(
    new URL(`../../ios/LearnWithAlphonso/Sources/${p}`, import.meta.url),
    "utf8",
  ).replace(/\r\n/g, "\n");
const code = (s: string) => s.replace(/\/\/.*$/gm, "");
/** The text from `start` up to (not including) `end`. */
function between(text: string, start: string, end: string): string {
  const i = text.indexOf(start);
  expect(i, start).toBeGreaterThanOrEqual(0);
  const j = text.indexOf(end, i + start.length);
  expect(j, end).toBeGreaterThan(i);
  return text.slice(i, j);
}

describe("the gold design-system buttons, not the old navy and coral ones", () => {
  for (const file of [
    "RehearsalViews.swift",
    "JourneyViews.swift",
    "PaywallView.swift",
    "JourneyShareSheet.swift",
    "PathViews.swift",
    "PracticePlanSection.swift",
    "PathReadySheetView.swift",
  ]) {
    it(`${file} has no legacy button style`, () => {
      expect(code(read(file))).not.toMatch(/\.alphonso(Primary|Secondary|Ember)\b/);
    });
  }

  it("the paywall's purchase button is the gold primary", () => {
    expect(code(read("PaywallView.swift"))).toContain(".buttonStyle(.dsButton())");
  });
});

describe("journey states that ended in text now say what to do", () => {
  const views = code(read("JourneyViews.swift"));

  it("signed out and another course offer Close, nothing available offers Try again", () => {
    const signIn = between(views, "case .signIn:", "case .error:");
    expect(signIn).toContain("JourneyText.text(.commonClose)");
    expect(signIn).toContain("Button(");
    const other = between(views, "case .otherCourse(let other, _):", "case .nothingAvailable:");
    expect(other).toContain("JourneyText.text(.commonClose)");
    expect(other).toContain("Button(");
    const nothing = between(views, "case .nothingAvailable:", "case .pick(let offers):");
    expect(nothing).toContain("JourneyText.text(.retry)");
    expect(nothing).toContain("await model.refresh()");
  });
});

describe("the share sheet", () => {
  const sheet = code(read("JourneyShareSheet.swift"));

  it("closes with Close, not Not now", () => {
    const actions = between(sheet, "private var actions: some View", "\n    }\n}");
    expect(actions).toContain(
      "Button(JourneyText.text(.commonClose)) { clearOurClip(); share.close(); onClose() }",
    );
    expect(actions).not.toContain("Button(JourneyText.text(.pickNotNow)) { share.close()");
  });

  it("asks before it stops sharing, and only the confirmation stops it", () => {
    const actions = between(sheet, "private var actions: some View", "\n    }\n}");
    expect(actions).toContain("Button(JourneyText.text(.shareStop)) { confirmingStop = true }");
    expect(actions).not.toContain("share.stop()");
    const dialog = between(sheet, ".alphonsoChoiceDialog(", "\n    }\n");
    expect(dialog).toContain("isPresented: $confirmingStop");
    expect(dialog).toContain("role: .destructive) { Task { await share.stop() } }");
  });
});

describe("no legacy button style is left on the iPhone (review follow-up)", () => {
  it.each(["LessonPlayerView.swift", "ProPaywallParts.swift", "RehearsalPartnerSheet.swift"])(
    "%s has no legacy button style",
    (file) => {
      expect(code(read(file))).not.toMatch(/\.alphonso(Primary|Secondary|Ember)\b/);
    },
  );
});

describe("the Stop sharing question is one copy line (review follow-up)", () => {
  it("is a shared copy key, so a language that spaces its question mark can say it", () => {
    const sheet = code(read("JourneyShareSheet.swift"));
    expect(sheet).toContain(".alphonsoChoiceDialog(JourneyText.text(.shareStopConfirm)");
    expect(sheet).not.toMatch(/JourneyText\.text\(\.shareStop\) \+ "\?"/);
    const copy = JSON.parse(
      readFileSync(new URL("../../tests/fixtures/journey-copy.json", import.meta.url), "utf8"),
    ) as Record<string, string>;
    expect(copy.share_stop_confirm).toBe("Stop sharing?");
  });
});
