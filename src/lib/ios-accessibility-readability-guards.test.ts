import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * UI/UX audit 2026-12-02 (iOS P2-8, P2-9, P2-10, P3-1, P3-3, P3-4, P3-5, P3-6), owner "Go" on the batch plan. These read
 * the Swift sources, which cannot be built on every machine, and pin what the audit found wrong.
 */
const ios = (p: string) =>
  readFileSync(new URL(`../../ios/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const app = (f: string) => ios(`LearnWithAlphonso/Sources/${f}`);
const code = (s: string) => s.replace(/\/\/.*$/gm, "");
function between(text: string, start: string, end: string): string {
  const i = text.indexOf(start);
  expect(i, start).toBeGreaterThanOrEqual(0);
  const j = text.indexOf(end, i + start.length);
  expect(j, end).toBeGreaterThan(i);
  return text.slice(i, j);
}

/** WCAG relative luminance and contrast of two 0xRRGGBB colours. */
const lum = (hex: number) => {
  const f = (c: number) =>
    c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4;
  return 0.2126 * f((hex >> 16) & 255) + 0.7152 * f((hex >> 8) & 255) + 0.0722 * f(hex & 255);
};
const contrast = (a: number, b: number) => {
  const [hi, lo] = lum(a) >= lum(b) ? [lum(a), lum(b)] : [lum(b), lum(a)];
  return (hi + 0.05) / (lo + 0.05);
};

describe("league badge text is readable on every tier colour (P2-9)", () => {
  const palette = code(app("LeagueTierPalette.swift"));
  const fill = (tier: string) => {
    const m = palette.match(new RegExp(`case "${tier}": return Color\\(hex: (0x[0-9A-Fa-f]+)\\)`));
    expect(m, tier).not.toBeNull();
    return Number(m![1]);
  };
  const text = between(
    palette,
    "static func textColor(for tier: String) -> Color {",
    "static func label",
  );

  it.each(["bronze", "silver", "sapphire", "ruby", "diamond"])("%s clears 4.5:1", (tier) => {
    const onBlack = new RegExp(String.raw`case[^\n]*"${tier}"[^\n]*: return \.black`).test(text);
    const ink = onBlack ? 0x000000 : 0xffffff;
    expect(contrast(ink, fill(tier)), `${tier} text`).toBeGreaterThanOrEqual(4.5);
  });

  it("the header badge uses it, not white", () => {
    const header = code(app("StatusHeaderView.swift"));
    const badge = between(header, "private func leagueBadge(", "\n    }\n");
    expect(badge).toContain("LeagueTierPalette.textColor(for: progress.leagueTier)");
    expect(badge).not.toContain("ds.onHero");
  });
});

describe("the path stop is a button when it opens something (P2-10)", () => {
  const path = code(app("PathViews.swift"));
  it("is a Button, not a tap gesture", () => {
    expect(path).not.toContain(".onTapGesture");
    const row = between(
      path,
      "private func stopRow(_ stop: PathStop)",
      "private func stopRowContent(",
    );
    expect(row).toContain(
      "if let destination = PathStopRouting.destination(for: stop.ref, done: done) {",
    );
    expect(row).toContain("Button {");
    expect(row).toContain(".buttonStyle(.plain)");
  });
});

describe("one-line limits give way at large Dynamic Type (P2-8, P3-6)", () => {
  it("the path item row wraps at accessibility sizes", () => {
    const path = code(app("PathViews.swift"));
    expect(path).toContain("@Environment(\\.dynamicTypeSize) private var dynamicType");
    expect(path).toContain(".lineLimit(dynamicType.isAccessibilitySize ? nil : 1)");
  });
  it("the Rehearsal call header, the call's title and the climb map's label allow two lines", () => {
    expect(code(app("RehearsalViews.swift"))).toContain(
      "Text(info.title).dsText(.questionSmall).lineLimit(dynamicType.isAccessibilitySize ? 3 : 2)",
    );
    const call = between(
      code(app("PracticeCallView.swift")),
      "Text(title)\n                        .dsText(.footnote)",
      ".foregroundStyle(ds.onHero)",
    );
    expect(call).toContain(".lineLimit(2)");
    const climb = between(
      code(app("LearnClimbMap.swift")),
      "Text(title)\n                    .dsText(.caption)",
      ".fixedSize()",
    );
    expect(climb).toContain(".lineLimit(2)");
  });
});

describe("a single heart is not '1 hearts' (P3-1)", () => {
  it("the out-of-hearts sheet and the lesson's hearts pill say it through one helper", () => {
    expect(app("OutOfHeartsSheet.swift")).toContain(
      ".accessibilityLabel(HeartsEconomy.countText(model.hearts))",
    );
    expect(app("LessonStageViews.swift")).toContain("HeartsEconomy.countText($0)");
    expect(app("OutOfHeartsSheet.swift")).not.toContain('" hearts")');
    const kit = ios("LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/HeartsEconomy.swift");
    expect(kit).toContain('"\\(count) \\(count == 1 ? "heart" : "hearts")"');
  });
});

describe("placeholders are readable (P3-3)", () => {
  it.each([
    "FirstRunFlowView.swift",
    "HectorParts.swift",
    "HelpChatView.swift",
    "LessonStageViews.swift",
    "PracticeReplyBar.swift",
  ])("%s: a field's prompt is not the faint ink", (file) => {
    expect(app(file)).not.toMatch(/prompt: Text\([^\n]*\)\.foregroundStyle\(ds\.inkFaint\)/);
    expect(app(file)).toMatch(/prompt: Text\([^\n]*\)\.foregroundStyle\(ds\.inkSoft\)/);
  });
});

describe("the quiet-hours line comes from the rules (P3-4)", () => {
  it("Settings does not type the times", () => {
    const section = app("NotificationSettingsSection.swift");
    expect(section).toContain("Text(NotificationPolicy.quietHoursLine)");
    expect(section).not.toContain("9:30");
    const kit = ios("LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/NotificationPolicy.swift");
    expect(kit).toContain("clockText(minute: quietStart)");
    expect(kit).toContain("clockText(minute: quietEnd)");
    expect(kit).toContain("\\(dailyCap) a day");
  });
});

describe("League's bar has one menu and an icon, and Duels is said with its icon (P3-5)", () => {
  it("League: Teams and Season share a menu, the recap is an icon with a spoken name", () => {
    const view = code(app("LeaderboardView.swift"));
    const bar = between(view, ".toolbar {", ".sheet(isPresented: $showingWeeklyRecap)");
    expect(bar).toContain("Menu {");
    expect(bar).toContain('Label("Teams"');
    expect(bar).toContain('Label("Season"');
    expect(bar).toContain(".labelStyle(.iconOnly)");
    expect(bar).toContain('.accessibilityLabel("Weekly recap")');
    expect((bar.match(/ToolbarItem\(/g) ?? []).length).toBe(2);
    expect(view).toContain(".navigationDestination(item: $destination)");
  });
  it("Friends: the Duels link carries its icon", () => {
    expect(code(app("FriendsView.swift"))).toContain(
      'Label("Duels", systemImage: "bolt.horizontal.fill").labelStyle(.titleAndIcon)',
    );
  });
});
