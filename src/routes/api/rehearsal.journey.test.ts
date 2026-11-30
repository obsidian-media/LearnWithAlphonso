import { beforeEach, describe, expect, it, vi } from "vitest";
import { PRESET_IDS } from "@/lib/rehearsal-presets";
import { parseRehearsalState } from "@/lib/rehearsal-api";

/**
 * /api/rehearsal and journey steps (rehearsals v4, task A3): the cap pre-check ignores a journey's rows, the `journey`
 * field, "first active" is never a journey row, and a journey's date and brief cannot be reached through the ordinary
 * adjust / moved paths. The registry is stubbed so these tests do not depend on what is authored in it.
 */
const J1 = "00000000-0000-4000-8000-0000000000a1";
const R_ORD = "00000000-0000-4000-8000-0000000000b1";
const R_ORD2 = "00000000-0000-4000-8000-0000000000b2";
const R_JOURNEY = "00000000-0000-4000-8000-0000000000c1";

const h = vi.hoisted(() => ({
  authorize: vi.fn(),
  verify: vi.fn(),
  charge: vi.fn(),
  llm: vi.fn(),
  pro: vi.fn(),
  blocked: vi.fn(),
  rpcs: [] as { fn: string; args: Record<string, unknown> }[],
  /** The learner's ACTIVE rows, and the row a by-id read finds. */
  actives: [] as Record<string, unknown>[],
  byId: null as Record<string, unknown> | null,
  journeys: [] as { id: string; template_id: string }[],
  journeysError: false,
  freeUsed: false,
  rpcData: null as unknown,
}));

vi.mock("@/lib/ai-consent.server", () => ({ authorizeAiRequest: h.authorize }));
vi.mock("@/lib/ai-quota.server", () => ({ verifyAuth: h.verify }));
vi.mock("@/lib/llm-chat-model.server", () => ({
  resolveLlmApiKey: () => "k",
  resolveLlmChatModel: () => "m",
}));
vi.mock("@/lib/llm-chat.server", () => ({ llmChatCompletion: h.llm }));
vi.mock("@/lib/call-recap.server", () => ({ proStateFor: h.pro }));
vi.mock("@/lib/ops-events.server", () => ({
  OPS_EVENT_SUCCESS_PATH_TIMEOUT_MS: 500,
  recordOpsEvent: async () => {},
}));
vi.mock("@/lib/ai-safety", () => ({
  makeBlockedTermCheck: () => async () => [],
  filterModelOutputs: async (t: string[]) => h.blocked(t),
}));
vi.mock("@/lib/journey-templates", () => ({
  findJourneyTemplate: (id: string) =>
    id === "tpl-es"
      ? {
          id: "tpl-es",
          course: "es",
          title: "New job in Spain",
          voiceHint: { accent: "Spain" },
          steps: ["place", "bank", "doctor", "work"].map((key) => ({ key })),
        }
      : id === "tpl-fr"
        ? {
            id: "tpl-fr",
            course: "fr",
            title: "Moving to Québec",
            steps: ["place", "bank", "phone", "school", "work", "friends"].map((key) => ({ key })),
          }
        : null,
}));
vi.mock("@/integrations/supabase/client.server", () => {
  const from = (table: string) => {
    const ops: { m: string; args: unknown[] }[] = [];
    const q: Record<string, unknown> = {};
    const resolve = () => {
      if (table === "journeys")
        return h.journeysError
          ? { data: null, error: { message: "down" } }
          : { data: h.journeys, error: null };
      if (table === "rehearsal_free_used")
        return { data: h.freeUsed ? { user_id: "u1" } : null, error: null };
      if (table === "rehearsals") {
        if (ops.some((o) => o.m === "maybeSingle")) return { data: h.byId, error: null };
        if (ops.some((o) => o.m === "eq" && o.args[0] === "status" && o.args[1] === "active"))
          return { data: h.actives, error: null };
        return { data: [], error: null };
      }
      if (ops.some((o) => o.m === "maybeSingle")) return { data: null, error: null };
      return { data: [], error: null };
    };
    for (const m of ["select", "eq", "neq", "order", "limit", "delete", "in"])
      q[m] = (...args: unknown[]) => {
        ops.push({ m, args });
        return q;
      };
    q.maybeSingle = async () => {
      ops.push({ m: "maybeSingle", args: [] });
      return resolve();
    };
    q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) =>
      Promise.resolve(resolve()).then(ok, bad);
    return q;
  };
  return {
    supabaseAdmin: {
      from,
      rpc: async (fn: string, args: Record<string, unknown>) => {
        if (fn === "close_stale_rehearsals") return { data: 0, error: null };
        h.rpcs.push({ fn, args });
        return { data: h.rpcData ?? ordinaryRow(), error: null };
      },
    },
  };
});

