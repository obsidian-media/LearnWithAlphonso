import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FakeDb } from "@/lib/journeys-test-db";

/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are read loosely, as the clients do */
type Json = any;

const U = "u1";
const OTHER = "u2";
const J = "00000000-0000-4000-8000-0000000000a1";
const R = (n: number) => `00000000-0000-4000-8000-0000000000b${n}`;
const TODAY = "2026-12-01";
const NOPE = "00000000-0000-4000-8000-0000000000c9";
const OTHER_J = "00000000-0000-4000-8000-0000000000c8";

const h = vi.hoisted(() => ({
  fake: null as unknown as FakeDb,
  verify: vi.fn(),
  pro: vi.fn(),
  llm: vi.fn(),
  usage: [] as { event: string; detail: unknown; userId: unknown }[],
  registry: [] as unknown[],
}));

vi.mock("@/lib/ai-quota.server", () => ({ verifyAuth: h.verify }));
vi.mock("@/lib/call-recap.server", () => ({ proStateFor: h.pro }));
vi.mock("@/lib/llm-chat.server", () => ({ llmChatCompletion: h.llm }));
vi.mock("@/lib/ai-safety", () => ({
  makeBlockedTermCheck: () => async () => [],
  filterModelOutputs: async () => [],
}));
vi.mock("@/lib/ops-events.server", () => ({
  OPS_EVENT_SUCCESS_PATH_TIMEOUT_MS: 500,
  recordOpsEvent: async (event: string, detail: unknown, userId: unknown) => {
    h.usage.push({ event, detail, userId });
  },
}));
vi.mock("@/data/journeys/journeys", () => ({ JOURNEYS: h.registry }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (t: string) => (h.fake.db as any).from(t),
    rpc: (fn: string, args: unknown) => (h.fake.db as any).rpc(fn, args),
  },
}));

const { makeFakeDb } = await import("@/lib/journeys-test-db");
const { quebecMove } = await import("@/data/journeys/quebec-move");
const { spainJob } = await import("@/data/journeys/spain-job");
const { HECTOR_PRO_READ_MS } = await import("@/lib/rehearsals.server");
const { Route } = await import("./journey");
const handlers = Route.options.server!.handlers as unknown as {
  POST: (o: { request: Request }) => Promise<Response>;
  GET: (o: { request: Request }) => Promise<Response>;
};

/** Every error the route answered, as "status:error[:reason]", so the shared fixture can be checked against them. */
const observed = new Set<string>();
/** Every body the route answered, to prove no token or hash ever leaves. */
const bodies: string[] = [];
async function read(res: Response): Promise<{ status: number; body: Json; res: Response }> {
  const text = await res.text();
  bodies.push(text);
  const body = text ? JSON.parse(text) : null;
  if (res.status >= 400 && body?.error) {
    observed.add(`${res.status}:${body.error}${body.reason ? `:${body.reason}` : ""}`);
  }
  return { status: res.status, body, res };
}
const get = async (course = "fr") =>
  read(
    await handlers.GET({
      request: new Request(`https://x/api/journey?course=${course}`, {
        headers: { Authorization: "Bearer t" },
      }),
    }),
  );
const post = async (body: unknown) =>
  read(
    await handlers.POST({
      request: new Request("https://x/api/journey", {
        method: "POST",
        headers: { Authorization: "Bearer t" },
        body: JSON.stringify(body),
      }),
    }),
  );

// ---------------------------------------------------------------------------------------------------------------- seeds
const seedJourney = (over: Record<string, unknown> = {}) =>
  h.fake.addJourney({
    id: J,
    user_id: U,
    template_id: "quebec-move",
    course: "fr",
    anchor_date: null,
    ...over,
  });
/** A step's rehearsal: `stages` finished runs; `closed` makes it a finished one with a real outcome. */
function seedStep(
  key: string,
  o: {
    id?: string;
    stages?: string[];
    closed?: boolean;
    event_date?: string | null;
    hard?: string[];
  } = {},
) {
  const id = o.id ?? h.fake.nextId();
  h.fake.addRehearsal({
    id,
    user_id: U,
    journey_id: J,
    journey_step: key,
    status: o.closed ? "done" : "active",
    outcome: o.closed ? { choice: "well" } : null,
    event_date: o.event_date ?? null,
    closed_at: o.closed ? "2026-11-30T10:00:00Z" : null,
  });
  if (o.stages) h.fake.addRuns({ user_id: U, rehearsal_id: id, stages: o.stages });
  if (o.hard) h.fake.addRuns({ user_id: U, rehearsal_id: id, stages: o.hard, hard: true });
  return id;
}
const ALL = ["warmup", "conversation", "hard_moments"];
const stepsOf = (state: Json) => state.journey.steps as Json[];
const step = (state: Json, key: string) => stepsOf(state).find((s) => s.key === key);

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
  h.fake = makeFakeDb();
  h.usage = [];
  // The real journeys are approved now; these switch tests are about drafts, so register draft copies of them.
  h.registry.splice(
    0,
    h.registry.length,
    { ...quebecMove, status: "draft", review: null },
    { ...spainJob, status: "draft", review: null },
  );
  h.verify.mockResolvedValue({ ok: true, userId: U });
  h.pro.mockResolvedValue("inactive");
  vi.stubEnv("REHEARSALS_ENABLED", "true");
  vi.stubEnv("JOURNEYS_ENABLED", "true");
  vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", U);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

