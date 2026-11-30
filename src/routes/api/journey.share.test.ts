import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { FakeDb } from "@/lib/journeys-test-db";

/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are read loosely, as the clients do */
type Json = any;

/**
 * The share actions of POST /api/journey and the public read, through the real route handlers over the in-memory
 * stand-in (its share functions are held to the real SQL by journeys-route-contract.test.ts). The blocked-term check is
 * NOT faked: `ai_output_blocked` runs the real moderation SQL in PGlite.
 */
const U = "u1";
const J = "00000000-0000-4000-8000-0000000000a1";
const TODAY = "2026-12-01";
const TOKEN_URL = /^https:\/\/learnwithalphonso\.com\/j\/([A-Za-z0-9_-]{43})$/;

const h = vi.hoisted(() => ({
  fake: null as unknown as FakeDb,
  moderation: null as unknown as { query: (sql: string, p: unknown[]) => Promise<any> },
  moderationDown: false,
  verify: vi.fn(),
  pro: vi.fn(),
  usage: [] as { event: string; detail: unknown; userId: unknown }[],
  registry: [] as unknown[],
}));

vi.mock("@/lib/ai-quota.server", () => ({ verifyAuth: h.verify }));
vi.mock("@/lib/call-recap.server", () => ({ proStateFor: h.pro }));
vi.mock("@/lib/llm-chat.server", () => ({ llmChatCompletion: vi.fn() }));
vi.mock("@/lib/ops-events.server", () => ({
  OPS_EVENT_SUCCESS_PATH_TIMEOUT_MS: 500,
  recordOpsEvent: async (event: string, detail: unknown, userId: unknown) => {
    h.usage.push({ event, detail, userId });
  },
}));
vi.mock("@/data/journeys/journeys", () => ({ JOURNEYS: h.registry }));
const rpc = async (fn: string, args: Record<string, unknown>) => {
  if (fn === "ai_output_blocked") {
    if (h.moderationDown) return { data: null, error: { message: "down" } };
    const r = await h.moderation.query("SELECT public.ai_output_blocked($1::text[]) AS b", [
      args._texts,
    ]);
    return { data: r.rows[0].b, error: null };
  }
  return (h.fake.db as any).rpc(fn, args);
};
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: (t: string) => (h.fake.db as any).from(t), rpc },
}));

const { makeFakeDb } = await import("@/lib/journeys-test-db");
const { quebecMove } = await import("@/data/journeys/quebec-move");
const { spainJob } = await import("@/data/journeys/spain-job");
const { hashShareToken, readSharedJourney } = await import("@/lib/journey-share.server");
const { Route } = await import("./journey");
const handlers = Route.options.server!.handlers as unknown as {
  POST: (o: { request: Request }) => Promise<Response>;
  GET: (o: { request: Request }) => Promise<Response>;
};

let moderation: PGlite;
beforeAll(async () => {
  moderation = new PGlite();
  await moderation.exec("CREATE ROLE service_role; CREATE ROLE authenticated; CREATE ROLE anon;");
  for (const f of [
    "20261008130000_moderation_filter_v2.sql",
    "20261011100100_ai_output_check.sql",
  ]) {
    await moderation.exec(readFileSync(path.join(process.cwd(), "supabase/migrations", f), "utf8"));
  }
  h.moderation = moderation;
}, 120_000);
afterAll(async () => {
  await moderation.close();
});

/** Everything the route answered (to prove no token or hash rides along), apart from the one create response. */
const bodies: string[] = [];
async function read(res: Response): Promise<{ status: number; body: Json }> {
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!body?.url) bodies.push(text);
  return { status: res.status, body };
}
const post = async (body: unknown) =>
  read(
    await handlers.POST({
      request: new Request("https://learn.test/api/journey", {
        method: "POST",
        headers: { Authorization: "Bearer t" },
        body: JSON.stringify(body),
      }),
    }),
  );
const get = async () =>
  read(
    await handlers.GET({
      request: new Request("https://learn.test/api/journey?course=fr", {
        headers: { Authorization: "Bearer t" },
      }),
    }),
  );
const create = (extra: Record<string, unknown> = {}) =>
  post({
    action: "share_create",
    id: J,
    label: "Sam",
    include: { stages: true, phrases: true, dates: false },
    ...extra,
  });
const tokenOf = (body: Json): string => (body.url as string).match(TOKEN_URL)![1]!;

