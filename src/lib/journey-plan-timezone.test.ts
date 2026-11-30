import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { planJourney, type PlanInput } from "./journey-plan";
import { validAnchorDate } from "./journey-rules";

type Case = { name: string; input: PlanInput; expected: ReturnType<typeof planJourney> };
const cases = (
  JSON.parse(
    readFileSync(new URL("../../tests/fixtures/journey-plan-cases.json", import.meta.url), "utf8"),
  ) as { cases: Case[] }
).cases;

// CI runs in UTC, where a plan written with local-time arithmetic would still pass. Run the same cases with the
// process in zones that observe daylight saving (and are ahead of / behind UTC), so such an implementation goes red.
describe.each(["America/New_York", "Europe/Paris", "Pacific/Auckland", "UTC"])(
  "the plan is plain calendar days in %s",
  (zone) => {
    let before: string | undefined;
    beforeAll(() => {
      before = process.env.TZ;
      process.env.TZ = zone;
    });
    afterAll(() => {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    });

    it("the process really is in that zone", () => {
      // 1 July is summer time in the northern zones and winter in Auckland: offsets differ from UTC
      const offset = new Date(2026, 6, 1, 12).getTimezoneOffset();
      if (zone === "UTC") expect(offset).toBe(0);
      else expect(offset).not.toBe(0);
    });

    it.each(cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
      expect(planJourney(c.input)).toEqual(c.expected);
    });

    it("the date window does not move either", () => {
      expect(validAnchorDate("2026-03-29", "2026-03-29")).toBe(true);
      expect(validAnchorDate("2026-03-29", "2026-03-28")).toBe(false);
      expect(validAnchorDate("2026-11-01", "2028-04-24")).toBe(true);
      expect(validAnchorDate("2026-11-01", "2028-04-25")).toBe(false);
    });
  },
);
