import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import fixture from "../../tests/fixtures/one-shot-hands-free-copy.json";

/**
 * Hands-free on the one-shot exercises says the same words on the web, iPhone and Android, from one fixture. Swift and
 * Kotlin cannot be built on every machine, so their sources are read.
 */
const text = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const swift = text("ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/OneShotHandsFree.swift");
const kotlin = text(
  "android/LearnWithAlphonso/core/src/main/kotlin/com/obsidianmedia/learnwithalphonso/core/logic/OneShotHandsFree.kt",
);
const swiftBody = (partner: string) => fixture.first_use_body.replace("{partner}", partner);

describe("one-shot hands-free copy is one set of words", () => {
  it("the safety note's body is identical (with the partner's name)", () => {
    expect(swift).toContain(fixture.first_use_body.replace("{partner}", "\\(partner)"));
    expect(kotlin).toContain(fixture.first_use_body.replace("{partner}", "$partner"));
    expect(swiftBody("Alphonso")).toContain("Alphonso listens after each word");
  });

  const simple: Array<[string, string, string]> = [
    ["subtitle_off", "subtitleOff", "SUBTITLE_OFF"],
    ["subtitle_on", "subtitleOn", "SUBTITLE_ON"],
    ["subtitle_paused", "subtitlePaused", "SUBTITLE_PAUSED"],
    ["waiting", "waiting", "WAITING"],
    ["listening", "listening", "LISTENING"],
    ["checking", "checking", "CHECKING"],
    ["next_now", "nextNow", "NEXT_NOW"],
    ["loop_back", "loopBack", "LOOP_BACK"],
  ];
  for (const [key, sw, kt] of simple) {
    it(`${key}: "${(fixture as Record<string, string>)[key]}"`, () => {
      const v = (fixture as Record<string, string>)[key];
      expect(swift).toContain(`static let ${sw} = "${v}"`);
      expect(kotlin).toContain(`const val ${kt} = "${v}"`);
    });
  }

  it("the countdown line uses the single ellipsis character on every platform", () => {
    expect(fixture.next_in).toBe("Next word in {n}…");
    expect(swift).toContain('"Next word in \\(seconds)\\u{2026}"');
    expect(kotlin).toMatch(/"Next word in \$seconds(…|\\u2026)"/);
  });

  it("every platform's rule is the owner's: 2 seconds, one shared setting", () => {
    expect(swift).toContain("autoAdvanceSeconds = 2.0");
    expect(kotlin).toContain("AUTO_ADVANCE_MS = 2_000L");
    expect(swift).toContain('key = "handsFree.oneShot.v1"');
    expect(kotlin).toContain('KEY = "handsFree.oneShot.v1"');
    expect(readFileSync(new URL("./hands-free-preference.ts", import.meta.url), "utf8")).toContain(
      '"handsFree.oneShot.v1"',
    );
  });
});