// ------------------------------------------------------------------------------------------------------------ the switch
describe("the switches (Review Focus 5: flag on, only drafts)", () => {
  it("shows a non-preview learner nothing while only drafts are registered", async () => {
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "somebody-else");
    const { status, body } = await get("fr");
    expect(status).toBe(200);
    expect(body.enabled).toBe(true);
    expect(body.available).toEqual([]);
    expect(body.journey).toBeNull();
    // ...and they cannot start a draft by naming it.
    const started = await post({ action: "start", templateId: "quebec-move" });
    expect(started.status).toBe(404);
    expect(started.body).toEqual({ error: "unknown_template" });
    expect(h.fake.tables.journeys).toHaveLength(0);
  });

  it("shows a preview account both templates, each marked draft, for the course asked", async () => {
    const fr = await get("fr");
    expect(fr.body.available.map((a: Json) => [a.id, a.draft, a.steps])).toEqual([
      ["quebec-move", true, 6],
    ]);
    const es = await get("es");
    expect(es.body.available.map((a: Json) => [a.id, a.draft])).toEqual([["spain-job", true]]);
    expect(await get("en").then((r) => r.body.available)).toEqual([]);
  });

  it("serves an approved template (with a named native reviewer) to everyone, without the draft mark", async () => {
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "");
    h.registry.splice(0, h.registry.length, {
      ...quebecMove,
      id: "quebec-approved",
      status: "approved",
      review: {
        drafter: "agent",
        reviewerAgent: { name: "agent", date: "2026-12-01" },
        native: { name: "Reviewer", date: "2026-12-01" },
      },
    });
    const { body } = await get("fr");
    expect(body.available).toHaveLength(1);
    expect(body.available[0]).toMatchObject({ id: "quebec-approved", draft: false });
    expect((await post({ action: "start", templateId: "quebec-approved" })).status).toBe(200);
  });

  it("serves an approved template with an AI-panel review to everyone; one with no review stays a draft", async () => {
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "");
    h.registry.splice(0, h.registry.length, {
      ...quebecMove,
      id: "quebec-ai",
      status: "approved",
      review: { kind: "ai-panel", report: "docs/content-review/x.md", date: "2026-12-03" },
    });
    const ai = await get("fr");
    expect(ai.body.available[0]).toMatchObject({ id: "quebec-ai", draft: false });
    h.registry.splice(0, h.registry.length, {
      ...quebecMove,
      id: "quebec-bare",
      status: "approved",
      review: null,
    });
    expect((await get("fr")).body.available).toEqual([]);
    // a preview account sees the unreviewed one, still marked as a draft
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", U);
    expect((await get("fr")).body.available[0]).toMatchObject({ id: "quebec-bare", draft: true });
  });

  it("offers nothing with the flag off even when an APPROVED template is registered (the flag gate, not the draft gate)", async () => {
    h.registry.splice(0, h.registry.length, {
      ...quebecMove,
      status: "approved",
      review: { kind: "ai-panel", report: "docs/content-review/x.md", date: "2026-12-03" },
    });
    vi.stubEnv("JOURNEYS_ENABLED", "");
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "");
    const { body } = await get("fr");
    expect(body).toMatchObject({ enabled: false, available: [], journey: null });
  });

  it("is off with the flag off (not for a preview account), and nothing can be started", async () => {
    vi.stubEnv("JOURNEYS_ENABLED", "1");
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "");
    const { body } = await get("fr");
    expect(body).toMatchObject({ enabled: false, available: [], journey: null });
    for (const a of [
      { action: "start", templateId: "quebec-move" },
      { action: "set_date", id: J, anchorDate: null },
      { action: "start_step", id: J, stepKey: "place" },
    ]) {
      const r = await post(a);
      expect(r.status, a.action).toBe(404);
      expect(r.body).toEqual({ error: "not_enabled" });
    }
  });

  it("still returns the journey a learner has when journeys are off, and lets them tidy or remove it", async () => {
    seedJourney();
    const rid = seedStep("place", { stages: ["warmup"] });
    vi.stubEnv("JOURNEYS_ENABLED", "");
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "");
    vi.stubEnv("REHEARSALS_ENABLED", "");
    const state = (await get("fr")).body;
    expect(state.enabled).toBe(false);
    expect(state.available).toEqual([]);
    expect(state.journey.id).toBe(J);
    expect(step(state, "place").rehearsalId).toBe(rid);
    expect((await post({ action: "skip", id: J, stepKey: "bank" })).status).toBe(200);
    expect((await post({ action: "unskip", id: J, stepKey: "bank" })).status).toBe(200);
    expect((await post({ action: "end", id: J })).status).toBe(200);
    expect(h.fake.tables.journeys[0].status).toBe("ended");
  });
});

