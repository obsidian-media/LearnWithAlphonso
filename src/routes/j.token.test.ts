import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FakeDb } from "@/lib/journeys-test-db";

/* eslint-disable @typescript-eslint/no-explicit-any -- the fake database and the fixture are read loosely */

/**
 * The public journey link page, GET /j/<token>: every promise the live privacy policy makes about it, as a test that
 * can fail. The database is the in-memory stand-in (its share functions are held to the real SQL by
 * journeys-route-contract.test.ts); the page, its headers and its limiter are the real code, and the headers are also
 * read through the real server entry (src/server.ts) because that is where a response header can be overwritten.
 */
const U = "u1";
const J = "00000000-0000-4000-8000-0000000000a1";
const TODAY = "2026-12-01";
const SHARE_CASES = JSON.parse(
  readFileSync(path.join(process.cwd(), "tests/fixtures/journey-share-cases.json"), "utf8"),
) as { cases: { name: string; row: any; expected: any }[] };

const h = vi.hoisted(() => ({
  fake: null as unknown as FakeDb,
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
/** The service-role client over the stand-in. The blocked-term check is the API's concern (journey.share.test.ts runs the real SQL); here nothing is blocked. */
const adminDb = () => ({
  from: (t: string) => (h.fake.db as any).from(t),
  rpc: async (fn: string, args: Record<string, unknown>) =>
    fn === "ai_output_blocked"
      ? { data: (args._texts as unknown[]).map(() => false), error: null }
      : (h.fake.db as any).rpc(fn, args),
});
vi.mock("@/integrations/supabase/client.server", () => ({
  get supabaseAdmin() {
    return adminDb();
  },
}));

const entry = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@tanstack/react-start/server-entry", () => ({ default: entry }));

const { makeFakeDb } = await import("@/lib/journeys-test-db");
const { quebecMove } = await import("@/data/journeys/quebec-move");
const { testJourney } = await import("@/data/journeys/test-journey");
const { handleJourneyAction } = await import("@/lib/journeys.server");
const { handleSharePage, PUBLIC_PAGE_HEADERS, SHARE_PAGE_LIMIT, journeysInUse } =
  await import("@/lib/journey-public.server");
const { createWindowLimiter } = await import("@/lib/public-read-limit");
const { Route } = await import("./j.$token");
const { default: server } = await import("@/server");

const handlers = (Route.options as any).server.handlers as {
  GET: (o: { request: Request; params: { token: string } }) => Promise<Response>;
};

let ipCounter = 0;
/** A request with its own address, so the shared default limiter never decides a test. */
const req = (token: string, headers: Record<string, string> = {}) =>
  new Request(`https://learnwithalphonso.com/j/${token}`, {
    headers: {
      "x-real-ip": `10.0.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`,
      ...headers,
    },
  });
const open = (token: string) => handlers.GET({ request: req(token), params: { token } });

const create = async (extra: Record<string, unknown> = {}) => {
  const r = await handleJourneyAction(adminDb() as never, U, {
    action: "share_create",
    id: J,
    label: "",
    include: { stages: true, phrases: true, dates: true },
    ...extra,
  });
  expect(r.status).toBe(200);
  return (r.body as { url: string }).url.split("/j/")[1]!;
};
const revoke = () => handleJourneyAction(adminDb() as never, U, { action: "share_revoke", id: J });

const decode = (s: string) =>
  s
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
/** The page's visible text, one line per element. */
const text = (html: string) => {
  // Drop the one inline stylesheet by position (the page has exactly one), then the tags.
  const from = html.indexOf("<style>");
  const to = html.indexOf("</style>");
  const body =
    from >= 0 && to > from ? html.slice(0, from) + html.slice(to + "</style>".length) : html;
  return decode(body.replace(/<[^>]+>/g, "\n").replace(/\n\s*\n+/g, "\n"));
};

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
  h.registry.splice(0, h.registry.length, quebecMove, testJourney);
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

describe("the live page", () => {
  it.each(SHARE_CASES.cases.map((c) => [c.name, c] as const))(
    "shows exactly the share view of the case: %s",
    async (_name, c) => {
      const db = {
        rpc: async (fn: string) => ({
          data: fn === "read_journey_share" ? c.row : null,
          error: null,
        }),
      };
      const res = await handleSharePage(req("t".repeat(43)), "t".repeat(43), {
        db: async () => db as never,
        limiter: createWindowLimiter({ max: 99, windowMs: 60_000 }),
      });
      // The cases are written against the placeholder template; it is in the registry for this test.
      expect(res.status).toBe(200);
      const t = text(await res.text());
      const label = c.expected.label as string;
      expect(t).toContain(`${label} is working on: ${c.expected.title}`);
      if (c.expected.date) expect(t).toMatch(/Date: \d{1,2} \w+ \d{4}/);
      else expect(t).not.toContain("Date:");
      if (c.expected.steps) {
        for (const s of c.expected.steps) {
          expect(t).toContain(s.title);
          expect(t).toContain(`${s.stagesDone} of 3`);
        }
      } else {
        const x = c.expected.total;
        expect(t).toContain(
          `${x.stagesDone} practice stages finished in ${x.stepsTouched} of ${x.stepsTotal} steps`,
        );
        expect(t).not.toMatch(/^d of 3$/m);
      }
      for (const p of c.expected.phrases) expect(t).toContain(p);
      if (c.expected.phrases.length === 0) expect(t).not.toContain("Phrases practised");
      expect(t).toContain("Never included: recordings, transcripts, what you said, mistakes");
      expect(t).toContain("Tutors in the app are AI.");
    },
  );

  it("a learner's words, email and numbers placed in the row appear nowhere in the page", async () => {
    const dirty = SHARE_CASES.cases.find((c) => c.name.startsWith("never included"))!;
    const db = { rpc: async () => ({ data: dirty.row, error: null }) };
    const res = await handleSharePage(req("t".repeat(43)), "t".repeat(43), {
      db: async () => db as never,
      limiter: createWindowLimiter({ max: 99, windowMs: 60_000 }),
    });
    const html = await res.text();
    for (const leak of ["my salary is 50k", "secret", "learner@example.com", "91000", "streak"]) {
      expect(html, leak).not.toContain(leak);
    }
  });

  it("the label is a text node: a stored O'Neil shows as typed, and markup in a label stays text", async () => {
    const row = (label: string) => ({
      label,
      template_id: "test-journey",
      anchor_date: null,
      include_stages: false,
      include_phrases: false,
      steps: [],
    });
    const page = async (label: string) =>
      (
        await handleSharePage(req("t".repeat(43)), "t".repeat(43), {
          db: async () => ({ rpc: async () => ({ data: row(label), error: null }) }) as never,
          limiter: createWindowLimiter({ max: 99, windowMs: 60_000 }),
        })
      ).text();
    expect(text(await page("O'Neil"))).toContain("O'Neil is working on:");
    const hostile = await page(`"><img src=x onerror=alert(1)><script>alert(1)</script>`);
    expect(hostile).not.toContain("<img");
    expect(hostile).not.toContain("<script");
    expect(hostile).toContain("&lt;img");
  });

  it("is the whole journey: the real database path, with stages done in the plan and the date shown only when on", async () => {
    const token = await create({
      label: "Zoe",
      include: { stages: true, phrases: true, dates: true },
    });
    const rehearsal = h.fake.addRehearsal({ user_id: U, journey_id: J, journey_step: "place" });
    h.fake.addRuns({ user_id: U, rehearsal_id: rehearsal.id, stages: ["warmup", "conversation"] });
    const t = text(await (await open(token)).text());
    expect(t).toContain(`Zoe is working on: ${quebecMove.title}`);
    expect(t).toContain("Date: 1 March 2027");
    expect(t).toContain("2 of 3");
    const off = await create({
      label: "Zoe",
      include: { stages: true, phrases: true, dates: false },
    });
    expect(text(await (await open(off)).text())).not.toContain("Date:");
  });

  it("counts a view and records nothing about the viewer", async () => {
    const token = await create();
    h.usage = [];
    await open(token);
    const views = h.usage.filter((u) => u.event === "journey_share");
    expect(views).toEqual([{ event: "journey_share", detail: { action: "viewed" }, userId: null }]);
  });
});

describe("a link that is not live gets one answer", () => {
  /** One response for each way a link can be dead, keyed by the way. */
  async function deadAnswers() {
    const answers: Record<string, Response> = {};
    // Malformed and never-issued tokens.
    answers.malformed_too_short = await open("x");
    answers.malformed_too_long = await open("x".repeat(44));
    answers.malformed_bad_characters = await open("!".repeat(43));
    answers.unknown_well_formed = await open("x".repeat(43));
    // A link the learner stopped.
    const stopped = await create();
    await revoke();
    answers.stopped_by_learner = await open(stopped);
    // A link replaced by a newer one, and that newer one lapsing after 30 days.
    const replaced = await create();
    const lapsing = await create();
    answers.replaced_by_new_link = await open(replaced);
    vi.setSystemTime(new Date("2027-02-01T12:00:00Z"));
    answers.expired_after_30_days = await open(lapsing);
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
    // A link whose journey the learner ended.
    const ending = await create();
    await handleJourneyAction(adminDb() as never, U, { action: "end", id: J });
    answers.journey_ended = await open(ending);
    return answers;
  }

  it("unknown, malformed, stopped, replaced, expired and ended links answer with the same status and the same bytes", async () => {
    const answers = await deadAnswers();
    expect(Object.keys(answers)).toHaveLength(8);
    const reference = answers.unknown_well_formed!;
    const refBody = await reference.clone().text();
    expect(reference.status).toBe(404);
    expect(refBody).toContain("This link is not available.");
    for (const [name, res] of Object.entries(answers)) {
      expect(res.status, name).toBe(404);
      expect(await res.text(), name).toBe(refBody);
      expect([...res.headers.entries()].sort(), name).toEqual(
        [...reference.headers.entries()].sort(),
      );
    }
  });

  it("a template that no longer exists answers the same, and so does a journeys switch that is off", async () => {
    const token = await create();
    const unknown = await (await open("x".repeat(43))).text();
    h.registry.splice(0, h.registry.length);
    expect(await (await open(token)).text()).toBe(unknown);
    h.registry.push(quebecMove);
    expect((await open(token)).status).toBe(200);
    vi.stubEnv("JOURNEYS_ENABLED", "false");
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "");
    const off = await open(token);
    expect(off.status).toBe(404);
    expect(await off.text()).toBe(unknown);
  });

  it("the database cases cost the same (one read each); a malformed token never reaches the database", async () => {
    const live = await create();
    await revoke();
    const calls = () => h.fake.calls.filter((c) => c.fn === "read_journey_share").length;
    const before = calls();
    await open("x".repeat(43));
    await open(live);
    expect(calls() - before).toBe(2);
    await open("short");
    await open("!".repeat(43));
    expect(calls() - before).toBe(2);
  });

  it("with journeys off the page is the same answer and never calls the database", async () => {
    vi.stubEnv("JOURNEYS_ENABLED", "false");
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "");
    expect(journeysInUse()).toBe(false);
    const before = h.fake.calls.length;
    const res = await open("x".repeat(43));
    expect(res.status).toBe(404);
    expect(h.fake.calls.length).toBe(before);
  });

  it("with rehearsals switched off (the master switch) the page is the same answer and never calls the database, even with journeys on", async () => {
    const token = await create();
    const unknown = await (await open("x".repeat(43))).text();
    expect((await open(token)).status).toBe(200);
    vi.stubEnv("REHEARSALS_ENABLED", "false");
    expect(journeysInUse()).toBe(false);
    const before = h.fake.calls.length;
    const res = await open(token);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe(unknown);
    expect(h.fake.calls.length).toBe(before);
  });

  it("a database that cannot answer is 503 try-again, which is not the not-available page", async () => {
    const res = await handleSharePage(req("t".repeat(43)), "t".repeat(43), {
      db: async () => ({ rpc: async () => ({ data: null, error: { message: "down" } }) }) as never,
      limiter: createWindowLimiter({ max: 99, windowMs: 60_000 }),
    });
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(text(await res.text())).toContain("Try again in a moment");
  });
});

describe("headers, cookies and what the page loads", () => {
  const privacy = (res: Response) => {
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
  };

  it("every kind of answer carries the privacy headers and sets no cookie", async () => {
    const token = await create();
    const limiter = createWindowLimiter({ max: 1, windowMs: 60_000 });
    privacy(await open(token));
    privacy(await open("x".repeat(43)));
    privacy(await open("short"));
    privacy(
      await handleSharePage(req("t".repeat(43)), "t".repeat(43), {
        db: async () => ({ rpc: async () => ({ data: null, error: { message: "x" } }) }) as never,
        limiter: createWindowLimiter({ max: 9, windowMs: 1000 }),
      }),
    );
    await handleSharePage(req(token, { "x-real-ip": "9.9.9.9" }), token, { limiter });
    privacy(await handleSharePage(req(token, { "x-real-ip": "9.9.9.9" }), token, { limiter }));
  });

  it("the headers are the ones the policy states", () => {
    expect(PUBLIC_PAGE_HEADERS["Cache-Control"]).toBe("no-store");
    expect(PUBLIC_PAGE_HEADERS["X-Robots-Tag"]).toBe("noindex, nofollow");
    expect(PUBLIC_PAGE_HEADERS["Referrer-Policy"]).toBe("no-referrer");
  });

  it("the live, not-available, too-many-requests and try-again pages have meta robots noindex, no script, no external request", async () => {
    const token = await create();
    const down = await handleSharePage(req(token), token, {
      db: async () => ({ rpc: async () => ({ data: null, error: { message: "x" } }) }) as never,
      limiter: createWindowLimiter({ max: 9, windowMs: 1000 }),
    });
    const busyLimiter = createWindowLimiter({ max: 1, windowMs: 60_000 });
    await handleSharePage(req(token, { "x-real-ip": "7.7.7.7" }), token, { limiter: busyLimiter });
    const busy = await handleSharePage(req(token, { "x-real-ip": "7.7.7.7" }), token, {
      limiter: busyLimiter,
    });
    expect([down.status, busy.status]).toEqual([503, 429]);
    const pages = [
      await (await open(token)).text(),
      await (await open("x".repeat(43))).text(),
      await down.text(),
      await busy.text(),
    ];
    for (const html of pages) {
      expect(html.startsWith("<!doctype html>")).toBe(true);
      expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"\/>/);
      expect(html).toContain('<meta name="referrer" content="no-referrer"/>');
      expect(html).not.toMatch(/<script/i);
      expect(html).not.toMatch(/\ssrc=/i);
      expect(html).not.toMatch(/<link[^>]+rel="(stylesheet|preload|modulepreload|manifest)"/i);
      expect(html).not.toMatch(/<iframe|<img|<form|@import|url\(/i);
      // The only address in the page is the quiet link to the app's public site.
      const urls = [...html.matchAll(/https?:\/\/[^"'\s<)]+/g)].map((m) => m[0]);
      expect(urls.every((u) => u === "https://learnwithalphonso.com/")).toBe(true);
      expect(html).toContain("Tutors in the app are AI.");
    }
  });

  it("the live page never contains the token", async () => {
    const token = await create();
    expect(await (await open(token)).text()).not.toContain(token);
  });

  it("through the real server entry the page keeps no-referrer and its own policy (the default would overwrite them), and still gets HSTS", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SUPABASE_URL", "https://project.supabase.co");
    const token = await create();
    entry.fetch.mockImplementation((request: Request) =>
      handlers.GET({ request, params: { token } }),
    );
    const res = await server.fetch(req(token), {}, {});
    expect(res.status).toBe(200);
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("content-security-policy")).toBe(
      PUBLIC_PAGE_HEADERS["Content-Security-Policy"],
    );
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("strict-transport-security")).toContain("max-age=");
    // Every other page still gets the app's default.
    entry.fetch.mockResolvedValue(
      new Response("<html></html>", { headers: { "content-type": "text/html" } }),
    );
    const other = await server.fetch(new Request("https://learnwithalphonso.com/"), {}, {});
    expect(other.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(other.headers.get("content-security-policy")).toContain("script-src");
  });

  it("through the real server entry the 404 and 429 answers keep the strict headers too", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SUPABASE_URL", "https://project.supabase.co");
    const limiter = createWindowLimiter({ max: 1, windowMs: 60_000 });
    const token = "x".repeat(43);
    entry.fetch.mockImplementation((request: Request) =>
      handleSharePage(request, token, { limiter }),
    );
    const ok404 = await server.fetch(req(token, { "x-real-ip": "8.8.8.8" }), {}, {});
    const busy429 = await server.fetch(req(token, { "x-real-ip": "8.8.8.8" }), {}, {});
    expect([ok404.status, busy429.status]).toEqual([404, 429]);
    for (const res of [ok404, busy429]) {
      expect(res.headers.get("referrer-policy")).toBe("no-referrer");
      expect(res.headers.get("content-security-policy")).toBe(
        PUBLIC_PAGE_HEADERS["Content-Security-Policy"],
      );
    }
  });

  it("no other route can keep a weaker policy: a response that sets one anywhere else still gets the default", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SUPABASE_URL", "https://project.supabase.co");
    entry.fetch.mockImplementation(
      async () =>
        new Response("<html></html>", {
          headers: {
            "content-type": "text/html",
            "referrer-policy": "unsafe-url",
            "content-security-policy": "default-src *",
          },
        }),
    );
    for (const p of ["/", "/privacy", "/api/journey", "/jx/abc", "/j", "/j/abc/def", "/x/j/abc"]) {
      const res = await server.fetch(new Request(`https://learnwithalphonso.com${p}`), {}, {});
      expect(res.headers.get("referrer-policy"), p).toBe("strict-origin-when-cross-origin");
      expect(res.headers.get("content-security-policy"), p).toContain("script-src");
      expect(res.headers.get("content-security-policy"), p).not.toContain("default-src *");
    }
  });
});

describe("the token stays out of logs and records", () => {
  it("never reaches console, usage events, a page or an error, on a live, a dead and a failing read", async () => {
    const token = await create({ label: "Zoe" });
    const pages: string[] = [];
    pages.push(await (await open(token)).text());
    await revoke();
    pages.push(await (await open(token)).text());
    pages.push(
      await (
        await handleSharePage(req(token), token, {
          db: async () =>
            ({ rpc: async () => ({ data: null, error: { message: `boom ${token}` } }) }) as never,
          limiter: createWindowLimiter({ max: 9, windowMs: 1000 }),
        })
      ).text(),
    );
    pages.push(
      await (
        await handleSharePage(req(token), token, {
          db: async () => {
            throw new Error(`cannot reach ${token}`);
          },
          limiter: createWindowLimiter({ max: 9, windowMs: 1000 }),
        })
      ).text(),
    );
    expect(everythingLogged()).not.toContain(token);
    expect(JSON.stringify(h.usage)).not.toContain(token);
    expect(pages.join("\n")).not.toContain(token);
    // The one thing logged on a failure is a fixed line.
    expect(everythingLogged()).toContain("[journey-share] public read failed");
  });

  it("the route is a server handler with no component: the app shell (analytics, error reporting) cannot render on it", () => {
    expect((Route.options as any).component).toBeUndefined();
    expect((Route.options as any).shellComponent).toBeUndefined();
    expect(typeof handlers.GET).toBe("function");
  });
});

describe("the rate limit", () => {
  it("refuses an address past its allowance with 429 and Retry-After, and leaves other addresses alone", async () => {
    const token = await create();
    const limiter = createWindowLimiter({ max: 3, windowMs: 60_000 });
    const call = (ip: string) =>
      handleSharePage(req(token, { "x-real-ip": ip }), token, { limiter });
    expect((await call("1.1.1.1")).status).toBe(200);
    expect((await call("1.1.1.1")).status).toBe(200);
    expect((await call("1.1.1.1")).status).toBe(200);
    const refused = await call("1.1.1.1");
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect((await call("2.2.2.2")).status).toBe(200);
  });

  it("a refused request does not reach the database", async () => {
    const limiter = createWindowLimiter({ max: 1, windowMs: 60_000 });
    const token = "x".repeat(43);
    await handleSharePage(req(token, { "x-real-ip": "3.3.3.3" }), token, { limiter });
    const before = h.fake.calls.length;
    await handleSharePage(req(token, { "x-real-ip": "3.3.3.3" }), token, { limiter });
    expect(h.fake.calls.length).toBe(before);
  });

  it("the default allowance is well above a person and well below a flood", () => {
    expect(SHARE_PAGE_LIMIT.max).toBeGreaterThanOrEqual(30);
    expect(SHARE_PAGE_LIMIT.max).toBeLessThanOrEqual(120);
  });
});

describe("the date line", () => {
  it("a date that does not parse renders nothing, never Invalid Date", async () => {
    const { fullDate } = await import("@/components/journey/SharedJourneyPage");
    expect(fullDate("2027-03-01")).toBe("1 March 2027");
    for (const bad of ["", "not-a-date", "2027-13-45", "2027-02-30x"]) {
      expect(fullDate(bad), bad).toBe("");
    }
  });
});