const logs = {
  log: vi.spyOn(console, "log"),
  error: vi.spyOn(console, "error"),
  warn: vi.spyOn(console, "warn"),
  info: vi.spyOn(console, "info"),
};
const everythingLogged = () => JSON.stringify(Object.values(logs).map((s) => s.mock.calls));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
  h.fake = makeFakeDb();
  h.usage = [];
  h.moderationDown = false;
  bodies.length = 0;
  h.registry.splice(0, h.registry.length, quebecMove, spainJob);
  h.verify.mockResolvedValue({ ok: true, userId: U });
  h.pro.mockResolvedValue("inactive");
  vi.stubEnv("REHEARSALS_ENABLED", "true");
  vi.stubEnv("JOURNEYS_ENABLED", "true");
  vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", U);
  h.fake.addJourney({ id: J, user_id: U, template_id: "quebec-move", anchor_date: "2027-03-01" });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("share_create", () => {
  it("answers { url, expiresAt }: the path is /j/<43 base64url characters> and it lapses 30 days after creation", async () => {
    const r = await create();
    expect(r.status).toBe(200);
    expect(Object.keys(r.body).sort()).toEqual(["expiresAt", "url"]);
    expect(r.body.url).toMatch(TOKEN_URL);
    expect(new Date(r.body.expiresAt).toISOString()).toBe("2026-12-31T12:00:00.000Z");
  });

  it("the link is on the fixed canonical origin whatever host or forwarded host the request came to", async () => {
    const res = await handlers.POST({
      request: new Request("https://evil.test/api/journey", {
        method: "POST",
        headers: {
          Authorization: "Bearer t",
          Host: "evil.test",
          "X-Forwarded-Host": "evil.test",
          Origin: "https://evil.test",
        },
        body: JSON.stringify({
          action: "share_create",
          id: J,
          label: "Sam",
          include: { stages: true, phrases: true, dates: false },
        }),
      }),
    });
    const body = (await res.json()) as { url: string };
    expect(body.url).toMatch(TOKEN_URL);
    expect(body.url).not.toContain("evil");
  });

  it("a second create gives a different url and the first link no longer reads", async () => {
    const first = (await create()).body;
    const second = (await create({ label: "Lee" })).body;
    expect(second.url).not.toBe(first.url);
    const db = h.fake.db as any;
    expect(await readSharedJourney(db, tokenOf(first))).toBeNull();
    expect(await readSharedJourney(db, tokenOf(second))).toMatchObject({ label: "Lee" });
  });

  it("GET afterwards has share { label, include, expiresAt } and no token, no url, no hash", async () => {
    const made = (await create({ include: { stages: false, phrases: true, dates: true } })).body;
    const state = await get();
    expect(state.status).toBe(200);
    expect(state.body.journey.share).toEqual({
      label: "Sam",
      include: { stages: false, phrases: true, dates: true },
      expiresAt: "2026-12-31T12:00:00.000Z",
    });
    const text = JSON.stringify(state.body);
    expect(text).not.toContain(tokenOf(made));
    expect(text).not.toContain(hashShareToken(tokenOf(made)));
    expect(text).not.toMatch(/token|"url"|hash/i);
  });

  it("GET copies the share field by field: a database answer that carries a hash or token still never reaches the body", async () => {
    const made = (await create()).body;
    const db = h.fake.db as any;
    const real = db.rpc;
    const hash = hashShareToken(tokenOf(made));
    db.rpc = async (fn: string, args: unknown) => {
      const r = await real(fn, args);
      return fn === "live_journey_share" && r.data
        ? { ...r, data: { ...r.data, token_hash: hash, token: tokenOf(made), id: "x" } }
        : r;
    };
    const state = await get();
    expect(state.body.journey.share).toEqual({
      label: "Sam",
      include: { stages: true, phrases: true, dates: false },
      expiresAt: "2026-12-31T12:00:00.000Z",
    });
    expect(JSON.stringify(state.body)).not.toContain(hash);
    expect(JSON.stringify(state.body)).not.toContain(tokenOf(made));
  });

  it("GET shows no share before one is made, after it is stopped, and once it lapsed", async () => {
    expect((await get()).body.journey.share).toBeNull();
    await create();
    expect((await get()).body.journey.share).not.toBeNull();
    await post({ action: "share_revoke", id: J });
    expect((await get()).body.journey.share).toBeNull();
    await create();
    vi.setSystemTime(new Date("2027-01-05T12:00:00Z"));
    expect((await get()).body.journey.share).toBeNull();
  });

  it("defaults: stages and phrases on, dates OFF", async () => {
    await post({ action: "share_create", id: J, label: "" });
    expect((await get()).body.journey.share.include).toEqual({
      stages: true,
      phrases: true,
      dates: false,
    });
  });

  it("an unreadable share (the database cannot answer) is a 503 retry with no journey key, never 'no link'", async () => {
    await create();
    const db = h.fake.db as any;
    const real = db.rpc;
    db.rpc = async (fn: string, args: unknown) =>
      fn === "live_journey_share" ? { data: null, error: { message: "down" } } : real(fn, args);
    const state = await get();
    expect(state.status).toBe(503);
    expect(state.body).toEqual({ error: "retry" });
  });

  it("is refused with journeys off (404 not_enabled) but share_revoke still works", async () => {
    await create();
    vi.stubEnv("JOURNEYS_ENABLED", "false");
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "");
    expect(await create()).toMatchObject({ status: 404, body: { error: "not_enabled" } });
    const r = await post({ action: "share_revoke", id: J });
    expect(r.status).toBe(200);
    expect(h.fake.tables.journey_shares.every((s) => s.revoked_at != null)).toBe(true);
  });

  it("share_revoke is repeatable, works on an ended journey, and never touches another learner's journey", async () => {
    await create();
    expect((await post({ action: "share_revoke", id: J })).status).toBe(200);
    expect((await post({ action: "share_revoke", id: J })).status).toBe(200);
    await post({ action: "end", id: J });
    expect((await post({ action: "share_revoke", id: J })).status).toBe(200);
    const other = "00000000-0000-4000-8000-0000000000c8";
    expect(await post({ action: "share_revoke", id: other })).toMatchObject({
      status: 404,
      body: { error: "not_found" },
    });
    expect(await post({ action: "share_revoke", id: "nope" })).toMatchObject({
      status: 400,
      body: { error: "invalid_id" },
    });
  });

  it("an ended journey cannot get a link (404 not_found)", async () => {
    await post({ action: "end", id: J });
    expect(await create()).toMatchObject({ status: 404, body: { error: "not_found" } });
  });
});