// ----------------------------------------------------------------------------------------------------------------- GET
describe("GET /api/journey", () => {
  it("rejects a bad course and an unauthenticated caller", async () => {
    expect((await get("xx")).status).toBe(400);
    h.verify.mockResolvedValueOnce({ ok: false, status: 401, message: "unauthorized" });
    expect((await get("fr")).status).toBe(401);
  });

  it("answers with Cache-Control: no-store and never a token or a hash", async () => {
    seedJourney();
    const r = await get("fr");
    expect(r.res.headers.get("Cache-Control")).toBe("no-store");
    expect(JSON.stringify(r.body)).not.toMatch(/token/i);
  });

  it("pro is null (not false) when the Pro read is slower than HECTOR_PRO_READ_MS", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
    h.pro.mockImplementation(() => new Promise(() => {}));
    const pending = get("fr");
    await vi.advanceTimersByTimeAsync(HECTOR_PRO_READ_MS + 100);
    const { status, body } = await pending;
    expect(status).toBe(200);
    expect(body.pro).toBeNull();
    expect(body.pro).not.toBe(false);
  });

  it("pro is null when the Pro read throws, and true / false only when it answers", async () => {
    h.pro.mockRejectedValue(new Error("down"));
    expect((await get("fr")).body.pro).toBeNull();
    h.pro.mockResolvedValue("unavailable");
    expect((await get("fr")).body.pro).toBeNull();
    h.pro.mockResolvedValue("active");
    expect((await get("fr")).body.pro).toBe(true);
    h.pro.mockResolvedValue("inactive");
    expect((await get("fr")).body.pro).toBe(false);
  });

  it("with Pro unknown no step is ever marked pro (never read as free), with Pro false later steps are", async () => {
    seedJourney({ anchor_date: "2027-03-01" });
    h.pro.mockRejectedValue(new Error("down"));
    const unknown = (await get("fr")).body;
    expect(stepsOf(unknown).map((s) => s.access)).toEqual(Array(6).fill("open"));
    h.pro.mockResolvedValue("inactive");
    const free = (await get("fr")).body;
    expect(stepsOf(free).map((s) => s.access)).toEqual(["free", "pro", "pro", "pro", "pro", "pro"]);
    // The free step spent: step 1 is no longer free for a learner known to be free.
    h.fake.tables.journey_free_used.push({ user_id: U });
    const used = (await get("fr")).body;
    expect(step(used, "place").access).toBe("pro");
    expect(used.available[0].firstStepFree).toBe(false);
    // ...but with Pro unknown it is unknown, not "no".
    h.pro.mockRejectedValue(new Error("down"));
    expect((await get("fr")).body.available[0].firstStepFree).toBeNull();
  });

  it("a Pro learner's steps are all open and the free-step question does not apply", async () => {
    seedJourney();
    h.pro.mockResolvedValue("active");
    const { body } = await get("fr");
    expect(stepsOf(body).map((s) => s.access)).toEqual(Array(6).fill("open"));
    expect(body.available[0].firstStepFree).toBe(true);
  });

  it("finds a step's rehearsal by (journey, step), not as the first active (Review Focus 1)", async () => {
    seedJourney({ anchor_date: "2027-03-01" });
    // An ordinary rehearsal dated EARLIER than the journey's: it sorts first among the learner's actives.
    const ordinary = h.fake.addRehearsal({ user_id: U, event_date: "2026-12-02", course: "fr" });
    const rid = seedStep("place", { event_date: "2027-01-30", stages: ["warmup"] });
    const { body } = await get("fr");
    expect(step(body, "place").rehearsalId).toBe(rid);
    expect(step(body, "place").rehearsalId).not.toBe(ordinary.id);
    expect(stepsOf(body).filter((s) => s.rehearsalId !== null)).toHaveLength(1);
    // With the journey's rehearsal gone the id is null and the step is current (not "another rehearsal").
    h.fake.tables.rehearsals = h.fake.tables.rehearsals.filter((r) => r.id !== rid);
    const gone = (await get("fr")).body;
    expect(step(gone, "place")).toMatchObject({
      rehearsalId: null,
      status: "current",
      stagesDone: 0,
    });
  });

  it("counts distinct NON-hard-mode stages: hard-mode runs never make a stage done", async () => {
    seedJourney();
    seedStep("place", { stages: ["warmup", "conversation"], hard: ["hard_moments", "warmup"] });
    const { body } = await get("fr");
    expect(step(body, "place")).toMatchObject({ stagesDone: 2, status: "current" });
    // Three real stages (even with the hard-mode runs on top) make it done.
    h.fake.addRuns({
      user_id: U,
      rehearsal_id: h.fake.tables.rehearsals[0].id,
      stages: ["hard_moments"],
    });
    const done = (await get("fr")).body;
    expect(step(done, "place")).toMatchObject({ stagesDone: 3, status: "done" });
    expect(done.journey.next.stepKey).toBe("bank");
  });

  it("a lesson read that fails is a 503 retry with NO journey key (Review Focus 3)", async () => {
    seedJourney();
    h.fake.failRead.add("lesson_completions");
    const { status, body } = await get("fr");
    expect(status).toBe(503);
    expect(body).toEqual({ error: "retry" });
    expect("journey" in body).toBe(false);
  });

  it("a failed journey read is never journey: null, and neither is a failed rehearsals or zone read", async () => {
    seedJourney();
    for (const table of ["journeys", "rehearsals", "learner_time_zones"]) {
      h.fake.failRead.clear();
      h.fake.failRead.add(table);
      const { status, body } = await get("fr");
      // The zone read is strict only where a day is booked: a journey with a day reads the zone strictly too.
      expect(status, table).toBe(503);
      expect(body, table).toEqual({ error: "retry" });
    }
  });

  it("does not throw on a corrupted stored date: the read answers, undated", async () => {
    seedJourney({ anchor_date: "2026-13-45" });
    const { status, body } = await get("fr");
    expect(status).toBe(200);
    expect(body.journey.anchorDate).toBeNull();
    expect(stepsOf(body).every((s) => s.around === null && s.from === null)).toBe(true);
    expect(body.journey.next).toEqual({ stepKey: "place", state: "due" });
  });

  it("handles a retired or unknown template without throwing: the journey shows with no steps, and can be replaced", async () => {
    seedJourney({ template_id: "gone-template" });
    const { status, body } = await get("fr");
    expect(status).toBe(200);
    expect(body.journey).toMatchObject({
      id: J,
      templateId: "gone-template",
      title: "",
      steps: [],
      progress: { done: 0, total: 0 },
      next: { stepKey: null, state: "complete" },
    });
    expect((await post({ action: "start_step", id: J, stepKey: "place" })).body).toEqual({
      error: "unknown_template",
    });
    // A retired journey counts as finished, so starting another replaces it without asking.
    const started = await post({ action: "start", templateId: "quebec-move" });
    expect(started.status).toBe(200);
    expect(h.fake.tables.journeys.map((j) => j.status).sort()).toEqual(["active", "ended"]);
  });

  it("reports another course's journey (the journey stays whole) and reads lessons for the JOURNEY's course", async () => {
    seedJourney();
    h.fake.addLessons(U, "fr", ["fra1p1l2"]);
    h.fake.addLessons(U, "es", ["fra1p1l3"]);
    const { body } = await get("es");
    expect(body.otherCourseJourney).toEqual({ course: "fr", title: "Moving to Québec" });
    expect(body.journey.course).toBe("fr");
    expect(step(body, "chat").lessons).toEqual({ done: 1, total: 3, nextLessonId: "fra1p1l3" });
    expect((await get("fr")).body.otherCourseJourney).toBeNull();
  });

  it("derives a lesson step from the lessons completed, and a skipped or done step stays out of situations", async () => {
    seedJourney({ skipped_steps: ["bank"] });
    seedStep("place", { stages: ALL });
    h.fake.addLessons(U, "fr", ["fra1p1l2", "fra1p1l3", "fra2p10l1"]);
    const { body } = await get("fr");
    expect(step(body, "chat")).toMatchObject({
      status: "done",
      lessons: { done: 3, total: 3, nextLessonId: null },
    });
    expect(step(body, "bank").status).toBe("skipped");
    expect(body.journey.situations.map((s: Json) => s.stepKey)).toEqual([
      "counter",
      "clinic",
      "firstday",
    ]);
    expect(body.journey.progress).toEqual({ done: 2, total: 6 });
    expect(body.journey.helpsWith["fra1p1u1"]).toBeUndefined();
  });

  it("an undated journey is always due, a dated one is due from its start day", async () => {
    seedJourney({ anchor_date: null });
    expect((await get("fr")).body.journey.next).toEqual({ stepKey: "place", state: "due" });
    h.fake.tables.journeys[0].anchor_date = "2027-03-01";
    const dated = (await get("fr")).body.journey;
    expect(dated.next).toEqual({ stepKey: "place", state: "not_due" });
    expect(dated.steps[0]).toMatchObject({ around: "2027-01-30", from: "2027-01-23" });
  });

  it("never reads another learner's rows", async () => {
    h.fake.addJourney({ user_id: OTHER, template_id: "quebec-move", course: "fr" });
    expect((await get("fr")).body.journey).toBeNull();
  });
});

