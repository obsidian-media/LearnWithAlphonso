import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The CI duplicate-version guard catches two migrations with the SAME version; it cannot catch one with the wrong
 * version, which would apply before what it depends on (and fail on a fresh database, or worse, pass on a stale one).
 * This pins the order of the journeys migration against everything it replaces or builds on.
 */
const files = readdirSync(path.join(process.cwd(), "supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
const version = (f: string) => f.split("_")[0]!;
const JOURNEYS = "20261205100000_journeys.sql";
// The shares migration (slice A5) is the only other file allowed at or after the journeys version.
const SHARES = "20261205110000_journey_shares.sql";

describe("the journeys migration sorts after what it depends on", () => {
  it("exists under the version the plan names", () => {
    expect(files).toContain(JOURNEYS);
  });

  it.each([
    "20261204100000_rehearsals_several_active.sql", // create_rehearsal (cap)
    "20261130100000_rehearsals_switch_and_auto_close.sql", // close_stale_rehearsals
    "20261129110000_rehearsal_run_memory.sql", // close_rehearsal, move_rehearsal, tutor_memory
    "20261202100000_rehearsal_hector_hard_mode.sql", // rehearsal_runs.hard_mode
    "20261204120000_notification_gate.sql", // newest on main when this was written
  ])("sorts strictly after %s", (dependency) => {
    expect(files).toContain(dependency);
    expect(version(JOURNEYS) > version(dependency)).toBe(true);
    expect(files.indexOf(JOURNEYS)).toBeGreaterThan(files.indexOf(dependency));
  });

  it("is not behind any file other than the shares migration (a later landing forces a bump)", () => {
    const behind = files.filter(
      (f) => version(f) >= version(JOURNEYS) && f !== JOURNEYS && f !== SHARES,
    );
    expect(behind).toEqual([]);
  });

  it("the shares migration, when present, sorts after the journeys one", () => {
    if (files.includes(SHARES)) expect(version(SHARES) > version(JOURNEYS)).toBe(true);
  });
});