describe("the label", () => {
  it.each(["<b>x</b>", "a&lt;b", "Sam!", "x".repeat(25), "-Sam"])(
    "%j is 400 invalid_label and makes no link",
    async (label) => {
      expect(await create({ label })).toMatchObject({
        status: 400,
        body: { error: "invalid_label" },
      });
      expect(h.fake.tables.journey_shares).toHaveLength(0);
    },
  );

  it("a non-string label is 400 invalid_label", async () => {
    expect(await create({ label: 7 })).toMatchObject({
      status: 400,
      body: { error: "invalid_label" },
    });
    expect(await create({ label: null })).toMatchObject({
      status: 400,
      body: { error: "invalid_label" },
    });
  });

  it.each(["fuck", "Hitler", "porn"])(
    "the blocked-term check refuses %j: 400 blocked_text",
    async (label) => {
      expect(await create({ label })).toMatchObject({
        status: 400,
        body: { error: "blocked_text" },
      });
      expect(h.fake.tables.journey_shares).toHaveLength(0);
    },
  );

  // The standing false-positive pins: real names that contain blocked substrings, and the product's own names.
  it.each([
    "Hector",
    "Héctor",
    "Alphonso",
    "Siriporn",
    "Pornthip",
    "Pornchai",
    "Kanokporn",
    "Scunthorpe",
    "Cockburn",
    "Anne-Marie",
  ])("the blocked-term check lets the real name %j through", async (label) => {
    expect((await create({ label })).status).toBe(200);
  });

  it("when the check itself fails the answer is 503 retry (fail closed), and no link is made", async () => {
    h.moderationDown = true;
    expect(await create()).toMatchObject({ status: 503, body: { error: "retry" } });
    expect(h.fake.tables.journey_shares).toHaveLength(0);
  });

  it("an empty label skips the check and shows as 'A learner' on the page", async () => {
    h.moderationDown = true;
    const r = await create({ label: "" });
    expect(r.status).toBe(200);
    h.moderationDown = false;
    const view = await readSharedJourney(h.fake.db as any, tokenOf(r.body));
    expect(view?.label).toBe("A learner");
  });

  it.each([{ stages: "yes" }, { phrases: 1 }, { dates: null }, "all", ["stages"]])(
    "include %j is 400 invalid_include",
    async (include) => {
      expect(await create({ include })).toMatchObject({
        status: 400,
        body: { error: "invalid_include" },
      });
    },
  );
});

describe("the token is shown once and goes nowhere else", () => {
  it("never reaches console, the usage events, an error body, the stored rows or a later answer", async () => {
    const made = (await create({ label: "Zoe" })).body;
    const token = tokenOf(made);
    const hash = hashShareToken(token);
    await get();
    await post({ action: "share_create", id: J, label: "<bad>" });
    await post({ action: "share_revoke", id: J });
    await create();
    await post({ action: "end", id: J });
    await get();
    await readSharedJourney(h.fake.db as any, token);

    expect(everythingLogged()).not.toContain(token);
    expect(everythingLogged()).not.toContain(hash);
    expect(JSON.stringify(h.usage)).not.toContain(token);
    expect(JSON.stringify(h.usage)).not.toContain(hash);
    expect(JSON.stringify(h.usage)).not.toContain("Zoe");
    expect(bodies.join("\n")).not.toContain(token);
    expect(bodies.join("\n")).not.toContain(hash);
    // Stored: the hash, never the token.
    const stored = JSON.stringify(h.fake.tables);
    expect(stored).toContain(hash);
    expect(stored).not.toContain(token);
  });

  it("the database is only ever sent the hash, as a 64-character hex string", async () => {
    const made = (await create()).body;
    const call = h.fake.calls.find((c) => c.fn === "create_journey_share")!;
    expect(call.args._token_hash).toBe(hashShareToken(tokenOf(made)));
    expect(call.args._token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(h.fake.calls)).not.toContain(tokenOf(made));
  });

  it("two links never share a token", async () => {
    const tokens = new Set<string>();
    for (let i = 0; i < 20; i++) tokens.add(tokenOf((await create()).body));
    expect(tokens.size).toBe(20);
  });
});