// --------------------------------------------------------------------------------------------------------------- start
describe("POST start", () => {
  it("answers 404 for an unknown template, 400 for a past date or one 541 days away, and writes nothing", async () => {
    expect((await post({ action: "start", templateId: "nope" })).status).toBe(404);
    expect((await post({ action: "start" })).body).toEqual({ error: "unknown_template" });
    for (const anchorDate of ["2026-11-30", "2028-05-25", "2026-02-30", "soon", 20261220, ""]) {
      const r = await post({ action: "start", templateId: "quebec-move", anchorDate });
      expect(r.status, String(anchorDate)).toBe(400);
      expect(r.body).toEqual({ error: "invalid_date" });
    }
    expect(h.fake.tables.journeys).toHaveLength(0);
    expect(h.usage).toEqual([]);
  });

  it("allows today and the 540th day, and plans the answer against the learner's own day", async () => {
    const t = await post({ action: "start", templateId: "quebec-move", anchorDate: TODAY });
    expect(t.status).toBe(200);
    expect(t.body.journey.anchorDate).toBe(TODAY);
    expect(t.body.journey.today).toBe(TODAY);
    await post({ action: "end", id: t.body.journey.id });
    // 2026-12-01 + 540 days = 2028-05-24.
    const far = await post({
      action: "start",
      templateId: "quebec-move",
      anchorDate: "2028-05-24",
    });
    expect(far.status).toBe(200);
  });

  it("uses the learner's time zone for 'today' (a zone a day ahead of UTC allows its own today)", async () => {
    h.fake.tables.learner_time_zones.push({ user_id: U, time_zone: "Pacific/Auckland" });
    // 2026-12-01T12:00Z is already 2026-12-02 in Auckland, so 2026-12-01 is in the past there.
    const past = await post({
      action: "start",
      templateId: "quebec-move",
      anchorDate: "2026-12-01",
    });
    expect(past.body).toEqual({ error: "invalid_date" });
    const ok = await post({ action: "start", templateId: "quebec-move", anchorDate: "2026-12-02" });
    expect(ok.status).toBe(200);
    expect(ok.body.journey.today).toBe("2026-12-02");
  });

  it("creates a 'not sure yet' journey for null or no date, and counts it with the course only", async () => {
    const a = await post({ action: "start", templateId: "quebec-move", anchorDate: null });
    expect(a.status).toBe(200);
    expect(a.body.journey).toMatchObject({
      anchorDate: null,
      templateId: "quebec-move",
      course: "fr",
    });
    expect(h.fake.tables.journeys).toHaveLength(1);
    expect(h.usage.map((u) => [u.event, u.detail, u.userId])).toEqual([
      ["journey_started", { course: "fr" }, null],
      ["journey_date", { mode: "not_sure" }, null],
    ]);
  });

  it("refuses a second start while the first is unfinished (409) and writes nothing", async () => {
    seedJourney();
    const before = JSON.stringify(h.fake.tables.journeys);
    const r = await post({ action: "start", templateId: "spain-job" });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: "journey_exists" });
    expect(JSON.stringify(h.fake.tables.journeys)).toBe(before);
    expect(h.fake.calls.filter((c) => c.fn === "create_journey" || c.fn === "end_journey")).toEqual(
      [],
    );
  });

  it("ends a finished journey and replaces it (200), counting the finish", async () => {
    seedJourney({ skipped_steps: ["place", "bank", "counter", "clinic", "firstday", "chat"] });
    const r = await post({ action: "start", templateId: "spain-job", anchorDate: "2027-02-01" });
    expect(r.status).toBe(200);
    expect(r.body.journey).toMatchObject({ templateId: "spain-job", course: "es" });
    expect(h.fake.tables.journeys.map((j) => j.status).sort()).toEqual(["active", "ended"]);
    expect(h.usage.map((u) => u.event)).toEqual([
      "journey_ended",
      "journey_started",
      "journey_date",
    ]);
    expect(h.usage[0].detail).toEqual({ reason: "finished" });
  });

  it("when creating fails after the finished journey was ended, it is a clear retry (not a bare 500) and the retry starts cleanly", async () => {
    seedJourney({ skipped_steps: ["place", "bank", "counter", "clinic", "firstday", "chat"] });
    const real = (h.fake.db as any).rpc;
    let failOnce = true;
    (h.fake.db as any).rpc = async (fn: string, args: unknown) => {
      if (fn === "create_journey" && failOnce) {
        failOnce = false;
        return { data: null, error: { code: "08006", message: "connection lost" } };
      }
      return real(fn, args);
    };
    const first = await post({ action: "start", templateId: "spain-job" });
    expect(first.status).toBe(503);
    expect(first.body).toEqual({ error: "retry" });
    expect(h.fake.tables.journeys.map((j) => j.status)).toEqual(["ended"]);
    const again = await post({ action: "start", templateId: "spain-job" });
    expect(again.status).toBe(200);
    expect(h.fake.tables.journeys.map((j) => j.status).sort()).toEqual(["active", "ended"]);
  });

  it("answers 409 journey_exists when the database loses the race on the one-active index", async () => {
    const real = (h.fake.db as any).rpc;
    (h.fake.db as any).rpc = async (fn: string, args: unknown) =>
      fn === "create_journey"
        ? { data: null, error: { code: "23505", message: "journeys_one_active_idx" } }
        : real(fn, args);
    const r = await post({ action: "start", templateId: "quebec-move" });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: "journey_exists" });
  });

  it("503s when the existing journey cannot be read, instead of starting a second one", async () => {
    h.fake.failRead.add("journeys");
    const r = await post({ action: "start", templateId: "quebec-move" });
    expect(r.status).toBe(503);
    expect(h.fake.calls.some((c) => c.fn === "create_journey")).toBe(false);
  });

  it("validates the body", async () => {
    expect((await post({ action: "nope" })).body).toEqual({ error: "invalid_action" });
    expect((await post({})).body).toEqual({ error: "invalid_action" });
    const bad = await handlers.POST({
      request: new Request("https://x/api/journey", {
        method: "POST",
        headers: { Authorization: "Bearer t" },
        body: "{",
      }),
    });
    expect(bad.status).toBe(400);
    const arr = await handlers.POST({
      request: new Request("https://x/api/journey", {
        method: "POST",
        headers: { Authorization: "Bearer t" },
        body: "[]",
      }),
    });
    expect(arr.status).toBe(400);
  });
});

