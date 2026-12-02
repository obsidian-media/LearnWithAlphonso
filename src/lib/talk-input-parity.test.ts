import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as web from "./talk-input";

/**
 * Owner decision 2026-12-02, answering whether to add a tap alternative to hold-to-talk: "yes and also we should add
 * hands free option too , no ?". Every talk button is hold-to-talk OR tap to start and tap to stop, with ONE set of
 * words on all three platforms. The Swift and Kotlin cannot be built on every machine, so this reads their sources:
 * the strings must match the web's, and each talk button must keep the latch rule.
 */
const root = path.resolve(import.meta.dirname, "../..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
const code = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

const SWIFT = "ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/TalkInput.swift";
const KOTLIN =
  "android/LearnWithAlphonso/core/src/main/kotlin/com/obsidianmedia/learnwithalphonso/core/logic/TalkInput.kt";
const IOS_BUTTON = "ios/LearnWithAlphonso/Sources/VoiceSession.swift";
const APP = "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso";
const ANDROID_BUTTON = `${APP}/audio/HoldToTalkButton.kt`;
const ANDROID_CALL = `${APP}/ui/practice/call/PracticeCallScreen.kt`;

function swiftString(name: string): string {
  const m = code(SWIFT).match(
    new RegExp(String.raw`public static let ${name} = "((?:[^"\\]|\\.)*)"`),
  );
  expect(m, `Swift TalkInput.${name}`).not.toBeNull();
  return m![1];
}
function kotlinString(name: string): string {
  const m = code(KOTLIN).match(new RegExp(String.raw`const val ${name} = "((?:[^"\\]|\\.)*)"`));
  expect(m, `Kotlin TalkInput.${name}`).not.toBeNull();
  return m![1];
}

const WORDS: Array<[string, string, string, string]> = [
  ["label", "LABEL", "TALK_LABEL", web.TALK_LABEL],
  ["hint", "HINT", "TALK_HINT", web.TALK_HINT],
  ["stateRecording", "STATE_RECORDING", "TALK_STATE_RECORDING", web.TALK_STATE_RECORDING],
  ["stateReady", "STATE_READY", "TALK_STATE_READY", web.TALK_STATE_READY],
  ["idleLine", "IDLE_LINE", "TALK_IDLE_LINE", web.TALK_IDLE_LINE],
  ["recordingLine", "RECORDING_LINE", "TALK_RECORDING_LINE", web.TALK_RECORDING_LINE],
  ["didntCatch", "DIDNT_CATCH", "TALK_DIDNT_CATCH", web.TALK_DIDNT_CATCH],
];

describe("the talk button says the same words on iOS, Android and the web", () => {
  for (const [swift, kotlin, name, value] of WORDS) {
    it(`${name}: "${value}"`, () => {
      expect(swiftString(swift).replace(/\'/g, "'")).toBe(value);
      expect(kotlinString(kotlin).replace(/\'/g, "'")).toBe(value);
    });
  }

  it("keeps the label every screen and test already used", () => {
    expect(web.TALK_LABEL).toBe("Hold to talk");
  });

  it("caps a forgotten tap-started recording at the same 60 seconds", () => {
    expect(web.TALK_MAX_RECORD_MS).toBe(60_000);
    expect(code(SWIFT)).toMatch(/maxRecordSeconds = 60\.0\b/);
    expect(code(KOTLIN)).toMatch(/MAX_RECORD_MS = 60_000L/);
  });
});

describe("every talk button is hold OR tap, not hold only", () => {
  it("iOS: the shared HoldToTalkButton latches a quick press, and a second tap or a long hold sends", () => {
    const text = code(IOS_BUTTON);
    const button = text.slice(text.indexOf("struct HoldToTalkButton"));
    expect(button).toContain(
      "SayItRight.releaseStops(heldSeconds: held, wasRecording: wasRecordingAtPress)",
    );
    expect(button).toContain("wasRecordingAtPress = isRecording");
    // VoiceOver and Switch Control activate it with a toggle, so recording never needs a held press.
    expect(button).toMatch(
      /\.accessibilityAction \{\s*if isRecording \{ onRelease\(\) \} else \{ onPress\(\) \}/,
    );
    expect(button).toContain(".accessibilityHint(TalkInput.hint)");
    expect(button).toContain("TalkInput.maxRecordSeconds");
  });

  it("Android: the shared modifier latches a quick press and never restarts a recording on the second tap", () => {
    const text = code(ANDROID_BUTTON);
    const modifier = text.slice(text.indexOf("fun Modifier.holdOrTapToTalk"));
    expect(modifier).toContain(
      "SayItRight.releaseStops(System.currentTimeMillis() - pressedAt, wasRecording)",
    );
    expect(modifier).toMatch(/if \(!wasRecording\) onBegan\(\)/);
    // A cancelled press (the finger slid away, the screen went) always ends the turn.
    expect(modifier).toMatch(/finally \{\s*if \(!latched\) onEnded\(\)/);
  });

  it("Android: the button and the call both use the shared modifier, with the same hint and an activation toggle", () => {
    for (const file of [ANDROID_BUTTON, ANDROID_CALL]) {
      const text = code(file);
      expect(text, file).toMatch(/\.holdOrTapToTalk\(/);
      expect(text, file).toContain("TalkInput.HINT");
      expect(text, file).toContain("TalkInput.MAX_RECORD_MS");
      expect(text, file).toMatch(
        /onClick\(label = .*?\) \{\s*if \(recording\) onPressEnded\(\) else onPressBegan\(\)/,
      );
    }
    expect(code(ANDROID_CALL)).not.toContain("Modifier.holdToTalk(");
  });
});
