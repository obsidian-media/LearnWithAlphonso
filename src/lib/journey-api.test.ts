import { afterEach, describe, expect, it, vi } from "vitest";
import fixture from "../../tests/fixtures/journey-api.json";
import {
  fetchJourney,
  fetchRehearsalsWithJourneys,
  findJourneyRehearsal,
  findRehearsalById,
  parseJourneyState,
  startJourneyStep,
  startJourney,
  setJourneyDate,
  skipJourneyStep,
  unskipJourneyStep,
  endJourney,
  deleteJourney,
  type JourneyError,
} from "./journey-api";
import type { RehearsalState } from "./rehearsal-api";

vi.mock("./auth-headers", () => ({ authHeaders: async () => ({}) }));

const STATE_KEYS = [
  "none_available_only",
  "active_dated",
  "not_sure_yet",
  "compressed",
  "free_pro_false",
  "pro_null",
  "lapsed_step3_started",
  "complete",
  "other_course",
  "share_active",
  "journeys_off",
] as const;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

describe("journey api decoding against tests/fixtures/journey-api.json", () => {
  it.each(STATE_KEYS)("decodes %s unchanged", (key) => {
    const body = (fixture as Record<string, unknown>)[key] as { pro: boolean | null };
    const s = parseJourneyState(body);
    expect(s).not.toBeNull();
    expect(s?.pro).toBe(body.pro);
    expect(s).toEqual(body);
  });

  it("covers every state case of the fixture (a new case needs a decoder test)", () => {
    const stateLike = Object.entries(fixture)
      .filter(([, v]) => typeof v === "object" && v !== null && "available" in (v as object))
      .map(([k]) => k);
    expect(stateLike.sort()).toEqual([...STATE_KEYS].sort());
  });

  it("keeps pro null as null, never false", () => {
    expect(parseJourneyState(fixture.pro_null)?.pro).toBeNull();
    expect(parseJourneyState({ ...fixture.pro_null, pro: "yes" })?.pro).toBeNull();
    expect(parseJourneyState(fixture.free_pro_false)?.pro).toBe(false);
  });

  it("a missing journey key is not 'no journey'", () => {
    const { journey: _j, ...rest } = fixture.active_dated;
    expect(parseJourneyState(rest)).toBeNull();
    expect(parseJourneyState({ ...fixture.active_dated, journey: "x" })).toBeNull();
    expect(parseJourneyState(null)).toBeNull();
    expect(parseJourneyState({ enabled: true })).toBeNull();
  });

  it("decodes the start_step body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(200, fixture.startStep)),
    );
    const r = await startJourneyStep("j", "place");
    expect(r.ok && r.value.rehearsal.journey?.stepKey).toBe("place");
  });

  it("maps every error case of the fixture", async () => {
    for (const e of fixture.errors) {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => json(e.status, e.body)),
      );
      const r = await startJourneyStep("j", "place");
      expect(r, e.means).toEqual({ ok: false, error: e.means as JourneyError });
    }
  });

  it("a thrown fetch is failed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new Error("offline"))),
    );
    expect(await fetchJourney("fr")).toEqual({ ok: false, error: "failed" });
  });
});

describe("journey fetches", () => {
  it("a failed read is an error result, never journey: null", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(503, { error: "retry" })),
    );
    expect(await fetchJourney("fr")).toEqual({ ok: false, error: "retry" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(200, { enabled: true })),
    );
    expect(await fetchJourney("fr")).toEqual({ ok: false, error: "failed" });
  });

  it("the rehearsal read that needs journey steps sends v=4", async () => {
    const f = vi.fn(async (_u: string) =>
      json(200, { active: null, history: [], freeAvailable: true }),
    );
    vi.stubGlobal("fetch", f);
    await fetchRehearsalsWithJourneys("fr");
    expect(String(f.mock.calls[0][0])).toBe("/api/rehearsal?course=fr&v=4");
  });

  it("the journey read is GET /api/journey?course=", async () => {
    const f = vi.fn(async (_u: string) => json(200, fixture.active_dated));
    vi.stubGlobal("fetch", f);
    const r = await fetchJourney("fr");
    expect(r.ok).toBe(true);
    expect(String(f.mock.calls[0][0])).toBe("/api/journey?course=fr");
  });

  it("start_step pins the step key in the body", async () => {
    const f = vi.fn(async () => json(200, fixture.startStep));
    vi.stubGlobal("fetch", f);
    await startJourneyStep("jid", "bank");
    const init = (f.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(String(init.body))).toEqual({
      action: "start_step",
      id: "jid",
      stepKey: "bank",
    });
  });
});