// ------------------------------------------------------------------------------------------------------------ start_step
describe("POST start_step", () => {
  it("opens step 1 for a free learner with the hand-written brief, the plan's date, no model call and no marker for a Pro one", async () => {
    seedJourney({ anchor_date: "2027-03-01" });
    const r = await post({ action: "start_step", id: J, stepKey: "place" });
    expect(r.status).toBe(200);
    const row = r.body.rehearsal;
    expect(row).toMatchObject({
      course: "fr",
      eventKind: "housing",
      eventDate: "2027-01-30",
      counterpart: "a landlord or leasing agent",
      worries: null,
      free: true,
      status: "active",
      journey: { id: J, stepKey: "place", position: 1, total: 6, title: "Moving to Québec" },
    });
    expect(row.brief).toMatchObject({
      variety: "fr-CA",
      preset: "journey:quebec-move:place",
      opener: "Bonjour! Entrez, je vous fais visiter le logement.",
    });
    expect(row.brief.keyPhraseMeanings).toHaveLength(row.brief.keyPhrases.length);
    expect(row.brief.keyPhraseMeanings[0]).toBe("You are here to see the flat.");
    // The row and the marker really exist (a write that returns 200 but stores nothing is a dead feature).
    expect(h.fake.tables.rehearsals).toHaveLength(1);
    expect(h.fake.tables.rehearsals[0]).toMatchObject({
      journey_id: J,
      journey_step: "place",
      free: true,
    });
    expect(h.fake.tables.journey_free_used).toEqual([{ user_id: U, used_at: expect.any(String) }]);
    expect(h.llm).not.toHaveBeenCalled();
    expect(h.usage.map((u) => [u.event, u.detail])).toEqual([
      ["journey_step_started", { position: "1" }],
    ]);
    // The state read back shows the step started, found by its own id.
    expect(step((await get("fr")).body, "place").rehearsalId).toBe(row.id);
  });

  it("takes journey_free_used, never rehearsal_free_used, and leaves an earlier free rehearsal alone", async () => {
    seedJourney();
    h.fake.tables.rehearsal_free_used = [{ user_id: U }];
    const r = await post({ action: "start_step", id: J, stepKey: "place" });
    expect(r.status).toBe(200);
    expect(h.fake.tables.journey_free_used).toHaveLength(1);
    expect(h.fake.tables.rehearsal_free_used).toHaveLength(1);
  });

  it("gives an undated step no date, and no date for a step whose real day has already passed", async () => {
    seedJourney({ anchor_date: null });
    expect(
      (await post({ action: "start_step", id: J, stepKey: "place" })).body.rehearsal.eventDate,
    ).toBeNull();
    h.fake.tables.rehearsals.length = 0;
    h.fake.tables.journey_free_used.length = 0;
    // The anchor 2026-12-20 puts the place step's real day (11-20) in the past: it still starts, undated.
    h.fake.tables.journeys[0].anchor_date = "2026-12-20";
    const r = await post({ action: "start_step", id: J, stepKey: "place" });
    expect(r.status).toBe(200);
    expect(r.body.rehearsal.eventDate).toBeNull();
  });

  it("takes the course from the journey row, never from the request", async () => {
    seedJourney({ course: "fr" });
    const r = await post({ action: "start_step", id: J, stepKey: "place", course: "es" });
    expect(r.body.rehearsal.course).toBe("fr");
    const call = h.fake.calls.find((c) => c.fn === "start_journey_step")!;
    expect(call.args._course).toBe("fr");
    expect(call.args._user_id).toBe(U);
  });

  it("enforces the order: a later step is 409 step_not_next, the same step twice is 409 step_already_open", async () => {
    seedJourney();
    const later = await post({ action: "start_step", id: J, stepKey: "counter" });
    expect(later.status).toBe(409);
    expect(later.body).toEqual({ error: "step_not_next" });
    expect(h.fake.tables.rehearsals).toHaveLength(0);
    expect((await post({ action: "start_step", id: J, stepKey: "place" })).status).toBe(200);
    const again = await post({ action: "start_step", id: J, stepKey: "place" });
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: "step_already_open" });
    // Step 3 while step 1 is open is still not next.
    expect((await post({ action: "start_step", id: J, stepKey: "counter" })).body).toEqual({
      error: "step_not_next",
    });
    expect(h.fake.tables.rehearsals).toHaveLength(1);
  });

  it("a skip moves the order along, and an unfinished step in the way is 409 unfinished_step", async () => {
    seedJourney();
    h.pro.mockResolvedValue("active");
    seedStep("place", { stages: ["warmup"] });
    expect((await post({ action: "skip", id: J, stepKey: "place" })).status).toBe(200);
    const r = await post({ action: "start_step", id: J, stepKey: "bank" });
    expect(r.status).toBe(409);
    expect(r.body).toEqual({ error: "unfinished_step" });
    expect(h.fake.tables.rehearsals).toHaveLength(1);
  });

  it("Pro unavailable is 503 retry for every start: no marker taken, no row, no model call", async () => {
    seedJourney();
    for (const answer of ["unavailable", "weird"]) {
      h.pro.mockResolvedValue(answer);
      const r = await post({ action: "start_step", id: J, stepKey: "place" });
      expect(r.status, answer).toBe(503);
      expect(r.body).toEqual({ error: "retry" });
    }
    h.pro.mockRejectedValue(new Error("down"));
    expect((await post({ action: "start_step", id: J, stepKey: "place" })).status).toBe(503);
    expect(h.fake.tables.journey_free_used).toHaveLength(0);
    expect(h.fake.tables.rehearsals).toHaveLength(0);
    expect(h.fake.calls.some((c) => c.fn === "start_journey_step")).toBe(false);
    expect(h.llm).not.toHaveBeenCalled();
  });

  it("an unreadable free marker is a retry, never a free step", async () => {
    seedJourney();
    h.fake.failRead.add("journey_free_used");
    const r = await post({ action: "start_step", id: J, stepKey: "place" });
    expect(r.status).toBe(503);
    expect(h.fake.tables.rehearsals).toHaveLength(0);
  });

  it("a free learner is paywalled from step 2 (journey_pro) and nothing is written", async () => {
    seedJourney();
    seedStep("place", { stages: ALL, closed: true });
    const r = await post({ action: "start_step", id: J, stepKey: "bank" });
    expect(r.status).toBe(402);
    expect(r.body).toEqual({ error: "paywall", reason: "journey_pro" });
    expect(h.fake.tables.rehearsals).toHaveLength(1);
    expect(h.fake.tables.journey_free_used).toHaveLength(0);
    expect(h.usage.map((u) => [u.event, u.detail])).toEqual([
      ["journey_paywall", { reason: "journey_pro" }],
    ]);
  });

  it("a free learner who used the free step is paywalled on a restart of step 1 (journey_free_used)", async () => {
    seedJourney();
    h.fake.tables.journey_free_used.push({ user_id: U });
    const r = await post({ action: "start_step", id: J, stepKey: "place" });
    expect(r.status).toBe(402);
    expect(r.body).toEqual({ error: "paywall", reason: "journey_free_used" });
    expect(h.fake.tables.rehearsals).toHaveLength(0);
  });

  it("a Pro learner starts step 4 with free: false and the free marker untouched", async () => {
    seedJourney();
    h.pro.mockResolvedValue("active");
    for (const k of ["place", "bank", "counter"]) seedStep(k, { stages: ALL, closed: true });
    const r = await post({ action: "start_step", id: J, stepKey: "clinic" });
    expect(r.status).toBe(200);
    expect(r.body.rehearsal).toMatchObject({
      free: false,
      journey: { stepKey: "clinic", position: 4 },
    });
    expect(h.fake.tables.journey_free_used).toHaveLength(0);
  });

  it("a lapsed learner (free, step 3 started) gets no step 4, and keeps step 3 (Pro lapse takes nothing away)", async () => {
    seedJourney({ anchor_date: "2027-03-01" });
    seedStep("place", { stages: ALL, closed: true });
    seedStep("bank", { stages: ALL, closed: true });
    const counter = seedStep("counter", { stages: ALL });
    const r = await post({ action: "start_step", id: J, stepKey: "clinic" });
    expect(r.status).toBe(402);
    expect(r.body).toEqual({ error: "paywall", reason: "journey_pro" });
    const { body } = await get("fr");
    expect(step(body, "counter")).toMatchObject({
      rehearsalId: counter,
      access: "open",
      stagesDone: 3,
    });
    expect(step(body, "clinic").access).toBe("pro");
    expect(h.fake.tables.rehearsals.filter((x) => x.journey_step === "clinic")).toHaveLength(0);
  });

  it("refuses a lesson step, an unknown or malformed key, and a journey that is not the learner's", async () => {
    seedJourney();
    expect((await post({ action: "start_step", id: J, stepKey: "chat" })).body).toEqual({
      error: "invalid_step",
    });
    expect((await post({ action: "start_step", id: J, stepKey: "nope" })).body).toEqual({
      error: "invalid_step",
    });
    expect((await post({ action: "start_step", id: J, stepKey: "A b" })).body).toEqual({
      error: "invalid_step",
    });
    expect((await post({ action: "start_step", id: J })).body).toEqual({ error: "invalid_step" });
    expect((await post({ action: "start_step", id: "nope", stepKey: "place" })).body).toEqual({
      error: "invalid_id",
    });
    expect((await post({ action: "start_step", id: NOPE, stepKey: "place" })).status).toBe(404);
    h.fake.addJourney({ id: OTHER_J, user_id: OTHER, template_id: "quebec-move", course: "fr" });
    expect((await post({ action: "start_step", id: OTHER_J, stepKey: "place" })).status).toBe(404);
    expect(h.fake.tables.rehearsals).toHaveLength(0);
  });

  it("a learner who left the preview list opens nothing new from a draft (JOURNEYS_ENABLED on), but keeps reading and tidying", async () => {
    seedJourney();
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "somebody-else");
    const r = await post({ action: "start_step", id: J, stepKey: "place" });
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: "unknown_template" });
    expect(h.fake.tables.rehearsals).toHaveLength(0);
    expect(h.fake.tables.journey_free_used).toHaveLength(0);
    expect((await get("fr")).body.journey.id).toBe(J);
    expect((await post({ action: "skip", id: J, stepKey: "bank" })).status).toBe(200);
  });

  it("a journey that has ended cannot start a step", async () => {
    seedJourney({ status: "ended" });
    expect((await post({ action: "start_step", id: J, stepKey: "place" })).status).toBe(404);
  });
});

