import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { rehearsalTimedOut } from "./rehearsal-rules";

/**
 * rehearsalTimedOut is the TypeScript twin of close_stale_rehearsals. Both read the SAME case table
 * (tests/fixtures/rehearsal-timeout-cases.json); journeys-timeout-twin.test.ts runs it through the real SQL function.
 */
type TimeoutCase = {
  name: string;
  dated: boolean;
  journey: boolean;
  stagesDone: number;
  ageDays: number;
  daysPastEvent: number;
  expectedClosed: boolean;
};
const timeoutCases: TimeoutCase[] = JSON.parse(
  readFileSync(path.join(process.cwd(), "tests/fixtures/rehearsal-timeout-cases.json"), "utf8"),
);

const DAY = 86_400_000;
const TODAY = "2026-12-20";
const NOW = Date.parse("2026-12-20T12:00:00Z");
const dayMinus = (n: number) =>
  new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * DAY).toISOString().slice(0, 10);

describe("rehearsalTimedOut against the shared case table", () => {
  it.each(timeoutCases)("$name", (c) => {
    const createdAt = new Date(NOW - c.ageDays * DAY).toISOString();
    expect(
      rehearsalTimedOut(
        {
          eventDate: c.dated ? dayMinus(c.daysPastEvent) : null,
          createdAt,
          journeyId: c.journey ? "j1" : null,
          stagesDone: c.stagesDone,
        },
        // The runs (if any) finished when the rehearsal was created: they keep nothing alive.
        c.stagesDone > 0 ? createdAt : null,
        NOW,
        TODAY,
      ),
    ).toBe(c.expectedClosed);
  });

  it("a journey row whose stage count is missing is NOT treated as finished (unknown is not three)", () => {
    expect(
      rehearsalTimedOut(
        { eventDate: dayMinus(30), createdAt: dayMinus(60), journeyId: "j1" },
        null,
        NOW,
        TODAY,
      ),
    ).toBe(false);
  });

  it("the table has both kinds of row and both outcomes for a journey row", () => {
    expect(timeoutCases.some((c) => c.journey && c.expectedClosed)).toBe(true);
    expect(timeoutCases.some((c) => c.journey && !c.expectedClosed)).toBe(true);
    expect(timeoutCases.some((c) => !c.journey && c.expectedClosed)).toBe(true);
  });
});
