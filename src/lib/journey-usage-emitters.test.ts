import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { JOURNEY_USAGE_EVENTS } from "./journey-usage.server";

/**
 * A count that is declared but never written shows as a permanent zero on System health: the "silent dead feature"
 * class. Every journey usage event must have at least one emitter in src, and a label on its closed list must be one a
 * caller can actually write.
 */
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
const source = files.map((f) => readFileSync(f, "utf8")).join("\n");

describe("journey usage emitters", () => {
  it("has at least one non-test emitter for every declared event", () => {
    for (const event of JOURNEY_USAGE_EVENTS) {
      expect(source, `no recordJourneyUsage("${event}", ...) in src`).toContain(
        `recordJourneyUsage("${event}"`,
      );
    }
  });

  it("has an emitter for every label of journey_share and journey_ended", () => {
    for (const label of ["created", "revoked", "viewed"])
      expect(source).toContain(`recordJourneyUsage("journey_share", { action: "${label}" }`);
    for (const label of ["changed", "finished", "deleted"])
      expect(source).toContain(`recordJourneyUsage("journey_ended", { reason: "${label}" }`);
  });
});
