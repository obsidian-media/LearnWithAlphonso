import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeFakeDb, type FakeDb } from "./journeys-test-db";

/* eslint-disable @typescript-eslint/no-explicit-any -- the fixture is read loosely, as the native decoders' tests do */
type Json = any;

const h = vi.hoisted(() => ({ pro: vi.fn() }));
vi.mock("./call-recap.server", () => ({ proStateFor: h.pro }));
vi.mock("./llm-chat.server", () => ({ llmChatCompletion: vi.fn() }));
vi.mock("./ai-safety", () => ({
  makeBlockedTermCheck: () => async () => [],
  filterModelOutputs: async () => [],
}));
vi.mock("./ops-events.server", () => ({
  OPS_EVENT_SUCCESS_PATH_TIMEOUT_MS: 500,
  recordOpsEvent: async () => {},
}));

const { handleJourneyAction, loadJourneyState, shareOut, sharePhrasesOf } =
  await import("./journeys.server");
const { buildShareView } = await import("./journey-share");
const { testJourney } = await import("@/data/journeys/test-journey");

/**
 * The shared contract of /api/journey: tests/fixtures/journey-api.json is what GET and POST answer. The Swift Kit and the
 * Android core decode this same file in their own tests (byte copies), so a field that changes here turns a decoder red
 * there. The logic values in it (status, dates, due, access, counts) were written by hand; the wording is the template's.
 * This file holds them honest two ways: a hand-written type guard (shape), and the real server code run on a seeded database
 * (values) for every situation it can produce.
 */
const fixture = JSON.parse(
  readFileSync(new URL("../../tests/fixtures/journey-api.json", import.meta.url), "utf8"),
) as Json;

const U = "u1";
const J = "00000000-0000-4000-8000-0000000000a1";
const R = (n: number) => `00000000-0000-4000-8000-0000000000b${n}`;
const ALL = ["warmup", "conversation", "hard_moments"];
const CASES = [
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

// ------------------------------------------------------------------------------------------------ the hand-written guard
const isStr = (v: unknown): v is string => typeof v === "string";
const isStrOrNull = (v: unknown) => v === null || isStr(v);
const isDay = (v: unknown) => v === null || (isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v));
const only = (o: Json, keys: string[]) => Object.keys(o).sort().join() === [...keys].sort().join();

function isStep(s: Json): boolean {
  return (
    only(s, [
      "key",
      "position",
      "title",
      "kind",
      "status",
      "stagesDone",
      "stagesTotal",
      "around",
      "from",
      "due",
      "access",
      "rehearsalId",
      "eventKind",
      "preview",
      "lessons",
    ]) &&
    isStr(s.key) &&
    Number.isInteger(s.position) &&
    s.position >= 1 &&
    s.position <= 8 &&
    isStr(s.title) &&
    ["rehearsal", "lesson"].includes(s.kind) &&
    ["done", "current", "later", "skipped"].includes(s.status) &&
    [0, 1, 2, 3].includes(s.stagesDone) &&
    s.stagesTotal === 3 &&
    isDay(s.around) &&
    isDay(s.from) &&
    typeof s.due === "boolean" &&
    ["free", "pro", "open"].includes(s.access) &&
    isStrOrNull(s.rehearsalId) &&
    (s.kind === "lesson"
      ? s.eventKind === null && s.preview === null && isLesson(s.lessons)
      : isStr(s.eventKind) && s.lessons === null && (s.preview === null || isPreview(s.preview)))
  );
}
const isLesson = (l: Json) =>
  l !== null &&
  only(l, ["done", "total", "nextLessonId"]) &&
  Number.isInteger(l.done) &&
  l.total === 3 &&
  isStrOrNull(l.nextLessonId);
const isPreview = (p: Json) =>
  only(p, ["note", "counterpart", "phrases", "stageGoals"]) &&
  isStr(p.note) &&
  isStr(p.counterpart) &&
  Array.isArray(p.phrases) &&
  p.phrases.every((x: Json) => only(x, ["text", "meaning"]) && isStr(x.text) && isStr(x.meaning)) &&
  Array.isArray(p.stageGoals) &&
  p.stageGoals.every(isStr);