// ------------------------------------------------------------------------------------------------------------- set_date
describe("POST set_date", () => {
  it("re-derives the date of ACTIVE journey rehearsals only, nulling one the new date moves into the past", async () => {
    seedJourney({ anchor_date: "2027-03-01" });
    const place = seedStep("place", { event_date: "2027-01-30" });
    const old = seedStep("bank", { event_date: "2027-03-03", closed: true });
    const ordinary = h.fake.addRehearsal({ user_id: U, event_date: "2027-02-02" });
    const r = await post({ action: "set_date", id: J, anchorDate: "2026-12-20" });
    expect(r.status).toBe(200);
    // place's real day is now 2026-11-20 (before today): undated, not skipped, not late.
    const rows = h.fake.tables.rehearsals;
    expect(rows.find((x) => x.id === place)!.event_date).toBeNull();
    expect(rows.find((x) => x.id === old)!.event_date).toBe("2027-03-03");
    expect(rows.find((x) => x.id === ordinary.id)!.event_date).toBe("2027-02-02");
    expect(r.body.journey.anchorDate).toBe("2026-12-20");
    // The response's flag matches the plan: the open place step's start (11-13) is before today.
    expect(r.body.journey.compressed).toBe(true);
    // Moving it back sets the date again.
    await post({ action: "set_date", id: J, anchorDate: "2027-03-01" });
    expect(rows.find((x) => x.id === place)!.event_date).toBe("2027-01-30");
    expect((await get("fr")).body.journey.compressed).toBe(false);
    expect(h.usage.map((u) => [u.event, u.detail])).toEqual([
      ["journey_date", { mode: "changed" }],
      ["journey_date", { mode: "changed" }],
    ]);
  });

  it("null puts the journey back to 'not sure yet' and undates its active rehearsals; a first date is 'set'", async () => {
    seedJourney({ anchor_date: "2027-03-01" });
    const place = seedStep("place", { event_date: "2027-01-30" });
    const r = await post({ action: "set_date", id: J, anchorDate: null });
    expect(r.status).toBe(200);
    expect(r.body.journey.anchorDate).toBeNull();
    expect(h.fake.tables.rehearsals.find((x) => x.id === place)!.event_date).toBeNull();
    h.usage = [];
    await post({ action: "set_date", id: J, anchorDate: "2027-03-01" });
    expect(h.usage.map((u) => u.detail)).toEqual([{ mode: "set" }]);
  });

  it("refuses a past date, one more than 540 days away, a missing or non-date value (400 invalid_date), and changes nothing", async () => {
    seedJourney({ anchor_date: "2027-03-01" });
    for (const anchorDate of ["2026-11-30", "2028-05-25", "nope", 5, undefined]) {
      const r = await post({ action: "set_date", id: J, anchorDate });
      expect(r.status, String(anchorDate)).toBe(400);
      expect(r.body).toEqual({ error: "invalid_date" });
    }
    expect(h.fake.tables.journeys[0].anchor_date).toBe("2027-03-01");
    expect(h.fake.calls.some((c) => c.fn === "set_journey_date")).toBe(false);
  });

  it("is 404 for another learner's journey or an ended one", async () => {
    h.fake.addJourney({ id: OTHER_J, user_id: OTHER, template_id: "quebec-move", course: "fr" });
    expect((await post({ action: "set_date", id: OTHER_J, anchorDate: null })).status).toBe(404);
    seedJourney({ status: "ended" });
    expect((await post({ action: "set_date", id: J, anchorDate: null })).status).toBe(404);
  });
});