const row = (over: Record<string, unknown> = {}) => ({
  id: R_ORD,
  user_id: "u1",
  course: "fr",
  event_kind: "housing",
  event_date: null,
  counterpart: "a landlord",
  worries: null,
  brief: { setting: "x" },
  status: "active",
  free: false,
  outcome: null,
  created_at: "2026-12-01T10:00:00Z",
  closed_at: null,
  journey_id: null,
  journey_step: null,
  ...over,
});
const ordinaryRow = (over: Record<string, unknown> = {}) => row(over);
const journeyRow = (over: Record<string, unknown> = {}) =>
  row({ id: R_JOURNEY, journey_id: J1, journey_step: "bank", ...over });

const { Route } = await import("./rehearsal");
const handlers = Route.options.server!.handlers as unknown as {
  POST: (o: { request: Request }) => Promise<Response>;
  GET: (o: { request: Request }) => Promise<Response>;
};
const post = (body: unknown) =>
  handlers.POST({
    request: new Request("https://x/api/rehearsal", {
      method: "POST",
      headers: { Authorization: "Bearer t" },
      body: JSON.stringify(body),
    }),
  });
const get = (qs: string) =>
  handlers.GET({
    request: new Request(`https://x/api/rehearsal${qs}`, {
      headers: { Authorization: "Bearer t" },
    }),
  });
const createQuick = (patch: Record<string, unknown> = {}) =>
  post({ action: "create", course: "fr", preset: PRESET_IDS[0], eventDate: null, ...patch });
const writes = () => h.rpcs.map((r) => r.fn);

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REHEARSALS_ENABLED = "true";
  h.rpcs = [];
  h.actives = [];
  h.byId = null;
  h.journeys = [{ id: J1, template_id: "tpl-fr" }];
  h.journeysError = false;
  h.freeUsed = false;
  h.rpcData = null;
  h.authorize.mockResolvedValue({ ok: true, userId: "u1", supabase: {}, chargeQuota: h.charge });
  h.charge.mockResolvedValue(null);
  h.verify.mockResolvedValue({ ok: true, userId: "u1", supabase: {} });
  h.pro.mockResolvedValue("active");
  h.blocked.mockImplementation((t: string[]) => t.map(() => false));
});

describe("create: the pre-check counts only ordinary rows", () => {
  const ordinary = (n: number) =>
    Array.from({ length: n }, (_, i) => row({ id: `00000000-0000-4000-8000-00000000e00${i}` }));
  const journeys = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      journeyRow({ id: `00000000-0000-4000-8000-00000000f00${i}`, journey_step: `step${i}` }),
    );

  it("Pro with 2 ordinary + 3 journey rows going: the third ordinary one is created (200)", async () => {
    h.actives = [...ordinary(2), ...journeys(3)];
    const res = await createQuick();
    expect(res.status).toBe(200);
    expect(writes()).toContain("create_rehearsal");
    expect(h.rpcs.find((r) => r.fn === "create_rehearsal")?.args._max_active).toBe(3);
  });

  it("a following create with 3 ordinary + 3 journey rows: 409 limit_reached with active 3 (the ordinary count, not 6)", async () => {
    h.actives = [...ordinary(3), ...journeys(3)];
    const res = await createQuick();
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "limit_reached", limit: 3, active: 3 });
    expect(h.rpcs).toEqual([]);
    expect(h.llm).not.toHaveBeenCalled();
  });

  it("a learner who is not Pro, free rehearsal unused, with only a journey row going: the free path (not pro_needed)", async () => {
    h.pro.mockResolvedValue("inactive");
    h.actives = journeys(1);
    const res = await createQuick();
    expect(res.status).toBe(200);
    const sent = h.rpcs.find((r) => r.fn === "create_rehearsal")!.args;
    expect(sent._free).toBe(true);
    expect(sent._max_active).toBe(1);
  });

  it("a learner who is not Pro with one ordinary row AND a journey row: still pro_needed (the ordinary one counts)", async () => {
    h.pro.mockResolvedValue("inactive");
    h.actives = [...ordinary(1), ...journeys(1)];
    const res = await createQuick();
    expect(res.status).toBe(402);
    expect(await res.json()).toEqual({ error: "paywall", reason: "pro_needed" });
  });

  it("Pro unknown (unavailable) is a retry, not 'free' and not 'none going', whatever journey rows exist", async () => {
    h.pro.mockResolvedValue("unavailable");
    h.actives = journeys(2);
    const res = await createQuick();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "retry" });
    expect(h.rpcs).toEqual([]);
  });
});