describe("finding a journey rehearsal by ids, never the first active", () => {
  const mk = (id: string, journey: { id: string; stepKey: string } | null) => ({
    rehearsal: { id, journey },
  });
  const state = {
    actives: [
      mk("ordinary", null),
      mk("other-step", { id: "J", stepKey: "bank" }),
      mk("mine", { id: "J", stepKey: "place" }),
    ],
  } as unknown as RehearsalState;

  it("picks by journey id and step key even when others sort first", () => {
    expect(findJourneyRehearsal(state, "J", "place")?.rehearsal.id).toBe("mine");
  });
  it("is null when gone, not another row", () => {
    expect(findJourneyRehearsal(state, "J", "clinic")).toBeNull();
    expect(findJourneyRehearsal(state, "OTHER", "place")).toBeNull();
    expect(findRehearsalById(state, "missing")).toBeNull();
    expect(findRehearsalById(state, "mine")?.rehearsal.id).toBe("mine");
  });
});

describe("malformed items read as an error, not a render crash", () => {
  type Loose = {
    available: unknown[];
    journey: { steps: unknown[]; next?: unknown; today?: unknown };
  };
  const clone = () => structuredClone(fixture.active_dated) as unknown as Loose;

  it("a bad available item", () => {
    const b = clone();
    b.available[0] = { id: 7 };
    expect(parseJourneyState(b)).toBeNull();
    b.available[0] = null;
    expect(parseJourneyState(b)).toBeNull();
  });
  it("a bad step item", () => {
    for (const bad of [
      null,
      { key: "x" },
      { ...(clone().journey.steps[0] as object), status: "weird" },
    ]) {
      const b = clone();
      b.journey.steps[1] = bad;
      expect(parseJourneyState(b)).toBeNull();
    }
  });
  it("a journey without next or today", () => {
    const b = clone();
    delete b.journey.next;
    expect(parseJourneyState(b)).toBeNull();
    const c = clone();
    delete c.journey.today;
    expect(parseJourneyState(c)).toBeNull();
  });
  it("a malformed start_step body is failed", async () => {
    for (const body of [{}, { rehearsal: null }, { rehearsal: { id: 3 } }]) {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => json(200, body)),
      );
      expect(await startJourneyStep("j", "place")).toEqual({ ok: false, error: "failed" });
    }
  });
});

describe("action posts return a parsed state", () => {
  it("every state-returning action decodes the new state", async () => {
    const calls = [
      () => startJourney("quebec-move", null),
      () => setJourneyDate("j", "2026-12-20"),
      () => skipJourneyStep("j", "bank"),
      () => unskipJourneyStep("j", "bank"),
      () => endJourney("j"),
      () => deleteJourney("j"),
    ];
    for (const c of calls) {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => json(200, fixture.active_dated)),
      );
      const r = await c();
      expect(r.ok && r.value.journey?.id).toBe(fixture.active_dated.journey.id);
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => json(200, { ok: true })),
      );
      expect(await c()).toEqual({ ok: false, error: "failed" });
    }
  });
});

describe("401", () => {
  it("is auth, distinct from failed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(401, { error: "unauthorized" })),
    );
    expect(await fetchJourney("fr")).toEqual({ ok: false, error: "auth" });
    expect(await endJourney("j")).toEqual({ ok: false, error: "auth" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json(500, {})),
    );
    expect(await fetchJourney("fr")).toEqual({ ok: false, error: "failed" });
  });
});