function isJourney(j: Json): boolean {
  return (
    only(j, [
      "id",
      "templateId",
      "course",
      "title",
      "variety",
      "dateLabel",
      "anchorDate",
      "today",
      "compressed",
      "progress",
      "steps",
      "next",
      "situations",
      "helpsWith",
      "share",
      "sharePhrases",
      "draft",
    ]) &&
    isStr(j.id) &&
    isStr(j.templateId) &&
    ["en", "fr", "es"].includes(j.course) &&
    isStr(j.title) &&
    isStr(j.variety) &&
    isStr(j.dateLabel) &&
    isDay(j.anchorDate) &&
    isDay(j.today) &&
    j.today !== null &&
    typeof j.compressed === "boolean" &&
    only(j.progress, ["done", "total"]) &&
    Array.isArray(j.steps) &&
    j.steps.every(isStep) &&
    only(j.next, ["stepKey", "state"]) &&
    ["due", "not_due", "complete"].includes(j.next.state) &&
    isStrOrNull(j.next.stepKey) &&
    Array.isArray(j.situations) &&
    j.situations.length <= 3 &&
    j.situations.every(
      (s: Json) =>
        only(s, ["stepKey", "title", "from", "helpsUnits"]) &&
        isStr(s.stepKey) &&
        isStr(s.title) &&
        isDay(s.from) &&
        s.helpsUnits.every(isStr),
    ) &&
    Object.values(j.helpsWith).every((v: any) => Array.isArray(v) && v.every(isStr)) &&
    (j.share === null ||
      (only(j.share, ["label", "include", "expiresAt"]) &&
        isStr(j.share.label) &&
        only(j.share.include, ["stages", "phrases", "dates"]) &&
        isStr(j.share.expiresAt))) &&
    Array.isArray(j.sharePhrases) &&
    j.sharePhrases.length <= 5 &&
    j.sharePhrases.every(isStr) &&
    typeof j.draft === "boolean"
  );
}

function isState(s: Json): boolean {
  return (
    only(s, ["enabled", "pro", "otherCourseJourney", "available", "journey"]) &&
    typeof s.enabled === "boolean" &&
    (s.pro === null || typeof s.pro === "boolean") &&
    (s.otherCourseJourney === null ||
      (only(s.otherCourseJourney, ["course", "title"]) && isStr(s.otherCourseJourney.title))) &&
    Array.isArray(s.available) &&
    s.available.every(
      (a: Json) =>
        only(a, [
          "id",
          "title",
          "blurb",
          "steps",
          "variety",
          "dateLabel",
          "firstStepFree",
          "draft",
        ]) &&
        isStr(a.id) &&
        isStr(a.blurb) &&
        Number.isInteger(a.steps) &&
        (a.firstStepFree === null || typeof a.firstStepFree === "boolean") &&
        typeof a.draft === "boolean",
    ) &&
    (s.journey === null || isJourney(s.journey))
  );
}

