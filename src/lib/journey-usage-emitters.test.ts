import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { JOURNEY_USAGE_EVENTS, LABELS } from "./journey-usage.server";

/**
 * A count that is declared but never written shows as a permanent zero on System health: the "silent dead feature"
 * class. Every journey usage event, and every label on its closed list, must have an emitter in src. Comments do not
 * count, and a call wrapped over several lines does.
 */
function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
}

const flatten = (code: string) => code.replace(/\s+/g, " ");

/** Does `code` (comments already stripped) call recordJourneyUsage for this event, and (if given) this label? */
function emits(code: string, event: string, key?: string, label?: string): boolean {
  const head = `recordJourneyUsage\\( ?"${event}", ?`;
  const detail = key && label ? `\\{ ?${key}: ?"${label}",? ?\\}` : "";
  return new RegExp(head + detail).test(flatten(code));
}

/** Is some call of this event passing something other than a string literal for its label? */
function hasComputedSite(code: string, event: string, key: string): boolean {
  const sites =
    flatten(code).match(new RegExp(`recordJourneyUsage\\( ?"${event}", ?\\{[^}]*\\}`, "g")) ?? [];
  const literal = new RegExp(`\\{ ?${key}: ?"[a-z_0-9]+",? ?\\}`);
  return sites.some((site) => !literal.test(site));
}

const SRC = path.join(process.cwd(), "src");
const files: string[] = [];
(function walk(dir: string) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (
      /\.(ts|tsx)$/.test(f) &&
      !/\.test\.tsx?$/.test(f) &&
      !/journey-usage\.server\.ts$/.test(f)
    )
      files.push(p);
  }
})(SRC);
const source = stripComments(files.map((f) => readFileSync(f, "utf8")).join("\n"));

describe("journey usage emitters", () => {
  it("has a non-test emitter for every declared event", () => {
    for (const event of JOURNEY_USAGE_EVENTS)
      expect(emits(source, event), `no recordJourneyUsage("${event}", ...) in src`).toBe(true);
  });

  it("has an emitter for every label of every closed list that is written as literals", () => {
    for (const [event, spec] of Object.entries(LABELS)) {
      // A site that passes a computed value (a course, a position, a variable) cannot be read statically: such an
      // event is covered by the event check above, and a literal-only event must cover every label of its list.
      if (hasComputedSite(source, event, spec.key)) continue;
      for (const label of spec.values)
        expect(
          emits(source, event, spec.key, label),
          `no emitter for ${event} ${spec.key}=${label}`,
        ).toBe(true);
    }
    // Scans every source file with regexes per label; it has taken over 5 s (vitest's default) on a busy CI runner.
  }, 30_000);

  describe("the matcher itself", () => {
    const call = `await recordJourneyUsage("journey_share", { action: "viewed" });`;
    it("sees a prettier-wrapped call", () => {
      const wrapped = `await recordJourneyUsage(\n  "journey_share",\n  {\n    action: "viewed",\n  },\n);`;
      expect(emits(stripComments(wrapped), "journey_share", "action", "viewed")).toBe(true);
    });
    it("ignores a call that only appears in a comment", () => {
      expect(emits(stripComments(`// ${call}\n/* ${call} */`), "journey_share")).toBe(false);
    });
    it("does not take one label for another", () => {
      expect(emits(stripComments(call), "journey_share", "action", "created")).toBe(false);
    });
    it("treats a computed label as unreadable and a literal one as readable", () => {
      const computed = `recordJourneyUsage("journey_started", { course: template.course });`;
      expect(hasComputedSite(computed, "journey_started", "course")).toBe(true);
      expect(hasComputedSite(call, "journey_share", "action")).toBe(false);
    });
  });
});
