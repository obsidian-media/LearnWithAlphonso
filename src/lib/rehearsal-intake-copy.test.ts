import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COUNTERPART_PLACEHOLDERS, WORRIES_PLACEHOLDERS } from "./rehearsal-rules";

/**
 * UI/UX audit 2026-12-02 (iOS P2-4): the Rehearsal intake's "What worries you most?" field showed a job-interview
 * example for every kind of event. Both example lines (this one and "Who will you be talking to?") now come from one
 * fixture, per kind, and the web, iPhone and Android tables are checked against it. Swift and Kotlin cannot be built on
 * every machine, so their sources are read.
 */
const fixture = JSON.parse(
  readFileSync(new URL("../../tests/fixtures/rehearsal-intake-copy.json", import.meta.url), "utf8"),
) as { counterpart: Record<string, string>; worries: Record<string, string> };

const swift = readFileSync(
  new URL(
    "../../ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/Rehearsals.swift",
    import.meta.url,
  ),
  "utf8",
).replace(/\r\n/g, "\n");
const kotlin = readFileSync(
  new URL(
    "../../android/LearnWithAlphonso/core/src/main/kotlin/com/obsidianmedia/learnwithalphonso/core/rehearsal/Rehearsals.kt",
    import.meta.url,
  ),
  "utf8",
).replace(/\r\n/g, "\n");

const KINDS = [
  "interview",
  "meeting",
  "presentation",
  "appointment",
  "housing",
  "first_day",
  "other",
];
const swiftCase = (k: string) => (k === "first_day" ? ".firstDay" : `.${k}`);

describe("the intake examples are one set of words per kind", () => {
  it("the fixture has every kind, both lines, and nothing generic", () => {
    expect(Object.keys(fixture.counterpart).sort()).toEqual([...KINDS].sort());
    expect(Object.keys(fixture.worries).sort()).toEqual([...KINDS].sort());
    // Not one example for every kind: the lines differ per kind.
    expect(new Set(Object.values(fixture.worries)).size).toBe(KINDS.length);
  });

  it("the web tables match the fixture", () => {
    expect(COUNTERPART_PLACEHOLDERS).toEqual(fixture.counterpart);
    expect(WORRIES_PLACEHOLDERS).toEqual(fixture.worries);
  });

  it("iPhone's two switches match the fixture", () => {
    for (const k of KINDS) {
      expect(swift, `counterpart ${k}`).toContain(
        `case ${swiftCase(k)}: return "${fixture.counterpart[k]}"`,
      );
      expect(swift, `worries ${k}`).toContain(
        `case ${swiftCase(k)}: return "${fixture.worries[k]}"`,
      );
    }
  });

  it("Android's enum matches the fixture", () => {
    for (const k of KINDS) {
      expect(kotlin, `counterpart ${k}`).toContain(`"${fixture.counterpart[k]}"`);
      expect(kotlin, `worries ${k}`).toContain(`${k.toUpperCase()} -> "${fixture.worries[k]}"`);
    }
  });

  it("no screen carries the job-interview example for every kind any more", () => {
    const iosView = readFileSync(
      new URL("../../ios/LearnWithAlphonso/Sources/RehearsalViews.swift", import.meta.url),
      "utf8",
    );
    const androidView = readFileSync(
      new URL(
        "../../android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/ui/rehearsal/RehearsalScreens.kt",
        import.meta.url,
      ),
      "utf8",
    );
    expect(iosView).not.toContain("Questions about salary");
    expect(iosView).toContain("TextField(draft.worriesPlaceholder");
    expect(androidView).not.toContain("Questions about salary");
    expect(androidView).toContain("(kind ?: EventKind.OTHER).worriesPlaceholder");
  });
});