describe("the shared journey API fixture: shape", () => {
  it("has every situation of the spec, each a full response body the hand-written guard accepts", () => {
    for (const name of CASES) {
      expect(fixture[name], name).toBeDefined();
      expect(isState(fixture[name]), name).toBe(true);
    }
    expect(fixture.appConfig).toEqual({ features: { rehearsals: true, journeys: true } });
  });

  it("the guard can fail: a missing key, an extra key and a wrong value are all refused", () => {
    const bad = structuredClone(fixture.active_dated);
    expect(isState(bad)).toBe(true);
    delete bad.pro;
    expect(isState(bad)).toBe(false);
    const extra = structuredClone(fixture.active_dated);
    extra.journey.steps[0].token = "x";
    expect(isState(extra)).toBe(false);
    const wrong = structuredClone(fixture.active_dated);
    wrong.journey.steps[0].access = "locked";
    expect(isState(wrong)).toBe(false);
  });

  it("pro_null: pro is null and NO step is ever marked pro (unknown is not free)", () => {
    const s = fixture.pro_null;
    expect(s.pro).toBeNull();
    expect(s.journey.steps.every((x: Json) => x.access === "open" || x.access === "free")).toBe(
      true,
    );
  });

  it("free_pro_false: step 1 is the free one and every later step is pro", () => {
    const s = fixture.free_pro_false;
    expect(s.pro).toBe(false);
    expect(s.journey.steps.map((x: Json) => x.access)).toEqual([
      "free",
      "pro",
      "pro",
      "pro",
      "pro",
      "pro",
    ]);
  });

  it("lapsed_step3_started: what the learner already has stays open, the rest is pro, and step 1 is not free again", () => {
    const s = fixture.lapsed_step3_started;
    expect(s.pro).toBe(false);
    expect(s.available[0].firstStepFree).toBe(false);
    expect(s.journey.steps.map((x: Json) => x.access)).toEqual([
      "open",
      "open",
      "open",
      "pro",
      "pro",
      "pro",
    ]);
    expect(s.journey.steps[2]).toMatchObject({ status: "current", rehearsalId: R(3) });
  });

  it("covers a compressed plan, a complete journey, another course, a share and journeys off", () => {
    expect(fixture.compressed.journey.compressed).toBe(true);
    expect(fixture.complete.journey.next).toEqual({ stepKey: null, state: "complete" });
    expect(fixture.other_course.otherCourseJourney).toEqual({
      course: "fr",
      title: "Moving to Québec",
    });
    expect(fixture.share_active.journey.share).toEqual({
      label: "Mum",
      include: { stages: true, phrases: true, dates: false },
      expiresAt: "2026-12-30T10:00:00Z",
    });
    expect(fixture.journeys_off).toEqual({
      enabled: false,
      pro: null,
      otherCourseJourney: null,
      available: [],
      journey: null,
    });
  });

  it("carries the error bodies of the POST, each with a status and a meaning", () => {
    expect(fixture.errors.length).toBeGreaterThanOrEqual(14);
    for (const e of fixture.errors) {
      expect(Number.isInteger(e.status)).toBe(true);
      expect(isStr(e.means)).toBe(true);
      expect(isStr(e.body.error)).toBe(true);
    }
    expect(
      fixture.errors
        .filter((e: Json) => e.status === 402)
        .map((e: Json) => e.body.reason)
        .sort(),
    ).toEqual(["journey_free_used", "journey_pro"]);
  });

  it("never holds a token or a hash", () => {
    expect(JSON.stringify(fixture)).not.toMatch(/token/i);
  });
});

describe("the share block carries only a label, what it includes and when it lapses", () => {
  it("copies those three fields and nothing else from a raw row, so a token or hash cannot ride along", () => {
    const raw = {
      label: "Mum",
      include: { stages: true, phrases: true, dates: false, token: "t" },
      expiresAt: "2026-12-30T10:00:00Z",
      token: "secret-token",
      token_hash: "abcdef",
      journey_id: J,
    };
    const out = shareOut(raw);
    expect(out).toEqual(fixture.share_active.journey.share);
    expect(JSON.stringify(out)).not.toMatch(/token|secret|abcdef|journey_id/);
    expect(shareOut(null)).toBeNull();
    expect(shareOut({ label: 5 })).toBeNull();
  });
});

describe("sharePhrases is what the public page would list (the apps preview it from here)", () => {
  const shareCases = JSON.parse(
    readFileSync(new URL("../../tests/fixtures/journey-share-cases.json", import.meta.url), "utf8"),
  ) as Json;

  it.each(shareCases.cases.map((c: Json) => [c.name, c]) as [string, Json][])(
    "equals buildShareView's phrases (phrases on): %s",
    (_name, c: Json) => {
      const rows = (c.row.steps as Json[]).map((s) => ({
        key: s.key,
        stagesDone: s.stages_done,
        started: s.started === true,
      }));
      expect(sharePhrasesOf(testJourney, rows)).toEqual(
        buildShareView({ ...c.row, include_phrases: true }, testJourney).phrases,
      );
    },
  );

  it("is at most five texts, never a meaning", () => {
    const rows = ["testa", "testb", "testd"].map((key) => ({ key, stagesDone: 1, started: true }));
    const phrases = sharePhrasesOf(testJourney, rows);
    expect(phrases).toHaveLength(5);
    expect(JSON.stringify(phrases)).not.toContain("Meaning");
  });
});

// ------------------------------------------------------------------------------------- the real server on seeded databases
let fake: FakeDb;
const seedJourney = (over: Record<string, unknown> = {}) =>
  fake.addJourney({
    id: J,
    user_id: U,
    template_id: "quebec-move",
    course: "fr",
    anchor_date: null,
    ...over,
  });
