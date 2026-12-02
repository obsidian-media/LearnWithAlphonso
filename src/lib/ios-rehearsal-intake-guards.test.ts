import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * UI/UX audit 2026-12-02 (iOS P2-5, P2-6), owner "Go" on the batch plan. The Rehearsal intake's two text steps had no way
 * to put the keyboard away and Next sat under it, and the date pickers' tint put white text on gold (about 2:1). These
 * read the Swift sources, which cannot be built on every machine.
 */
const read = (f: string) =>
  readFileSync(
    new URL(`../../ios/LearnWithAlphonso/Sources/${f}`, import.meta.url),
    "utf8",
  ).replace(/\r\n/g, "\n");
const code = (s: string) => s.replace(/\/\/.*$/gm, "");
function between(text: string, start: string, end: string): string {
  const i = text.indexOf(start);
  expect(i, start).toBeGreaterThanOrEqual(0);
  const j = text.indexOf(end, i + start.length);
  expect(j, end).toBeGreaterThan(i);
  return text.slice(i, j);
}

describe("the Rehearsal intake keeps the way on above the keyboard", () => {
  const rehearsal = code(read("RehearsalViews.swift"));
  const intake = between(
    rehearsal,
    "struct RehearsalIntakeView: View {",
    "struct RehearsalPlanView",
  );

  it("both text fields share one focus, so the keyboard can be put away", () => {
    expect(intake).toContain("@FocusState private var fieldFocused: Bool");
    expect((intake.match(/\.focused\(\$fieldFocused\)/g) ?? []).length).toBe(2);
    expect(intake).toContain("ToolbarItemGroup(placement: .keyboard)");
    expect(intake).toContain('Button("Done") { fieldFocused = false }');
    expect(intake).toContain(".scrollDismissesKeyboard(.interactively)");
  });

  it("Next, Skip and Back sit in a bottom inset, not at the end of the scroll", () => {
    const scroll = between(intake, "ScrollView {", ".scrollDismissesKeyboard");
    expect(scroll).not.toContain("buttons");
    expect(intake).toMatch(
      /\.safeAreaInset\(edge: \.bottom, spacing: 0\) \{[\s\S]*?buttons[\s\S]*?\}/,
    );
  });

  it("moving between steps puts the keyboard away", () => {
    expect(intake).toContain(".onChange(of: step) { _, _ in fieldFocused = false }");
  });

  it("the worries field shows an example for the event kind chosen", () => {
    expect(intake).toContain("TextField(draft.worriesPlaceholder");
  });
});

describe("date pickers are tinted so the chosen day is readable", () => {
  for (const file of ["RehearsalViews.swift", "JourneyViews.swift"]) {
    it(`${file}: no date picker is tinted with the gold action colour`, () => {
      const text = code(read(file));
      // A picker's tint comes right after its style or its hidden label; white on the gold action colour is about 2:1.
      expect(text).not.toMatch(/\.labelsHidden\(\)\s*\.tint\(ds\.action\)/);
      expect(text).not.toMatch(/\.datePickerStyle\(\.(compact|graphical)\)\s*\.tint\(ds\.action\)/);
      expect(text).not.toMatch(
        /\.datePickerStyle\(\.graphical\)\.labelsHidden\(\)\.tint\(ds\.action\)/,
      );
      expect(text).toContain(".tint(ds.datePickerTint)");
    });
  }
});

describe("the date picker tint keeps the chosen day readable in every look", () => {
  it("comes from one helper that darkens the choice colour only as far as white digits need (Royal night's is 2.4:1)", () => {
    const helper = code(read("DesignSystem/DatePickerTint.swift"));
    expect(helper).toContain("ContrastDarken.brightness(");
    expect(helper).toContain("UIColor(choice)");
    const kit = readFileSync(
      new URL(
        "../../ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/ContrastDarken.swift",
        import.meta.url,
      ),
      "utf8",
    );
    expect(kit).toContain("minimum: Double = 4.5");
  });
  it.each(["RehearsalViews.swift", "JourneyViews.swift"])(
    "%s: every date picker uses it",
    (file) => {
      const text = code(read(file));
      expect(text).not.toMatch(/\.datePickerStyle\(\.(compact|graphical)\)\s*\.tint\(ds\.choice\)/);
      expect(text).not.toMatch(/\.labelsHidden\(\)\s*\.tint\(ds\.choice\)/);
      expect(text).toContain(".tint(ds.datePickerTint)");
    },
  );
});
