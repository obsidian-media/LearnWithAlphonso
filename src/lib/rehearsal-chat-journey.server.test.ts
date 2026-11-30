import { describe, expect, it, vi } from "vitest";
import { fallbackBrief } from "./rehearsal-brief";

vi.mock("./ops-events.server", () => ({
  OPS_EVENT_SUCCESS_PATH_TIMEOUT_MS: 500,
  recordOpsEvent: async () => {},
}));
const { resolveRehearsalChat } = await import("./rehearsal-chat.server");

/**
 * The chat route's timeout guard goes through the same twin as the database close: a journey step is not refused as
 * "rehearsal_closed" until its three stages are done (rehearsals v4).
 */
const REHEARSAL = "00000000-0000-4000-8000-0000000000d1";
const CALL = "00000000-0000-4000-8000-0000000000c1";
const NOW = Date.parse("2026-12-20T12:00:00Z");
const DAY = 86_400_000;

type Run = { stage: string; hard_mode?: boolean };
function db(opts: { journey: boolean; ageDays: number; eventDate?: string | null; runs?: Run[] }) {
  const created = new Date(NOW - opts.ageDays * DAY).toISOString();
  return {
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      const resolve = () => {
        if (table === "rehearsals")
          return {
            data: {
              id: REHEARSAL,
              user_id: "u1",
              course: "fr",
              event_kind: "housing",
              event_date: opts.eventDate ?? null,
              created_at: created,
              status: "active",
              free: false,
              brief: fallbackBrief("housing", "fr"),
              journey_id: opts.journey ? "j1" : null,
              journey_step: opts.journey ? "place" : null,
            },
            error: null,
          };
        if (table === "rehearsal_runs")
          return {
            data: (opts.runs ?? []).map((r) => ({
              practice_call_id: null,
              moments_shown: [],
              went_well: [],
              corrections: [],
              finished_at: created,
              ...r,
            })),
            error: null,
          };
        return { data: null, error: null };
      };
      for (const m of ["select", "eq", "order"]) q[m] = () => q;
      q.maybeSingle = async () => resolve();
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve(resolve()).then(ok);
      return q;
    },
  } as never;
}
const ask = (d: never) =>
  resolveRehearsalChat(d, {
    userId: "u1",
    rehearsal: { id: REHEARSAL, stage: "conversation" },
    callId: CALL,
    now: () => NOW,
  });
const closedBody = async (r: Awaited<ReturnType<typeof ask>>) => {
  if (r.ok) return null;
  return { status: r.response.status, body: await r.response.json() };
};

describe("the chat route's timeout guard uses the twin", () => {
  it("an undated journey row 40 days old with no stage done is NOT refused", async () => {
    expect((await ask(db({ journey: true, ageDays: 40 }))).ok).toBe(true);
  });

  it("an undated ORDINARY row of the same age is refused (409 rehearsal_closed)", async () => {
    expect(await closedBody(await ask(db({ journey: false, ageDays: 40 })))).toEqual({
      status: 409,
      body: { error: "rehearsal_closed" },
    });
  });

  it("a dated journey row 10 days past its date is not refused while stages are missing", async () => {
    expect(
      (
        await ask(
          db({ journey: true, ageDays: 40, eventDate: "2026-12-10", runs: [{ stage: "warmup" }] }),
        )
      ).ok,
    ).toBe(true);
  });

  it("a hard-mode run is not a stage: three runs with one hard-mode run still leave the row open", async () => {
    expect(
      (
        await ask(
          db({
            journey: true,
            ageDays: 40,
            eventDate: "2026-12-10",
            runs: [
              { stage: "warmup" },
              { stage: "conversation" },
              { stage: "hard_moments", hard_mode: true },
            ],
          }),
        )
      ).ok,
    ).toBe(true);
  });

  it("once its three stages are done a journey row falls under the ordinary rule (refused)", async () => {
    const r = await ask(
      db({
        journey: true,
        ageDays: 40,
        eventDate: "2026-12-10",
        runs: [{ stage: "warmup" }, { stage: "conversation" }, { stage: "hard_moments" }],
      }),
    );
    expect(await closedBody(r)).toEqual({ status: 409, body: { error: "rehearsal_closed" } });
  });
});
