import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Hands-free on the one-shot exercises (owner answers 2026-12-02): every one-shot screen on iPhone and Android carries
 * the one shared switch and listens only while a word waits. Swift and Kotlin cannot be built on every machine, so these
 * read their sources; the behaviour itself is in the Kit and core unit tests.
 */
const text = (p: string) =>
  readFileSync(new URL(`../../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const IOS = "ios/LearnWithAlphonso/Sources/";
const AND = "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/ui/";

describe("iPhone: each one-shot screen has the shared switch and listens only while a word waits", () => {
  for (const file of [
    "PronunciationView.swift",
    "SayThePictureView.swift",
    "SpeakQuestionCard.swift",
    "RehearsalPhrasebookView.swift",
  ]) {
    it(`${file}`, () => {
      const t = text(IOS + file);
      expect(t).toContain("OneShotHandsFreeBar(");
      expect(t).toContain(".oneShotHandsFree(");
    });
  }

  it("the switch is one stored value, separate from calls, behind the same safety note", () => {
    const t = text(IOS + "OneShotHandsFreeViews.swift");
    expect(t).toContain("@AppStorage(OneShotHandsFreePreference.key)");
    expect(t).toContain("@AppStorage(HandsFreeCopy.noteSeenKey)");
    expect(t).not.toContain("HandsFreePreference()");
    expect(t).toContain("OneShotHandsFreeRule.shouldListen(");
    // The next word comes by itself after 2 seconds, and Reduce Motion waits for Next.
    expect(t).toContain("OneShotHandsFreeRule.autoAdvanceSeconds");
    expect(t).toContain("!reduceMotion");
  });

  it("backgrounding stops the loop and the auto-advance, and the phrasebook waits for Next with Reduce Motion", () => {
    const t = text(IOS + "OneShotHandsFreeViews.swift");
    expect(t).toContain("scenePhase == .active");
    const book = text(IOS + "RehearsalPhrasebookView.swift");
    expect(book).toContain("if reduceMotion { hfWaitingFrom = row; return }");
    expect(book).toContain("guard scenePhase == .active else { hfWaitingFrom = row; return }");
    expect(book).toContain(".disabled(!say.hearEnabled || hfListening)");
  });

  it("noise pauses instead of listening again, on every screen that grades a take", () => {
    for (const file of [
      "PronunciationView.swift",
      "SayThePictureView.swift",
      "SpeakQuestionCard.swift",
      "RehearsalPhrasebookView.swift",
    ]) {
      expect(text(IOS + file), file).toContain("handsFreeHeardNoWords()");
    }
  });

  it("the phrasebook loops back to the first row and says so", () => {
    const t = text(IOS + "RehearsalPhrasebookView.swift");
    expect(t).toContain("OneShotHandsFreeRule.nextLoopRow(");
    expect(t).toContain("OneShotHandsFreeCopy.loopBack");
    expect(t).toContain("AccessibilityNotification.Announcement(OneShotHandsFreeCopy.loopBack)");
  });
});

describe("Android: each one-shot screen has the shared switch and listens only while a word waits", () => {
  const files: Array<[string, string]> = [
    ["practice/PronunciationScreen.kt", "OneShotHandsFreeEffects("],
    ["practice/SayThePictureScreen.kt", "OneShotHandsFreeEffects("],
    ["lesson/SpeakQuestionCard.kt", "OneShotHandsFreeEffects("],
    ["rehearsal/RehearsalPhrasebook.kt", "OneShotHandsFreeEffects("],
  ];
  for (const [file, effects] of files) {
    it(file, () => {
      const t = text(AND + file);
      expect(t).toContain(effects);
      expect(t).toContain("OneShotHandsFreeBar(");
      expect(t).toMatch(/(handsFree|hf)\.onTurnEvent\(event\)/);
    });
  }

  it("the driver is the shared setting, half-duplex, with the call loop tuned for a short answer", () => {
    const t = text(AND + "practice/OneShotHandsFree.kt");
    expect(t).toContain("OneShotHandsFreePreference(SharedPrefsHandsFreeStore(it))");
    expect(t).toContain("HandsFreeLoop.Tuning.HECTOR");
    expect(t).toContain("OneShotHandsFreeRule.shouldListen(");
    expect(t).toContain("playing -> VoicePhase.SPEAKING");
    expect(t).toContain("OneShotHandsFreeRule.AUTO_ADVANCE_MS");
    // Screen-on only: it keeps the screen awake while listening, stops with the app, and pauses when audio is taken.
    expect(t).toContain("FLAG_KEEP_SCREEN_ON");
    expect(t).toContain("Lifecycle.Event.ON_STOP");
    expect(t).toContain("HandsFreeInterruption.pauses(change)");
  });

  it("the phrasebook loops back to the first row and says so", () => {
    const t = text(AND + "rehearsal/RehearsalPhrasebook.kt");
    expect(t).toContain("OneShotHandsFreeRule.nextLoopRow(");
    // Announced once, by the polite live region, not also by announceForAccessibility (TalkBack would say it twice).
    expect(t).toContain("OneShotHandsFreeCopy.LOOP_BACK, style = FootnoteType");
    expect(t).toContain("liveRegion = LiveRegionMode.Polite");
    expect(t).not.toContain("announceForAccessibility");
    // Reduce Motion, or the app out of the foreground, waits for Next; Hear cannot play over a listening row.
    expect(t).toContain("if (reduceMotion) { waitingFrom = row");
    expect(t).toContain("!(handsFreeActive && hfRow != null)");
  });

  it("review edge cases: a restored process asks for the word again, and a cancelled task cannot clear the hold", () => {
    const sir = text(AND + "practice/PronunciationScreen.kt");
    expect(sir).toContain("var saidIndex by remember { mutableStateOf(-1) }");
    expect(sir).not.toContain("saidIndex by rememberSaveable");
    const ios = text(IOS + "PronunciationView.swift");
    expect(ios).toContain("defer { if token == preparingToken, !holdsOpen { preparing = false } }");
    expect(ios).toContain("holdsOpen = true");
  });
});
