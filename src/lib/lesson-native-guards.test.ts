import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Text-level guards for lesson behaviours the Swift and Kotlin unit tests cannot reach (SwiftUI and Compose views are
 * built in CI only). Each reads the native source and fails when the property is lost. They do not run the native
 * code: the iOS and Android CI builds are the signal that it compiles, and a device pass is the signal that it works.
 */
const IOS = "../../ios/LearnWithAlphonso/Sources/";
const ANDROID =
  "../../android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/ui/";
const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");

/** The body of `struct name` / `fun name` up to the next top-level declaration. */
function section(src: string, startMarker: string, endMarker: string): string {
  const a = src.indexOf(startMarker);
  expect(a, `${startMarker} exists`).toBeGreaterThanOrEqual(0);
  const b = src.indexOf(endMarker, a + startMarker.length);
  return src.slice(a, b === -1 ? undefined : b);
}

describe("iOS typed answers are not rewritten (audit P1-3)", () => {
  it("the lesson's LessonTextField turns autocorrect and auto-capital off", () => {
    const field = section(
      read(`${IOS}LessonStageViews.swift`),
      "struct LessonTextField",
      "/// A small card",
    );
    expect(field).toContain(".autocorrectionDisabled()");
    expect(field).toContain(".textInputAutocapitalization(.never)");
    expect(field).toContain(".submitLabel(.done)");
  });

  it("the placement translate field does too", () => {
    const src = read(`${IOS}PlacementView.swift`);
    const at = src.indexOf('"Write your answer"');
    expect(at).toBeGreaterThan(0);
    const field = src.slice(at, at + 600);
    expect(field).toContain(".autocorrectionDisabled()");
    expect(field).toContain(".textInputAutocapitalization(.never)");
  });
});

describe("iOS leaving (audit P1-2, P1-6, P3-8, P2-7)", () => {
  it("the lesson's three close buttons go through the confirmation, never straight to dismiss", () => {
    const src = read(`${IOS}LessonPlayerView.swift`);
    expect(src).toContain("onClose: requestClose");
    expect(src).not.toMatch(/onClose: \{ dismiss\(\) \}/);
    expect(src).toContain("LessonLeaveCopy.lesson.title");
  });

  it("walking away from placement in Learn and Hector does not mark it taken", () => {
    for (const file of ["LessonBrowserView.swift", "HectorView.swift"]) {
      const src = read(`${IOS}${file}`);
      const at = src.indexOf("PlacementView(contentStore:");
      expect(at, `${file} hosts PlacementView`).toBeGreaterThan(0);
      const call = src.slice(at, at + 520);
      const exit = call.slice(call.indexOf("onExit:"), call.indexOf("}) {"));
      expect(exit).toContain("onExit:");
      expect(exit).not.toContain("placementTaken = true");
      // ... while finishing still does.
      expect(call.slice(call.indexOf("}) {"))).toContain("placementTaken = true");
    }
  });

  it("the out-of-hearts sheet has Not now and cannot be swiped away", () => {
    const src = read(`${IOS}OutOfHeartsSheet.swift`);
    expect(src).toContain("LessonLeaveCopy.outOfHeartsNotNow");
    expect(src).toContain(".interactiveDismissDisabled(true)");
  });
});

describe("Android lesson (audit A-06, A-07, A-13, A-14)", () => {
  it("system Back and the X ask before leaving a lesson and a placement test", () => {
    const lesson = read(`${ANDROID}lesson/LessonScreen.kt`);
    expect(lesson).toContain("BackHandler(enabled = inLesson");
    expect(lesson).toContain("LessonLeaveCopy.LESSON.title");
    const placement = read(`${ANDROID}placement/PlacementScreen.kt`);
    expect(placement).toContain("BackHandler(enabled = !state.done");
    expect(placement).toContain("LessonLeaveCopy.PLACEMENT.title");
  });

  it("the reorder sentence survives rotation (saved, not just remembered)", () => {
    const src = read(`${ANDROID}lesson/LessonStageQuestion.kt`);
    const at = src.indexOf("var order by");
    expect(src.slice(at, at + 120)).toContain("rememberSaveable");
  });

  it("typed text stays readable to TalkBack in the lesson and Hector fields", () => {
    expect(read(`${ANDROID}lesson/LessonStage.kt`)).toContain(
      'FieldDescription.describe("Your answer", value)',
    );
    expect(read(`${ANDROID}hector/HectorShell.kt`)).toContain(
      'FieldDescription.describe("Message Hector", text)',
    );
  });

  it("the reorder hint is not ink-faint", () => {
    const line = read(`${ANDROID}lesson/LessonStage.kt`)
      .split("\n")
      .find((l) => l.includes("Tap the words below in order"))!;
    expect(line).not.toContain("inkFaint");
  });
});