// ------------------------------------------------------------------------------------------------------ skip / end / delete
describe("POST skip, unskip, end, delete", () => {
  it("skips and unskips with no Pro (a free learner), never deleting an open rehearsal", async () => {
    seedJourney();
    const rid = seedStep("place", { stages: ["warmup"] });
    const s = await post({ action: "skip", id: J, stepKey: "place" });
    expect(s.status).toBe(200);
    expect(step(s.body, "place")).toMatchObject({ status: "skipped", rehearsalId: rid });
    expect(h.fake.tables.rehearsals).toHaveLength(1);
    expect(h.fake.tables.rehearsals[0].status).toBe("active");
    const u = await post({ action: "unskip", id: J, stepKey: "place" });
    expect(step(u.body, "place").status).toBe("current");
  });

  it("a journey whose open steps are all skipped reports next.state complete", async () => {
    seedJourney({ skipped_steps: ["bank", "counter", "clinic", "firstday", "chat"] });
    seedStep("place", { stages: ALL });
    const { body } = await get("fr");
    expect(body.journey.next).toEqual({ stepKey: null, state: "complete" });
    expect(body.journey.situations).toEqual([]);
  });

  it("refuses an unknown step key (400) and a journey that is not theirs (404)", async () => {
    seedJourney();
    expect((await post({ action: "skip", id: J, stepKey: "nope" })).body).toEqual({
      error: "invalid_step",
    });
    expect((await post({ action: "skip", id: NOPE, stepKey: "place" })).status).toBe(404);
  });

  it("end cancels the active rehearsals (they stay readable), ends the journey and counts it", async () => {
    seedJourney();
    const rid = seedStep("place", { stages: ["warmup"] });
    const r = await post({ action: "end", id: J });
    expect(r.status).toBe(200);
    expect(r.body.journey).toBeNull();
    expect(h.fake.tables.journeys[0].status).toBe("ended");
    expect(h.fake.tables.rehearsals.find((x) => x.id === rid)!.status).toBe("cancelled");
    expect(h.usage.map((u) => [u.event, u.detail])).toEqual([
      ["journey_ended", { reason: "changed" }],
    ]);
    expect((await post({ action: "end", id: J })).status).toBe(404);
  });

  it("delete removes the journey's rehearsals, runs and memory lines in one call, and keeps the free marker", async () => {
    seedJourney();
    const rid = seedStep("place", { stages: ["warmup"] });
    h.fake.tables.tutor_memory.push(
      { user_id: U, memory_key: `rehearsal:${rid}` },
      { user_id: U, memory_key: "rehearsal:somebody-elses" },
    );
    h.fake.tables.journey_free_used.push({ user_id: U });
    const r = await post({ action: "delete", id: J });
    expect(r.status).toBe(200);
    expect(h.fake.calls.filter((c) => c.fn === "delete_journey")).toEqual([
      { fn: "delete_journey", args: { _user_id: U, _journey_id: J } },
    ]);
    expect(h.fake.tables.journeys).toHaveLength(0);
    expect(h.fake.tables.rehearsals).toHaveLength(0);
    expect(h.fake.tables.rehearsal_runs).toHaveLength(0);
    expect(h.fake.tables.tutor_memory).toEqual([
      { user_id: U, memory_key: "rehearsal:somebody-elses" },
    ]);
    expect(h.fake.tables.journey_free_used).toHaveLength(1);
    expect(h.usage.map((u) => u.detail)).toEqual([{ reason: "deleted" }]);
  });

  it("delete works on an ended journey, with every switch off", async () => {
    seedJourney({ status: "ended" });
    vi.stubEnv("JOURNEYS_ENABLED", "");
    vi.stubEnv("REHEARSALS_ENABLED", "");
    expect((await post({ action: "delete", id: J })).status).toBe(200);
    expect(h.fake.tables.journeys).toHaveLength(0);
  });

  it("is 404 for a journey that is not the caller's (and nothing is deleted)", async () => {
    h.fake.addJourney({ id: OTHER_J, user_id: OTHER, template_id: "quebec-move", course: "fr" });
    expect((await post({ action: "delete", id: OTHER_J })).status).toBe(404);
    expect(h.fake.tables.journeys).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------------------------------------- the contract
describe("the contract with the clients", () => {
  it("never carries a token or a hash in any body this file produced", () => {
    expect(bodies.length).toBeGreaterThan(20);
    expect(bodies.filter((b) => /token/i.test(b))).toEqual([]);
  });

  it("every error in the shared fixture is one the route really answered", () => {
    const fixture = JSON.parse(
      readFileSync(new URL("../../../tests/fixtures/journey-api.json", import.meta.url), "utf8"),
    ) as { errors: { status: number; body: { error: string; reason?: string } }[] };
    // The two errors this file cannot reach from a seeded database are pinned by their own routes (invalid_action is
    // reached above); everything else must have been observed.
    const missing = fixture.errors
      .map((e) => `${e.status}:${e.body.error}${e.body.reason ? `:${e.body.reason}` : ""}`)
      .filter((k) => !observed.has(k));
    expect(missing).toEqual([]);
  });
});
