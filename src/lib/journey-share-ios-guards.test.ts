import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The iPhone share link is shown once and kept nowhere. These read the Swift sources: none of the files that touch the
 * link may write to storage, log, dump, cache or report anything, and the pasteboard is touched in exactly one place (the
 * Copy button), device-local and with an expiry. Comments and string literals are stripped first, so a word in a comment
 * or a message cannot satisfy or trip a check.
 */
const read = (p: string) => readFileSync(new URL(`../../ios/${p}`, import.meta.url), "utf8");
const KIT_DIR = "LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/";
const FILES: [string, string][] = [
  ["JourneyShare.swift", read(`${KIT_DIR}JourneyShare.swift`)],
  ["Journeys.swift", read(`${KIT_DIR}Journeys.swift`)],
  ["JourneyShareSheet.swift", read("LearnWithAlphonso/Sources/JourneyShareSheet.swift")],
];
/** One left-to-right pass: a comment or a string literal (whichever starts first) is removed. */
const code = (s: string) => s.replace(/\/\/.*$|"(?:[^"\\\n]|\\.)*"/gm, "");
const SHEET = code(FILES[2][1]);
const KIT = code(FILES[0][1]);

const BANNED = [
  "UserDefaults",
  "Keychain",
  "@AppStorage",
  "@SceneStorage",
  "NSUbiquitousKeyValueStore",
  "NSUserActivity",
  "FileManager",
  "URLCache",
  "write(to",
  "print(",
  "debugPrint(",
  "dump(",
  "NSLog",
  "os_log",
  "Logger(",
  "Analytics",
  "Sentry",
  "PostHog",
  "Crashlytics",
];

describe("journey share link on iPhone never persists or reports the link", () => {
  it.each(FILES)(
    "%s: no storage, caching, logging, dumping, analytics or crash reporting",
    (_n, src) => {
      for (const banned of BANNED) {
        expect(code(src).includes(banned), banned).toBe(false);
      }
    },
  );

  it("the guard can fail: a banned word in code is found, one in a string or a comment is not", () => {
    expect(code("let x = UserDefaults.standard").includes("UserDefaults")).toBe(true);
    expect(code('let x = "UserDefaults" // print(').includes("UserDefaults")).toBe(false);
    expect(code('let x = "UserDefaults" // print(').includes("print(")).toBe(false);
  });

  it("the pasteboard is written in one place only, device-local and expiring", () => {
    expect(KIT.includes("UIPasteboard")).toBe(false);
    // One write of the address (setItems); the only other touch is emptying it again on close, and it is never read.
    expect(SHEET.match(/UIPasteboard\.general\.setItems/g)?.length).toBe(1);
    expect(SHEET).not.toMatch(/UIPasteboard\.general\.strings?\b/);
    expect(SHEET).toContain(".localOnly: true");
    expect(SHEET).toContain(".expirationDate");
  });

  it("the link text cannot be selected (Copy is the one way out)", () => {
    expect(SHEET.includes("textSelection")).toBe(false);
  });

  it("a swipe down or the button both reach close() through onDisappear", () => {
    expect(SHEET).toMatch(/\.onDisappear\s*\{[^}]*share\.close\(\)/);
  });
});

/**
 * Owner decision 2026-12-02 ("2. yes"): the iPhone journey share is copy-only, like Android, for privacy parity. There is
 * no share sheet to hand the address to another app; Copy (device-local, expiring) is the one way out.
 */
describe("the iPhone share is copy-only", () => {
  it("has no ShareLink and no Send link button", () => {
    expect(SHEET).not.toContain("ShareLink");
    expect(SHEET).not.toContain(".shareSend");
  });
  it("keeps Copy as the way out", () => {
    expect(SHEET).toContain("Button(JourneyText.text(.shareCopy)) { copy() }");
  });
  it("hides the address when the app is not in front or the screen is being recorded", () => {
    expect(SHEET).toContain(
      "var addressVisible: Bool { scenePhase == .active && !screenCaptured }",
    );
    expect(SHEET).toContain("UIScreen.capturedDidChangeNotification");
    expect(SHEET).not.toMatch(/Text\(scenePhase == \.active/);
  });
  it("takes the address back off the pasteboard on close, only if nothing has been copied since", () => {
    expect(SHEET).toContain("ourClipChangeCount = UIPasteboard.general.changeCount");
    const clear = SHEET.slice(SHEET.indexOf("private func clearOurClip()"));
    expect(clear).toContain(
      "if UIPasteboard.general.changeCount == count { UIPasteboard.general.items = [] }",
    );
    // It compares the change count and never reads the pasteboard, so no paste prompt and nothing else is touched.
    expect(clear.slice(0, clear.indexOf("\n    }\n"))).not.toContain("UIPasteboard.general.string");
    // Both ways out of the sheet (the Close button, a swipe down) do it.
    expect(SHEET).toContain(".onDisappear { clearOurClip(); share.close() }");
    expect(SHEET).toContain("{ clearOurClip(); share.close(); onClose() }");
  });
});
