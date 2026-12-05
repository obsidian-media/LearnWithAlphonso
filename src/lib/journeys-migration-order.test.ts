import { readdirSync, readFileSync } from "node:fs";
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
// The streak-freeze record (20261206100000) lands later; it depends on local_days only, not on journeys.
const FREEZE_SAVED = "20261206100000_streak_freeze_saved.sql";
// Podcast quiz seeds (r48 = 20261207100000, r49, ...) land later still. They depend only on the podcast tables, not on
// journeys, so every later batch is allowed here and must not force an edit to this file.
const isQuizSeed = (f: string) => /_podcast_quiz_seed_r\d+\.sql$/.test(f);
// Any later migration that never mentions journeys (tables, functions, policies all carry the word) cannot be reordered
// against them, so it is allowed too; one that does touch journeys still forces a look here.
const touchesJourneys = (f: string) =>
  /journey/i.test(readFileSync(path.join(process.cwd(), "supabase/migrations", f), "utf8"));
const allowedLater = (f: string) => f === FREEZE_SAVED || isQuizSeed(f) || !touchesJourneys(f);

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
      (f) => version(f) >= version(JOURNEYS) && f !== JOURNEYS && f !== SHARES && !allowedLater(f),
    );
    expect(behind).toEqual([]);
  });

  it("the shares migration exists, and sorts after the journeys one", () => {
    expect(files).toContain(SHARES);
    expect(version(SHARES) > version(JOURNEYS)).toBe(true);
    expect(files.indexOf(SHARES)).toBeGreaterThan(files.indexOf(JOURNEYS));
  });

  it.each([
    "20261204110000_notification_prefs.sql", // the cron prune pattern it copies
    "20261205100000_journeys.sql", // journeys, end_journey, delete_journey, which it re-creates
    "20261204120000_notification_gate.sql", // newest on main when the journeys work was written
  ])("the shares migration sorts strictly after %s", (dependency) => {
    expect(files).toContain(dependency);
    expect(version(SHARES) > version(dependency)).toBe(true);
  });

  it("nothing else sorts at or after the shares migration (a later landing forces a bump)", () => {
    expect(
      files.filter((f) => version(f) >= version(SHARES) && f !== SHARES && !allowedLater(f)),
    ).toEqual([]);
  });

  it("still blocks a later migration that touches journeys, and lets one through that does not", () => {
    expect(touchesJourneys(SHARES)).toBe(true);
    expect(allowedLater(SHARES)).toBe(false);
    expect(allowedLater("20261213100000_internal_calls_new_host.sql")).toBe(true);
  });
});