describe("GET: the journey field and 'first active'", () => {
  it("a journey row carries journey { id, stepKey, position, total, title, defaultVoice }; an ordinary row carries null", async () => {
    h.actives = [row({ id: R_ORD }), journeyRow()];
    const body = await (await get("?course=fr&v=4")).json();
    const byId = Object.fromEntries(
      body.actives.map((a: { rehearsal: { id: string } }) => [a.rehearsal.id, a.rehearsal]),
    );
    expect("journey" in byId[R_ORD]).toBe(false);
    expect(byId[R_JOURNEY].journey).toEqual({
      id: J1,
      stepKey: "bank",
      position: 2,
      total: 6,
      title: "Moving to Québec",
      defaultVoice: null,
    });
  });

  it("a Spain template serves a Spain voice of the catalogue as defaultVoice", async () => {
    h.journeys = [{ id: J1, template_id: "tpl-es" }];
    h.actives = [journeyRow({ course: "es", journey_step: "doctor" })];
    const body = await (await get("?course=es&v=4")).json();
    expect(body.actives[0].rehearsal.journey).toMatchObject({
      position: 3,
      total: 4,
      title: "New job in Spain",
      defaultVoice: "aura-2-alvaro-es",
    });
  });

  it("an unknown template id still answers 200 with an empty title, never an error", async () => {
    h.journeys = [{ id: J1, template_id: "retired-template" }];
    h.actives = [journeyRow()];
    const res = await get("?course=fr&v=4");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.actives[0].rehearsal.journey).toMatchObject({
      id: J1,
      stepKey: "bank",
      title: "",
      defaultVoice: null,
    });
  });

  it("a journey row with an EARLIER date never becomes the first active: ordinary rows come first, and `active` is the ordinary one", async () => {
    h.actives = [
      journeyRow({ event_date: "2026-12-05" }),
      row({ id: R_ORD, event_date: "2026-12-30" }),
      row({ id: R_ORD2, event_date: null }),
    ];
    const body = await (await get("?course=fr&v=4")).json();
    expect(body.actives.map((a: { rehearsal: { id: string } }) => a.rehearsal.id)).toEqual([
      R_ORD,
      R_ORD2,
      R_JOURNEY,
    ]);
    expect(body.active.id).toBe(R_ORD);
  });

  it("a journey row alone is listed (the reminders and the Rehearse list need it)", async () => {
    h.actives = [journeyRow()];
    const body = await (await get("?course=fr&v=4")).json();
    expect(body.actives).toHaveLength(1);
    expect(body.actives[0].rehearsal.journey.stepKey).toBe("bank");
  });

  it("the stored brief of a journey row comes back whole: variety, opener and the meanings survive", async () => {
    const brief = {
      setting: "s",
      persona: { role: "r", tone: "t" },
      // Valid against parseBrief's schema on purpose: a regression that ran it would pass the brief but drop the extras.
      keyPhrases: ["a", "b", "c", "d", "e", "f"],
      coreExchanges: ["1", "2", "3", "4", "5"],
      hardMoments: [
        { id: "h1", label: "l", prompt: "p" },
        { id: "h2", label: "l", prompt: "p" },
        { id: "h3", label: "l", prompt: "p" },
      ],
      opener: "Bonjour, madame.",
      keyPhraseMeanings: ["1", "2", "3", "4", "5", "6"],
      variety: "fr-CA",
    };
    h.actives = [journeyRow({ brief })];
    const body = await (await get("?course=fr&v=4")).json();
    expect(body.actives[0].rehearsal.brief).toEqual(brief);
  });

  it("a failed journeys read is a 500, not 'an ordinary row' (unknown is not none)", async () => {
    h.journeysError = true;
    h.actives = [journeyRow()];
    const res = await get("?course=fr&v=4");
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "failed" });
  });

  it("a build that does not ask for journeys (no ?v=4) never sees a journey step: a journey-only learner has active null and no actives", async () => {
    h.actives = [journeyRow({ event_date: "2026-12-05" })];
    const body = await (await get("?course=fr")).json();
    expect(body.actives).toEqual([]);
    expect(body.active).toBeNull();
    expect(body.progress).toBeNull();
    expect(body.nextStage).toBeNull();
    expect(body.runs).toEqual([]);
    expect(body.hardModeDone).toBe(false);
  });

  it("with ?v=4 a journey-only learner still has active null (the legacy fields are ordinary rows' only), but the step is in actives", async () => {
    h.actives = [journeyRow()];
    const body = await (await get("?course=fr&v=4")).json();
    expect(body.actives).toHaveLength(1);
    expect(body.active).toBeNull();
  });

  it("an older build with ordinary + journey rows sees only the ordinary ones", async () => {
    h.actives = [journeyRow({ event_date: "2026-12-05" }), row({ id: R_ORD })];
    const body = await (await get("?course=fr")).json();
    expect(body.actives.map((a: { rehearsal: { id: string } }) => a.rehearsal.id)).toEqual([R_ORD]);
    expect(body.active.id).toBe(R_ORD);
  });

  it("the web parser takes the new field in its stride (additive: an older reader loses nothing)", async () => {
    h.actives = [row({ id: R_ORD }), journeyRow()];
    const state = parseRehearsalState(await (await get("?course=fr&v=4")).json());
    expect(state).not.toBeNull();
    expect(state!.actives).toHaveLength(2);
    expect(state!.active?.id).toBe(R_ORD);
  });

  it("with no journey row the journeys table is never read", async () => {
    h.journeysError = true;
    h.actives = [row()];
    expect((await get("?course=fr&v=4")).status).toBe(200);
  });
});