function seedStep(key: string, id: string, o: { stages?: string[]; closed?: boolean } = {}) {
  fake.addRehearsal({
    id,
    user_id: U,
    journey_id: J,
    journey_step: key,
    status: o.closed ? "done" : "active",
    outcome: o.closed ? { choice: "well" } : null,
  });
  if (o.stages) fake.addRuns({ user_id: U, rehearsal_id: id, stages: o.stages });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
  fake = makeFakeDb();
  h.pro.mockResolvedValue("active");
  vi.stubEnv("REHEARSALS_ENABLED", "true");
  vi.stubEnv("JOURNEYS_ENABLED", "true");
  vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", U);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const state = (course = "fr") => loadJourneyState(fake.db as never, U, course as never);

describe("the fixture is what the server answers (the values, not just the shape)", () => {
  it("none_available_only", async () => {
    h.pro.mockResolvedValue("inactive");
    expect(await state()).toEqual(fixture.none_available_only);
  });

  it("journeys_off", async () => {
    vi.stubEnv("JOURNEYS_ENABLED", "");
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "");
    expect(await state()).toEqual(fixture.journeys_off);
  });

  it("active_dated: two steps done, step 3 started, the date 19 days out", async () => {
    seedJourney({ anchor_date: "2026-12-20" });
    seedStep("place", R(1), { stages: ALL, closed: true });
    seedStep("bank", R(2), { stages: ALL });
    seedStep("counter", R(3), { stages: ["warmup"] });
    fake.addLessons(U, "fr", ["fra1p1l2"]);
    expect(await state()).toEqual(fixture.active_dated);
  });

  it("not_sure_yet", async () => {
    seedJourney();
    expect(await state()).toEqual(fixture.not_sure_yet);
  });

  it("compressed: a date four days away spreads the first steps over a few days", async () => {
    seedJourney({ anchor_date: "2026-12-05" });
    expect(await state()).toEqual(fixture.compressed);
  });

  it("free_pro_false", async () => {
    seedJourney({ anchor_date: "2027-03-01" });
    h.pro.mockResolvedValue("inactive");
    expect(await state()).toEqual(fixture.free_pro_false);
  });

  it("pro_null: a Pro read that fails is unknown, and no step is marked pro", async () => {
    seedJourney({ anchor_date: "2027-03-01" });
    h.pro.mockRejectedValue(new Error("down"));
    expect(await state()).toEqual(fixture.pro_null);
  });

  it("lapsed_step3_started", async () => {
    seedJourney({ anchor_date: "2027-03-01" });
    h.pro.mockResolvedValue("inactive");
    fake.tables.journey_free_used.push({ user_id: U });
    seedStep("place", R(1), { stages: ALL, closed: true });
    seedStep("bank", R(2), { stages: ALL, closed: true });
    seedStep("counter", R(3), { stages: ["warmup"] });
    expect(await state()).toEqual(fixture.lapsed_step3_started);
  });

  it("complete: every step done or skipped", async () => {
    seedJourney({ anchor_date: "2026-12-20", skipped_steps: ["clinic"] });
    seedStep("place", R(1), { stages: ALL, closed: true });
    seedStep("bank", R(2), { stages: ALL, closed: true });
    seedStep("counter", R(3), { stages: ALL, closed: true });
    seedStep("firstday", R(5), { stages: ALL });
    fake.addLessons(U, "fr", ["fra1p1l2", "fra1p1l3", "fra2p10l1"]);
    expect(await state()).toEqual(fixture.complete);
  });

  it("other_course: asked for Spanish while the journey is French (a learner who is not on the preview list)", async () => {
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "somebody-else");
    seedJourney();
    expect(await state("es")).toEqual(fixture.other_course);
  });

  it("start_step answers the fixture's rehearsal (the id and the clock aside)", async () => {
    seedJourney({ anchor_date: "2027-03-01" });
    h.pro.mockResolvedValue("inactive");
    const r = await handleJourneyAction(fake.db as never, U, {
      action: "start_step",
      id: J,
      stepKey: "place",
    });
    expect(r.status).toBe(200);
    const got = (r.body as Json).rehearsal;
    expect({ ...got, id: R(1) }).toEqual(fixture.startStep.rehearsal);
  });
});