describe("the lesson follows the theme on Android (owner, 2026-12-02: 'lesson should follow the theme and go dark also', then 'Approve')", () => {
  it("the lesson and Practice are no longer pinned to the light values", () => {
    expect(read(`${ANDROID}lesson/LessonScreen.kt`)).not.toContain("LessonLightScope(");
    expect(read(`${ANDROID}practice/PracticeHubScreen.kt`)).not.toContain(
      "AlphonsoTokens.colors(palette, false)",
    );
  });

  it("night dims only the painting, adds Alphonso's rim light, and outlines use the edge token", () => {
    const stage = read(`${ANDROID}lesson/LessonStage.kt`);
    expect(stage).toContain("ColorFilter.colorMatrix(NIGHT_ROOM_MATRIX)");
    expect(stage).toContain("ColorFilter.tint(ds.choice, BlendMode.SrcIn)");
    expect(stage).toContain("val night = ds.surface == AlphonsoTokens.royalNight.surface");
    expect(stage).toContain(".border(2.dp, ds.edge,");
  });
});

describe("the first run follows the theme on iOS and Android (owner, 2026-12-02: 'yes' to 'Should first run go dark like lessons?')", () => {
  it("iOS: the first-run flow and the profile editor are no longer pinned light, and the room takes the night treatment", () => {
    expect(read(`${IOS}FirstRunParts.swift`)).not.toMatch(/^\s*\.lessonLightScope\(\)/m);
    expect(read(`${IOS}ProfileAboutYouView.swift`)).not.toMatch(/^\s*\.lessonLightScope\(\)/m);
    const parts = read(`${IOS}FirstRunParts.swift`);
    expect(parts).toContain(".brightness(night ? -0.25 : 0)");
    expect(parts).toContain("night ? ds.choice.opacity(0.38) : .clear");
    expect(parts).toContain("strokeBorder(selected ? ds.choice : ds.edge, lineWidth: 2)");
  });

  it("Android: RootScreen no longer wraps the first run in LessonLightScope, and the room is dimmed in night", () => {
    expect(read(`${ANDROID}RootScreen.kt`)).not.toContain("LessonLightScope(");
    const parts = read(`${ANDROID}firstrun/FirstRunParts.kt`);
    expect(parts).toContain("ColorFilter.colorMatrix(NIGHT_ROOM_MATRIX)");
    expect(parts).toContain("val night = ds.surface == AlphonsoTokens.royalNight.surface");
    expect(parts).toContain(".border(2.dp, ds.edge,");
  });
});

describe("lesson follow-ups after review (#880, #881)", () => {
  it("Android's LessonScreen reads DS tokens, not the legacy palette (it was illegible in night)", () => {
    const src = read(`${ANDROID}lesson/LessonScreen.kt`);
    expect(src).not.toContain("AlphonsoColor.palette");
    expect(src).not.toContain("palette.ink");
    expect(src).not.toContain("palette.moss");
  });

  it("typed-answer placeholders are inkSoft on iOS and Android (inkFaint was only just passing), as on web", () => {
    expect(read(`${IOS}LessonStageViews.swift`)).toContain(
      "prompt: Text(placeholder).foregroundStyle(ds.inkSoft)",
    );
    expect(read(`${ANDROID}lesson/LessonStage.kt`)).toContain(
      "Text(placeholder, style = AnswerType, color = ds.inkSoft)",
    );
  });

  it("the iOS typed-answer field drops the keyboard on Return and has a Done button for the multi-line field", () => {
    const field = section(
      read(`${IOS}LessonStageViews.swift`),
      "struct LessonTextField",
      "/// A small card",
    );
    expect(field).toContain(".onSubmit { focused = false }");
    expect(field).toContain("ToolbarItemGroup(placement: .keyboard)");
  });
});

describe("first-launch notification screen and profile editor (review of #889)", () => {
  it("iOS and Android give Alphonso the night rim light on the first-launch screen", () => {
    const ios = read(`${IOS}FirstLaunchNotificationView.swift`);
    expect(ios).toContain("night ? ds.choice.opacity(0.38) : .clear");
    expect(ios).toContain("usesNight(deviceDark: colorScheme == .dark)");
    const android = read(`${ANDROID}onboarding/FirstLaunchNotificationScreen.kt`);
    expect(android).toContain("ds.surface == AlphonsoTokens.royalNight.surface");
    expect(android).toContain("ColorFilter.tint(ds.choice, BlendMode.SrcIn)");
  });

  it("Android's profile hub and Settings (avatar picker included) follow the theme (owner: 'settings should follow the theme too')", () => {
    expect(read(`${ANDROID}profile/ProfileHubScreen.kt`)).not.toContain("LessonLightScope(");
    expect(read(`${ANDROID}settings/SettingsScreen.kt`)).not.toContain("LessonLightScope");
  });

  it("nothing is pinned light any more: the light scope is deleted on Android and iOS", () => {
    expect(read(`${ANDROID}lesson/LessonStage.kt`)).not.toContain("fun LessonLightScope");
    expect(read(`${IOS}LessonStageViews.swift`)).not.toContain("func lessonLightScope");
    expect(read(`${IOS}LessonStageViews.swift`)).not.toContain("struct LessonLightScope");
  });

  it("the iOS avatar ring uses the edge token", () => {
    expect(read(`${IOS}FirstRunParts.swift`)).toContain("strokeBorder(on ? ds.brand : ds.edge");
  });
});