describe("adjust on a journey row", () => {
  const refusedUntouched = () => {
    expect(h.llm).not.toHaveBeenCalled();
    expect(h.charge).not.toHaveBeenCalled();
    expect(h.blocked).not.toHaveBeenCalled();
    expect(writes()).toEqual([]);
  };

  it.each([
    ["counterpart", { counterpart: "x" }],
    ["event kind", { eventKind: "interview", counterpart: "a manager" }],
    ["worries", { worries: "the price" }],
    ["everything", { eventKind: "housing", counterpart: "a landlord", worries: "rent" }],
  ])(
    "intake fields (%s) -> 409 journey_owned, no model call, no quota, nothing written",
    async (_n, patch) => {
      h.byId = journeyRow();
      const res = await post({ action: "adjust", id: R_JOURNEY, ...patch });
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "journey_owned" });
      refusedUntouched();
    },
  );

  it("a date-only adjust -> 409 journey_dated and move_rehearsal is not called", async () => {
    h.byId = journeyRow();
    const res = await post({ action: "adjust", id: R_JOURNEY, eventDate: "2099-01-05" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "journey_dated" });
    refusedUntouched();
  });

  it("clearing the date (null) is refused the same way", async () => {
    h.byId = journeyRow();
    const res = await post({ action: "adjust", id: R_JOURNEY, eventDate: null });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "journey_dated" });
    expect(writes()).toEqual([]);
  });

  it("the same bodies on an ORDINARY row still work", async () => {
    h.byId = row();
    h.llm.mockResolvedValue(new Response("{}", { status: 500 }));
    const dateOnly = await post({ action: "adjust", id: R_ORD, eventDate: "2099-01-05" });
    expect(dateOnly.status).toBe(200);
    expect(writes()).toEqual(["move_rehearsal"]);
    const intake = await post({
      action: "adjust",
      id: R_ORD,
      course: "fr",
      eventKind: "housing",
      counterpart: "a landlord",
      eventDate: null,
    });
    expect(intake.status).toBe(200);
    expect(writes()).toEqual(["move_rehearsal", "adjust_rehearsal"]);
  });

  it("a failed read of the row writes nothing (unknown is not 'ordinary')", async () => {
    // The by-id read returns an error through the same path as a down database.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const original = supabaseAdmin.from as unknown as (table: string) => unknown;
    (supabaseAdmin as unknown as { from: unknown }).from = (table: string) => {
      if (table !== "rehearsals") return original(table);
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "neq", "order", "limit", "delete", "in"]) q[m] = () => q;
      q.maybeSingle = async () => ({ data: null, error: { message: "down" } });
      q.then = (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: null, error: { message: "down" } }).then(ok);
      return q;
    };
    try {
      const dateOnly = await post({ action: "adjust", id: R_ORD, eventDate: "2099-01-05" });
      expect(dateOnly.status).toBe(500);
      const intake = await post({
        action: "adjust",
        id: R_ORD,
        course: "fr",
        eventKind: "housing",
        counterpart: "x",
        eventDate: null,
      });
      expect(intake.status).toBe(500);
      expect(writes()).toEqual([]);
    } finally {
      (supabaseAdmin as unknown as { from: unknown }).from = original;
    }
  });
});

