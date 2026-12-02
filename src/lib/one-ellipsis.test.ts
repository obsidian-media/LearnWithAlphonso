import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Owner decision 2026-12-02, verbatim: "Ellipsis rule = '…' (single character) everywhere on all 3 platforms: UI copy,
 * fixtures, tests. Leave user content and content data untouched." So no UI string on the web, iPhone or Android spells
 * its ellipsis as three dots. Content data (lessons, curricula, campaigns), the tokenisers that read both spellings and the
 * caption-timing parsers are not copy and are left alone.
 */
const root = new URL("../../", import.meta.url);
const SKIP = [
  "src/data/",
  "SpokenAnswer",
  "spoken-answer",
  "WordSegmenter",
  "WebVTT",
  "WebVtt",
  "PhraseCheck",
  "campaigns",
  "save-word-spans",
  "avatar-parity",
  "AvatarLipSync",
  "CourseLanguageSpans",
  "curriculum",
  "ExplainRulesTests",
  "AlphonsoAvatar.test",
  "rehearsals-several-active",
  "lesson.$id.test",
  "one-ellipsis.test",
];
/**
 * Three dots right after a letter, digit or punctuation and right before a quote, space, bracket or the end of the line,
 * or a string that is nothing but three dots where a value is given (`-> "..."`, `return "..."`, `= "..."`, `("...")`,
 * `? "..."`). A "..." in a JSON template, a prompt or a comment is not copy and is not matched.
 */
const THREE_DOTS = /(?<=[A-Za-z0-9,!?)])\.\.\.(?=["'`<{ ]|$)|(?:->|return|=|\(|\?)\s*"\.\.\."/;

describe("one ellipsis style", () => {
  it("no UI string spells its ellipsis as three dots", () => {
    const files = execSync("git ls-files src ios android tests shared e2e", {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    })
      .split("\n")
      .filter((f) => /\.(ts|tsx|swift|kt|json)$/.test(f) && !SKIP.some((s) => f.includes(s)));
    const found: string[] = [];
    for (const f of files) {
      let text: string;
      try {
        text = readFileSync(new URL(f, root), "utf8");
      } catch {
        continue;
      }
      text.split("\n").forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
        if (THREE_DOTS.test(line)) found.push(`${f}:${i + 1}: ${t.slice(0, 100)}`);
      });
    }
    expect(found).toEqual([]);
  });

  it("the check catches a three-dot status line and passes the single character", () => {
    expect(THREE_DOTS.test('"Hearing you..."')).toBe(true);
    expect(THREE_DOTS.test('"Hearing you…"')).toBe(false);
    // A string that is only three dots is caught too (it has no letter in front of the dots).
    expect(
      THREE_DOTS.test('ConversationPhase.SPEAKING -> "..."; ConversationPhase.IDLE -> null'),
    ).toBe(true);
    expect(THREE_DOTS.test('return "..."')).toBe(true);
    expect(THREE_DOTS.test('Text("...")')).toBe(true);
    expect(THREE_DOTS.test('ConversationPhase.SPEAKING -> "…"')).toBe(false);
    // A JSON template or sample value is not copy.
    expect(THREE_DOTS.test('"input": "...",')).toBe(false);
    expect(THREE_DOTS.test('countKeyPhrases(["", "...", "Hello"])')).toBe(false);
    // Spread syntax and ranges are not copy.
    expect(THREE_DOTS.test("const a = [...rest];")).toBe(false);
    expect(THREE_DOTS.test("for i in 0...5 {")).toBe(false);
  });
});
