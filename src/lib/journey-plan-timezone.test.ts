import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { planJourney, type PlanInput } from "./journey-plan";
import { validAnchorDate } from "./journey-rules";

type Case = { name: string; input: PlanInput; expected: ReturnType<typeof planJourney> };
const cases = (
  JSON.parse(
    readFileSync(new URL("../../tests/fixtures/journey-plan-cases.json", import.meta.url), "utf8"),
  ) as { cases: Case[] }
).cases;

const ZONES = ["America/New_York", "Europe/Paris", "Pacific/Auckland", "UTC"];
const CHILD_ZONE = process.env.JOURNEY_TZ_CHILD;

// CI runs in UTC, where a plan written with local-time arithmetic would still pass. The same cases run with the process
// in zones that observe daylight saving (and are ahead of / behind UTC), so such an implementation goes red.
//
// A process's zone can only be set when it STARTS. Assigning process.env.TZ inside a test works under the forks pool but
// is silently ignored in a worker thread (its env is a copy), so under `--pool=threads` the old in-process version ran
// every case in the machine's own zone and its "really in that zone" check failed. So each zone runs this same file in
// its own child process, started with TZ already set; that is independent of the pool and of the machine's zone.
if (CHILD_ZONE) {
  describe(`the plan is plain calendar days in ${CHILD_ZONE}`, () => {
    it("the process really is in that zone", () => {
      // 1 July is summer time in the northern zones and winter in Auckland: offsets differ from UTC
      const offset = new Date(2026, 6, 1, 12).getTimezoneOffset();
      expect(process.env.TZ).toBe(CHILD_ZONE);
      if (CHILD_ZONE === "UTC") expect(offset).toBe(0);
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
  });
} else {
  const run = promisify(execFile);
  const vitestBin = fileURLToPath(new URL("../../node_modules/vitest/vitest.mjs", import.meta.url));
  const self = fileURLToPath(import.meta.url);

  describe("the plan is plain calendar days in every zone (one child process per zone)", () => {
    it.each(ZONES)(
      "%s",
      async (zone) => {
        // Plain text: CI sets FORCE_COLOR, and colour codes inside "Tests  24 passed" break the match below.
        const env = {
          ...process.env,
          TZ: zone,
          JOURNEY_TZ_CHILD: zone,
          FORCE_COLOR: "0",
          NO_COLOR: "1",
        };
        // Not `run` as the pool the parent used: the child is a plain run of this file, and its zone is set at launch.
        const result = await run(process.execPath, [vitestBin, "run", self, "--reporter=dot"], {
          env,
        }).then(
          (r) => ({ ok: true, out: r.stdout + r.stderr }),
          (e: { stdout?: string; stderr?: string }) => ({
            ok: false,
            out: `${e.stdout ?? ""}${e.stderr ?? ""}`,
          }),
        );
        expect(result.ok, result.out.slice(-3000)).toBe(true);
        // A child that found no tests (a filter, a rename) must not count as a pass.
        // eslint-disable-next-line no-control-regex
        const plain = result.out.replace(/\[[0-9;]*m/g, "");
        expect(plain).toMatch(new RegExp(`Tests +${cases.length + 2} passed`));
      },
      120_000,
    );
  });
}