describe("usage events", () => {
  it("records journey_share created and revoked with one closed label and nothing else", async () => {
    await create({ label: "Zoe" });
    await post({ action: "share_revoke", id: J });
    const shares = h.usage.filter((u) => u.event === "journey_share");
    expect(shares.map((s) => s.detail)).toEqual([{ action: "created" }, { action: "revoked" }]);
    expect(shares.every((s) => s.userId === null)).toBe(true);
    expect(JSON.stringify(h.usage)).not.toContain("Zoe");
  });

  it("a refused create records nothing", async () => {
    await create({ label: "<bad>" });
    await create({ label: "fuck" });
    expect(h.usage.filter((u) => u.event === "journey_share")).toEqual([]);
  });
});

describe("readSharedJourney (the public read)", () => {
  it("returns the counts-only view for a live link, and counts a view with no identity", async () => {
    const made = (await create({ include: { stages: true, phrases: true, dates: true } })).body;
    const rehearsal = h.fake.addRehearsal({ user_id: U, journey_id: J, journey_step: "place" });
    h.fake.addRuns({ user_id: U, rehearsal_id: rehearsal.id, stages: ["warmup", "conversation"] });
    const view = await readSharedJourney(h.fake.db as any, tokenOf(made));
    expect(view).toMatchObject({ title: quebecMove.title, label: "Sam", date: "2027-03-01" });
    expect(view!.steps![0]).toEqual({
      title: quebecMove.steps[0]!.title,
      stagesDone: 2,
      stagesTotal: 3,
    });
    expect(view!.phrases.length).toBeGreaterThan(0);
    expect(view!.phrases.length).toBeLessThanOrEqual(5);
    expect(h.usage.filter((u) => u.event === "journey_share")).toContainEqual({
      event: "journey_share",
      detail: { action: "viewed" },
      userId: null,
    });
    expect(Object.keys(view!).sort()).toEqual([
      "date",
      "label",
      "phrases",
      "steps",
      "title",
      "total",
    ]);
  });

  it("dates off: the view has no date even though the journey has one", async () => {
    const made = (await create()).body;
    expect((await readSharedJourney(h.fake.db as any, tokenOf(made)))!.date).toBeNull();
  });

  it("answers null, identically, for a malformed token, an unknown one, a revoked one and an ended journey, and counts no view", async () => {
    const live = (await create()).body;
    const revoked = tokenOf(live);
    await post({ action: "share_revoke", id: J });
    const second = (await create()).body;
    await post({ action: "end", id: J });
    const db = h.fake.db as any;
    h.usage = [];
    const callsBefore = h.fake.calls.length;
    const answers = await Promise.all([
      readSharedJourney(db, ""),
      readSharedJourney(db, "short"),
      readSharedJourney(db, "x".repeat(44)),
      readSharedJourney(db, "x".repeat(43)),
      readSharedJourney(db, revoked),
      readSharedJourney(db, tokenOf(second)),
    ]);
    expect(answers).toEqual([null, null, null, null, null, null]);
    expect(h.usage).toEqual([]);
    // The malformed ones never reach the database at all.
    expect(h.fake.calls.length - callsBefore).toBe(3);
  });

  it("an expired link reads as nothing", async () => {
    const made = (await create()).body;
    vi.setSystemTime(new Date("2027-01-05T12:00:00Z"));
    expect(await readSharedJourney(h.fake.db as any, tokenOf(made))).toBeNull();
  });

  it("a database that cannot answer throws (the page says try again, not 'not available')", async () => {
    const made = (await create()).body;
    const db = { rpc: async () => ({ data: null, error: { message: "down" } }) } as any;
    await expect(readSharedJourney(db, tokenOf(made))).rejects.toThrow();
  });

  it("a journey whose template is gone reads as nothing", async () => {
    const made = (await create()).body;
    h.registry.splice(0, h.registry.length);
    expect(await readSharedJourney(h.fake.db as any, tokenOf(made))).toBeNull();
  });
});
