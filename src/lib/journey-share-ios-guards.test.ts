import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The iPhone share link is shown once and kept nowhere. These read the Swift sources: neither file may write to
 * storage, log, or report anything, and the pasteboard is touched in exactly one place (the Copy button).
 */
const read = (p: string) => readFileSync(new URL(`../../ios/${p}`, import.meta.url), "utf8");
const KIT = read("LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/JourneyShare.swift");
const SHEET = read("LearnWithAlphonso/Sources/JourneyShareSheet.swift");
const code = (s: string) => s.replace(/\/\/.*$/gm, "");

describe("journey share link on iPhone never persists or reports the link", () => {
  it.each([
    ["Kit", KIT],
    ["sheet", SHEET],
  ])("%s: no storage, logging, analytics or crash reporting", (_n, src) => {
    for (const banned of [
      "UserDefaults",
      "Keychain",
      "@AppStorage",
      "@SceneStorage",
      "print(",
      "NSLog",
      "os_log",
      "Logger(",
      "Analytics",
      "Sentry",
      "PostHog",
      "write(to",
    ]) {
      expect(code(src).includes(banned), banned).toBe(false);
    }
  });

  it("the pasteboard is written in one place only, local to the device", () => {
    expect(code(KIT).includes("UIPasteboard")).toBe(false);
    expect(code(SHEET).match(/UIPasteboard/g)?.length).toBe(1);
    expect(code(SHEET)).toContain(".localOnly: true");
  });

  it("the sheet clears the link when it goes", () => {
    expect(code(SHEET)).toContain(".onDisappear { share.close() }");
  });
});
