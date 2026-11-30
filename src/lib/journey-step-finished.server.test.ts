import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeFakeDb } from "./journeys-test-db";

/**
 * journey_step_finished is counted by the REAL recordJourneyStepFinishedIfLast, against the in-memory twin of the
 * journey tables (the SQL itself is pinned by the migration tests): once, when a run completes the step's three
 * non-hard stages; never for an ordinary rehearsal, a hard-mode run, a repeated stage or a retry.
 */
const h = vi.hoisted(() => ({ rows: [] as unknown[][] }));
vi.mock("./ops-events.server", () => ({
  OPS_EVENT_SUCCESS_PATH_TIMEOUT_MS: 500,
  recordOpsEvent: async (...args: unknown[]) => {
    h.rows.push(args);
  },
}));

const { recordJourneyStepFinishedIfLast } = await import("./journey-step-usage.server");

const U = "00000000-0000-4000-8000-0000000000a1";
const call = (n: number) => `00000000-0000-4000-8000-00000000c${String(n).padStart(3, "0")}`;

function setup(step = "firstday") {
  const t = makeFakeDb();
  const journey = t.addJourney({ user_id: U, template_id: "spain-job", course: "es" });
  const r = t.addRehearsal({ user_id: U, journey_id: journey.id, journey_step: step });
  return { t, r };
}
const finish = (t: ReturnType<typeof makeFakeDb>, rehearsalId: unknown, callId: string) => {
  const row = t.tables.rehearsals.find((x) => x.id === rehearsalId)!;
  return recordJourneyStepFinishedIfLast(t.db as never, U, String(rehearsalId), callId, {
    journey_id: String(row.journey_id),
    journey_step: String(row.journey_step),
  });
};

beforeEach(() => {
  h.rows = [];
});

describe("journey_step_finished", () => {
  it("counts exactly once, when the third stage lands, with the position and nothing else", async () => {
    const { t, r } = setup("firstday");
    for (const [i, stage] of ["warmup", "conversation", "hard_moments"].entries()) {
      t.addRuns({ user_id: U, rehearsal_id: r.id, stages: [stage], callIds: [call(i)] });
      await finish(t, r.id, call(i));
    }
    expect(h.rows).toEqual([["journey_step_finished", { position: "2" }, null, 500]]);
    const text = JSON.stringify(h.rows);
    for (const secret of [U, String(r.id), "firstday", "spain-job"])
      expect(text).not.toContain(secret);
  });

  it("a retry of the finishing call does not count again", async () => {
    const { t, r } = setup();
    t.addRuns({ user_id: U, rehearsal_id: r.id, stages: ["warmup", "conversation"] });
    t.addRuns({ user_id: U, rehearsal_id: r.id, stages: ["hard_moments"], callIds: [call(9)] });
    await finish(t, r.id, call(9));
    // The database writes no second run for the same call (ON CONFLICT DO NOTHING), and call-recap does not get here.
    // Even if it were reached again, a later run of an already finished step counts nothing:
    t.addRuns({ user_id: U, rehearsal_id: r.id, stages: ["hard_moments"], callIds: [call(10)] });
    await finish(t, r.id, call(10));
    expect(h.rows).toHaveLength(1);
  });

  it("a hard-mode run never completes a step, and never reads as the first run of its stage", async () => {
    const { t, r } = setup();
    t.addRuns({ user_id: U, rehearsal_id: r.id, stages: ["warmup", "conversation"] });
    // Case 1: the third stage was only played in hard mode. Hard-mode runs are not stages, so the step is unfinished.
    t.addRuns({
      user_id: U,
      rehearsal_id: r.id,
      stages: ["hard_moments"],
      hard: true,
      callIds: [call(5)],
    });
    await finish(t, r.id, call(5));
    expect(h.rows).toEqual([]);
    // Case 2: the step is now complete by an ordinary run (written earlier, not counted here). A hard-mode replay of
    // "warmup" then has exactly one ordinary run of its stage and a complete set of stages, so only the hard_mode check
    // keeps it from counting.
    t.addRuns({ user_id: U, rehearsal_id: r.id, stages: ["hard_moments"], callIds: [call(6)] });
    t.addRuns({
      user_id: U,
      rehearsal_id: r.id,
      stages: ["warmup"],
      hard: true,
      callIds: [call(7)],
    });
    await finish(t, r.id, call(7));
    expect(h.rows).toEqual([]);
  });

  it("an unfinished step, a missing run, another account and an outage count nothing and never throw", async () => {
    const { t, r } = setup();
    t.addRuns({ user_id: U, rehearsal_id: r.id, stages: ["warmup"], callIds: [call(1)] });
    await finish(t, r.id, call(1));
    await finish(t, r.id, call(77));
    await recordJourneyStepFinishedIfLast(t.db as never, "someone-else", String(r.id), call(1), {
      journey_id: String(r.journey_id),
      journey_step: String(r.journey_step),
    });
    t.failRead.add("rehearsal_runs");
    await expect(finish(t, r.id, call(1))).resolves.toBeUndefined();
    expect(h.rows).toEqual([]);
  });
});
