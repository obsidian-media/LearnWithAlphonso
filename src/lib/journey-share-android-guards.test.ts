import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The Android share link is shown once and kept nowhere. These read the Kotlin sources (the same approach as
 * journey-share-ios-guards.test.ts): none of the files that touch the link may write to storage, log, dump, cache or report
 * anything; the clipboard is written in exactly one place (the Copy button), marked sensitive; there is no "send" intent; the
 * link cannot be selected; it is hidden when the app is not in front; the window is secure while it is on screen; and every
 * way the sheet goes reaches close(). Comments and string literals are stripped first, so a word in a comment or a message
 * cannot satisfy or trip a check.
 */
const read = (p: string) =>
  readFileSync(new URL(`../../android/LearnWithAlphonso/${p}`, import.meta.url), "utf8").replace(
    /\r\n/g,
    "\n",
  );
const CORE_DIR = "core/src/main/kotlin/com/obsidianmedia/learnwithalphonso/core/";
const FILES: [string, string][] = [
  ["JourneyShare.kt", read(`${CORE_DIR}journey/JourneyShare.kt`)],
  ["Journeys.kt", read(`${CORE_DIR}journey/Journeys.kt`)],
  ["JourneyController.kt", read(`${CORE_DIR}journey/JourneyController.kt`)],
  ["JourneyClient.kt", read(`${CORE_DIR}net/JourneyClient.kt`)],
  [
    "JourneyShareSheet.kt",
    read("app/src/main/java/com/obsidianmedia/learnwithalphonso/ui/journey/JourneyShareSheet.kt"),
  ],
];
/** One left-to-right pass: a block comment, a line comment or a string literal (whichever starts first) is removed. */
const code = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\/|\/\/.*$|"""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"/gm, "");
const SHEET = code(FILES[4][1]);
const SHARE = code(FILES[0][1]);

/** Words that put a value on disk, into a log, a dump, a saved bundle, an analytics event or a crash report. */
const BANNED: RegExp[] = [
  /SharedPreferences/,
  /DataStore/,
  /rememberSaveable/,
  /SavedStateHandle/,
  /onSaveInstanceState/,
  /Parcelable|Parcelize/,
  /\bBundle\b/,
  /FileOutputStream|FileWriter|openFileOutput|writeText|writeBytes|\bFile\(/,
  /\bLog\./,
  /\bprintln\(|\bprint\(/,
  /printStackTrace/,
  /Timber/,
  /Analytics/,
  /Sentry/,
  /PostHog/,
  /Crashlytics/,
  /@Entity|RoomDatabase/,
  /HttpCache/,
];

describe("journey share link on Android never persists or reports the link", () => {
  it.each(FILES.map(([n, s]) => [n, s] as [string, string]))(
    "%s: no storage, saved state, caching, logging, dumping, analytics or crash reporting",
    (_n, src) => {
      // `PersistableBundle` (the clipboard's sensitive flag, in the sheet) is not a saved bundle: \bBundle\b does not match it.
      for (const banned of BANNED) {
        expect(banned.test(code(src)), String(banned)).toBe(false);
      }
    },
  );

  it("the guard can fail: a banned word in code is found, one in a string or a comment is not", () => {
    expect(/\bLog\./.test(code("Log.d(TAG, url)"))).toBe(true);
    expect(/rememberSaveable/.test(code("val x = rememberSaveable { 1 }"))).toBe(true);
    expect(/\bLog\./.test(code('val x = "Log.d" // Log.d(\n/* Log.d( */'))).toBe(false);
    expect(/\bprintln\(/.test(code('val x = """println("""'))).toBe(false);
  });

  it("the clipboard is written in one place only, marked sensitive", () => {
    expect(SHARE.includes("setPrimaryClip")).toBe(false);
    expect(SHEET.match(/setPrimaryClip/g)?.length).toBe(1);
    expect(FILES[4][1]).toContain("android.content.extra.IS_SENSITIVE");
    expect(SHEET).toMatch(/putBoolean\(\s*"?[^)]*,\s*true\s*\)/);
  });

  it("Copy is the one way out: no share intent, chooser or text sharing", () => {
    for (const word of [
      "ACTION_SEND",
      "createChooser",
      "ShareCompat",
      "startActivity",
      "EXTRA_TEXT",
    ]) {
      expect(SHEET.includes(word), word).toBe(false);
    }
  });

  it("the link text cannot be selected", () => {
    for (const word of ["SelectionContainer", "DisableSelection", "textSelection", "selectable("]) {
      expect(SHEET.includes(word), word).toBe(false);
    }
  });

  it("the address is hidden whenever the app is not in front", () => {
    expect(SHEET).toMatch(/isAtLeast\(Lifecycle\.State\.RESUMED\)/);
    expect(SHEET).toMatch(/if \(inFront\) made\.url else/);
    // The address is read in exactly two places in the sheet, both behind the same check.
    expect(SHEET.match(/made\.url/g)?.length).toBe(2);
  });

  it("the window is secure while the address is on screen, and the flag comes off with the sheet", () => {
    expect(SHEET).toContain("FLAG_SECURE");
    expect(SHEET).toMatch(/SecureWhile\(ui\.made != null\)/);
    expect(SHEET).toMatch(
      /onDispose\s*\{[^}]*clearFlags\(WindowManager\.LayoutParams\.FLAG_SECURE\)/,
    );
  });

  it("a swipe down, the back key and the button all reach close()", () => {
    expect(SHEET).toMatch(/DisposableEffect\(share\)\s*\{\s*onDispose\s*\{\s*share\.close\(\)/);
    expect(SHEET).toMatch(/onDismissRequest = \{ share\.close\(\); onClose\(\) \}/);
    expect(SHEET).toMatch(/\{ share\.close\(\); onClose\(\) \}\)/);
  });

  it("the link value redacts itself and is not a data class", () => {
    expect(SHARE).toMatch(/\bclass JourneyShareMade\(/);
    expect(SHARE).not.toMatch(/data class JourneyShareMade/);
    expect(FILES[0][1]).toMatch(
      /class JourneyShareMade[\s\S]*?override fun toString\(\): String = "[^"]*withheld[^"$]*(\$expiresAt)?[^"$]*"/,
    );
    // Nothing prints the address: it is read by the controller's copy accessor and the sheet, and by no `"$...url"` template.
    expect(/\$\{?[\w.]*\burl\b/.test(FILES[0][1].replace(/\/\/.*$/gm, ""))).toBe(false);
  });

  it("the label is trimmed the way JavaScript trims, never with Kotlin's trim()", () => {
    expect(/\.trim(Start|End)?\(|\.isBlank\(|\.isNotBlank\(/.test(SHARE)).toBe(false);
    expect(SHARE).toContain("0xFEFF");
    expect(SHARE).not.toMatch(/0x0?085\b/);
  });

  it("the preview lists the server's phrases, five at most, and never builds its own", () => {
    expect(SHARE).toMatch(/journey\.sharePhrases\.take\(JourneyShareRules\.PHRASE_MAX\)/);
  });
});