describe("outcome on a journey row", () => {
  it("moved -> 409 journey_dated and nothing is written", async () => {
    h.byId = journeyRow();
    const res = await post({
      action: "outcome",
      id: R_JOURNEY,
      choice: "moved",
      newDate: "2099-02-01",
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "journey_dated" });
    expect(writes()).toEqual([]);
  });

  it.each(["well", "ok", "hard"])(
    "%s closes it as for any rehearsal, and the answer still names the step",
    async (choice) => {
      h.byId = journeyRow();
      h.rpcData = journeyRow({ status: "done" });
      const res = await post({ action: "outcome", id: R_JOURNEY, choice });
      expect(res.status).toBe(200);
      expect(writes()).toEqual(["close_rehearsal"]);
      const body = await res.json();
      expect(body.rehearsal.journey).toMatchObject({ id: J1, stepKey: "bank", position: 2 });
    },
  );

  it("moved on an ORDINARY row still moves it", async () => {
    h.byId = row();
    const res = await post({
      action: "outcome",
      id: R_ORD,
      choice: "moved",
      newDate: "2099-02-01",
    });
    expect(res.status).toBe(200);
    expect(writes()).toEqual(["move_rehearsal"]);
  });

  it("a failed journeys read AFTER the close committed is still a 200 (the journey has an empty title), not a 500", async () => {
    h.byId = journeyRow();
    h.rpcData = journeyRow({ status: "done" });
    h.journeysError = true;
    const res = await post({ action: "outcome", id: R_JOURNEY, choice: "well" });
    expect(res.status).toBe(200);
    expect(writes()).toEqual(["close_rehearsal"]);
    expect((await res.json()).rehearsal.journey).toMatchObject({
      id: J1,
      stepKey: "bank",
      title: "",
    });
  });

  it("the same for cancel", async () => {
    h.rpcData = journeyRow({ status: "cancelled" });
    h.journeysError = true;
    const res = await post({ action: "cancel", id: R_JOURNEY });
    expect(res.status).toBe(200);
    expect((await res.json()).rehearsal.journey).toMatchObject({ id: J1, title: "" });
  });

  it("a second 'well' on a closed journey row is 409 closed", async () => {
    h.byId = journeyRow({ status: "done" });
    const res = await post({ action: "outcome", id: R_JOURNEY, choice: "well" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "closed" });
  });

  it("cancel works on a journey row and the answer names the step", async () => {
    h.rpcData = journeyRow({ status: "cancelled" });
    const res = await post({ action: "cancel", id: R_JOURNEY });
    expect(res.status).toBe(200);
    expect(writes()).toEqual(["cancel_rehearsal"]);
    expect((await res.json()).rehearsal.journey.stepKey).toBe("bank");
  });
});
