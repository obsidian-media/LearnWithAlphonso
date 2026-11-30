import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hashShareToken } from "./journey-share.server";
import { makeFakeDb } from "./journeys-test-db";

/* eslint-disable @typescript-eslint/no-explicit-any -- rows and bodies are compared loosely */
type Json = any;

/**
 * The contract between the journey server code and the SQL under it. The route tests run on an in-memory stand-in for the
 * database; this file runs ONE table of scenarios through `handleJourneyAction` and `loadJourneyState` twice, against
 * that stand-in and against the REAL migrations in PGlite (the journey functions, the unique index, the CHECKs, the cascade)
 * behind a thin `{ rpc, from }` adapter, and requires the same answers and the same rows. A fake that disagrees with the
 * database (a renamed error message, a column that does not exist, a constraint the fake forgot) turns this red, so the
 * green route tests cannot be green over a broken function.
 */
const h = vi.hoisted(() => ({ pro: vi.fn(), usage: [] as { event: string; detail: unknown }[] }));
vi.mock("./call-recap.server", () => ({ proStateFor: h.pro }));
vi.mock("./llm-chat.server", () => ({ llmChatCompletion: vi.fn() }));
vi.mock("./ai-safety", () => ({
  makeBlockedTermCheck: () => async (texts: string[]) => texts.map(() => false),
  filterModelOutputs: async () => [],
}));
vi.mock("./ops-events.server", () => ({
  OPS_EVENT_SUCCESS_PATH_TIMEOUT_MS: 500,
  recordOpsEvent: async (event: string, detail: unknown) => {
    h.usage.push({ event, detail });
  },
}));
const { handleJourneyAction, loadJourneyState } = await import("./journeys.server");

// ------------------------------------------------------------------------------------------------------------ PGlite
const read = (file: string) =>
  readFileSync(path.join(process.cwd(), "supabase/migrations", file), "utf8");
const MIGRATIONS = [
  "20261107032021_practice_stars.sql",
  "20261113100000_staff_console.sql",
  "20261119100000_call_recap_memory.sql",
  "20261128170000_call_recap_retryable_claim.sql",
  "20261128210000_weakness_events_course.sql",
  "20261129100000_rehearsals.sql",
  "20261129110000_rehearsal_run_memory.sql",
  "20261130100000_rehearsals_switch_and_auto_close.sql",
  "20261201100000_rehearsal_speaking_signals.sql",
  "20261202100000_rehearsal_hector_hard_mode.sql",
  "20261203100000_rehearsal_reply_pauses.sql",
  "20261204100000_rehearsals_several_active.sql",
  "20261205100000_journeys.sql",
  "20261205110000_journey_shares.sql",
];

let pg: PGlite;
beforeAll(async () => {
  // Dates and timestamps come back as the strings PostgREST sends, not as Date objects.
  const asText = (v: string) => v;
  pg = new PGlite({ parsers: { 1082: asText, 1114: asText, 1184: asText } });
  await pg.exec(`
    CREATE ROLE service_role BYPASSRLS; CREATE ROLE authenticated; CREATE ROLE anon;
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
    CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
    GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT NULLIF(current_setting('app.uid', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
    CREATE TABLE public.weakness_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
      category text NOT NULL, event_type text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public.review_items (user_id uuid NOT NULL, item_key text NOT NULL, language text NOT NULL DEFAULT 'en',
      source text NOT NULL DEFAULT 'lesson', weakness_label text, PRIMARY KEY (user_id, item_key, language));
    CREATE TABLE public.ai_usage (user_id uuid NOT NULL, day date NOT NULL, kind text NOT NULL,
      count integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, day, kind));
    CREATE TABLE public.ai_rate_limits (user_id uuid NOT NULL, kind text NOT NULL, minute_bucket timestamptz NOT NULL,
      count integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, kind, minute_bucket));
    CREATE TABLE public.admin_users (user_id uuid PRIMARY KEY);
    CREATE TABLE public.profiles (id uuid PRIMARY KEY, display_name text);
  `);
  for (const m of MIGRATIONS) await pg.exec(read(m));
  // Two tables the journey reads that this migration set does not build (only the columns it reads).
  await pg.exec(`
    CREATE TABLE public.lesson_completions (user_id uuid NOT NULL, language text NOT NULL, lesson_id text NOT NULL);
    CREATE TABLE public.learner_time_zones (user_id uuid PRIMARY KEY, time_zone text NOT NULL);
    GRANT ALL ON public.lesson_completions, public.learner_time_zones TO service_role;
  `);
}, 120_000);
afterAll(async () => {
  await pg.close();
});

const ident = /^[a-z_]+$/;
const asServer = async <T>(fn: () => Promise<T>): Promise<T> => {
  await pg.exec("SET ROLE service_role");
  try {
    return await fn();
  } finally {
    await pg.exec("RESET ROLE");
  }
};
const failure = (e: unknown) => ({
  data: null,
  error: { code: (e as { code?: string }).code, message: (e as Error).message },
});

/** The thin `{ rpc, from }` the server code is written against, over PGlite. A select honours its column names. */
function pgAdapter() {
  function from(table: string) {
    if (!ident.test(table)) throw new Error("bad table");
    const where: string[] = [];
    const params: unknown[] = [];
    let cols = "*";
    const b: Record<string, unknown> = {};
    b.select = (c?: string) => {
      cols = c && c.trim() ? c : "*";
      if (!/^[a-z_,\s*]+$/.test(cols)) throw new Error("bad columns");
      return b;
    };
    b.order = () => b;
    b.limit = () => b;
    const cmp = (c: string, op: string, v: unknown) => {
      if (!ident.test(c)) throw new Error("bad column");
      params.push(v);
      where.push(`${c} ${op} $${params.length}`);
      return b;
    };
    b.eq = (c: string, v: unknown) => cmp(c, "=", v);
    b.neq = (c: string, v: unknown) => cmp(c, "<>", v);
    b.in = (c: string, vs: unknown[]) => {
      if (!ident.test(c)) throw new Error("bad column");
      params.push(vs.map(String));
      where.push(`${c}::text = ANY($${params.length}::text[])`);
      return b;
    };
    const run = () =>
      asServer(async () => {
        try {
          const sql = `SELECT ${cols} FROM public.${table}${where.length ? ` WHERE ${where.join(" AND ")}` : ""}`;
          return { data: (await pg.query<Json>(sql, params)).rows, error: null };
        } catch (e) {
          return failure(e);
        }
      });
    b.maybeSingle = async () => {
      const r = await run();
      if (r.error) return r;
      if ((r.data as Json[]).length > 1) return { data: null, error: { message: "multiple rows" } };
      return { data: (r.data as Json[])[0] ?? null, error: null };
    };
    b.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => run().then(ok, bad);
    return b;
  }
  async function rpc(fn: string, args: Record<string, unknown>) {
    if (!ident.test(fn)) throw new Error("bad function");
    const names = Object.keys(args);
    const params = names.map((n) => {
      const v = args[n];
      return v !== null && typeof v === "object" ? JSON.stringify(v) : v;
    });
    const sql = `SELECT * FROM public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(", ")})`;
    return asServer(async () => {
      try {
        const row = (await pg.query<Json>(sql, params)).rows[0];
        if (!row) return { data: null, error: null };
        const keys = Object.keys(row);
        return { data: keys.length === 1 && keys[0] === fn ? row[fn] : row, error: null };
      } catch (e) {
        return failure(e);
      }
    });
  }
  return { from, rpc };
}

// ------------------------------------------------------------------------------------------------------------ scenarios
type Ctx = {
  a: string;
  b: string;
  journeyId?: string;
  otherJourneyId?: string;
  rehearsalId?: string;
  /** The raw share token, parsed out of the last share_create URL (only a test ever holds it). */
  token?: string;
};
type Pro = "active" | "inactive" | "unavailable";
type Step =
  | { do: "action"; as?: "b"; pro?: Pro; body: (c: Ctx) => Json }
  | { do: "state"; course?: string; pro?: Pro }
  | { do: "rpc"; fn: string; args: (c: Ctx) => Json }
  | { do: "select"; table: string; cols: string; eq?: [string, unknown] }
  | { do: "memory"; keys: (c: Ctx) => string[] };
type Scenario = {
  name: string;
  steps: Step[];
  /** Absolute expectations (so two backends that are wrong in the same way still fail): step index -> a subset. */
  want: Record<number, Json>;
};

const BRIEF = { setting: "x" };
const startArgs = (c: Ctx, step: string, free: boolean) => ({
  _user_id: c.a,
  _journey_id: c.journeyId,
  _step_key: step,
  _course: "fr",
  _event_kind: "housing",
  _event_date: null,
  _counterpart: "a landlord",
  _brief: BRIEF,
  _free: free,
});
const start = (templateId = "quebec-move", anchorDate: string | null = null): Step => ({
  do: "action",
  body: () => ({ action: "start", templateId, anchorDate }),
});
const act = (action: string, extra: Record<string, unknown> = {}, pro?: Pro): Step => ({
  do: "action",
  pro,
  body: (c) => ({ action, id: c.journeyId, ...extra }),
});
const skipArgs = (c: Ctx, key: string) => ({
  _user_id: c.a,
  _journey_id: c.journeyId,
  _step_key: key,
  _skip: true,
});

const share = (extra: Record<string, unknown> = {}): Step => ({
  do: "action",
  body: (c) => ({
    action: "share_create",
    id: c.journeyId,
    label: "Sam",
    include: { stages: true, phrases: true, dates: true },
    ...extra,
  }),
});
const readShare = (hashOf: (c: Ctx) => string): Step => ({
  do: "rpc",
  fn: "read_journey_share",
  args: (c) => ({ _token_hash: hashOf(c) }),
});
const readThis = readShare((c) => hashShareToken(c.token ?? ""));

const SCENARIOS: Scenario[] = [
  {
    name: "double start: 409 journey_exists, and a raw second create_journey is a unique violation (23505)",
    steps: [
      start(),
      start(),
      {
        do: "rpc",
        fn: "create_journey",
        args: (c) => ({ _user_id: c.a, _template_id: "quebec-move", _course: "fr", _anchor: null }),
      },
    ],
    want: {
      0: { status: 200 },
      1: { status: 409, body: { error: "journey_exists" } },
      2: { error: { code: "23505" } },
    },
  },
  {
    name: "start_step on an already-open step: 409 step_already_open, and a raw second insert is 23505",
    steps: [
      start(),
      act("start_step", { stepKey: "place" }, "inactive"),
      act("start_step", { stepKey: "place" }, "inactive"),
      { do: "rpc", fn: "start_journey_step", args: (c) => startArgs(c, "place", false) },
      { do: "state" },
    ],
    want: {
      1: { status: 200 },
      2: { status: 409, body: { error: "step_already_open" } },
      3: { error: { code: "23505" } },
    },
  },
  {
    name: "start_step with another step unfinished: unfinished_step (route and SQL agree on the message)",
    steps: [
      start(),
      act("start_step", { stepKey: "place" }, "active"),
      act("skip", { stepKey: "place" }),
      act("start_step", { stepKey: "bank" }, "active"),
      { do: "rpc", fn: "start_journey_step", args: (c) => startArgs(c, "bank", false) },
      { do: "state" },
    ],
    want: {
      3: { status: 409, body: { error: "unfinished_step" } },
      4: { error: { code: "P0001", message: "unfinished_step" } },
    },
  },
  {
    name: "the free marker taken twice: the second is journey_free_used (SQL P0001), and the route answers a paywall",
    steps: [
      start(),
      { do: "rpc", fn: "start_journey_step", args: (c) => startArgs(c, "place", true) },
      { do: "rpc", fn: "start_journey_step", args: (c) => startArgs(c, "place", true) },
      act("start_step", { stepKey: "place" }, "inactive"),
      { do: "select", table: "journey_free_used", cols: "user_id" },
    ],
    want: {
      1: { error: null },
      2: { error: { code: "P0001", message: "journey_free_used" } },
      3: { status: 409 },
    },
  },
  {
    name: "the free marker is given back when the insert fails (a second open of the same step)",
    steps: [
      start(),
      { do: "rpc", fn: "start_journey_step", args: (c) => startArgs(c, "place", false) },
      { do: "rpc", fn: "start_journey_step", args: (c) => startArgs(c, "place", true) },
      { do: "select", table: "journey_free_used", cols: "user_id" },
    ],
    want: { 2: { error: { code: "23505" } }, 3: { data: [] } },
  },
  {
    name: "skip twice is idempotent, a ninth skipped key is the CHECK (never a raw 500), and the route refuses an unknown key",
    steps: [
      start(),
      act("skip", { stepKey: "place" }),
      act("skip", { stepKey: "place" }),
      ...Array.from({ length: 9 }, (_, i): Step => ({
        do: "rpc",
        fn: "skip_journey_step",
        args: (c) => skipArgs(c, `extra${i + 1}`),
      })),
      act("skip", { stepKey: "extra9" }),
      act("unskip", { stepKey: "place" }),
      { do: "state" },
    ],
    want: {
      1: { status: 200 },
      2: { status: 200 },
      // 1 skipped (place) + extra1..7 = 8; the ninth key breaks the CHECK.
      10: { error: { code: "23514" } },
      11: { error: { code: "23514" } },
      12: { status: 400, body: { error: "invalid_step" } },
    },
  },
  {
    name: "set_journey_date: null, a malformed date and a malformed event map",
    steps: [
      start("quebec-move", "2027-03-01"),
      act("start_step", { stepKey: "place" }, "active"),
      act("set_date", { anchorDate: null }),
      act("set_date", { anchorDate: "soon" }),
      act("set_date", { anchorDate: "2027-03-01" }),
      {
        do: "rpc",
        fn: "set_journey_date",
        args: (c) => ({ _user_id: c.a, _journey_id: c.journeyId, _anchor: null, _event_dates: {} }),
      },
      {
        do: "rpc",
        fn: "set_journey_date",
        args: (c) => ({
          _user_id: c.a,
          _journey_id: c.journeyId,
          _anchor: null,
          _event_dates: null,
        }),
      },
      {
        do: "rpc",
        fn: "set_journey_date",
        args: (c) => ({
          _user_id: c.a,
          _journey_id: c.journeyId,
          _anchor: "not-a-date",
          _event_dates: {},
        }),
      },
      {
        do: "rpc",
        fn: "set_journey_date",
        args: (c) => ({
          _user_id: c.a,
          _journey_id: c.journeyId,
          _anchor: "2026-02-30",
          _event_dates: {},
        }),
      },
      { do: "state" },
    ],
    want: {
      2: { status: 200 },
      3: { status: 400, body: { error: "invalid_date" } },
      5: { error: null },
      6: { error: { code: "22023" } },
      7: { error: { code: "22007" } },
      8: { error: { code: "22008" } },
    },
  },
  {
    name: "end then delete: end cancels the open rehearsal, a second end is not_found, delete removes everything",
    steps: [
      start(),
      act("start_step", { stepKey: "place" }, "active"),
      act("end"),
      act("end"),
      { do: "select", table: "rehearsals", cols: "journey_step,status" },
      act("delete"),
      act("delete"),
      { do: "state" },
    ],
    want: {
      2: { status: 200 },
      3: { status: 404, body: { error: "not_found" } },
      5: { status: 200 },
    },
  },
  {
    name: "delete cascades the journey's tutor_memory lines (and only those)",
    steps: [
      start(),
      act("start_step", { stepKey: "place" }, "active"),
      { do: "memory", keys: (c) => [`rehearsal:${c.rehearsalId}`, "rehearsal:not-this-one"] },
      act("delete"),
      { do: "select", table: "tutor_memory", cols: "memory_key" },
      { do: "select", table: "rehearsals", cols: "id" },
    ],
    want: {
      3: { status: 200 },
      4: { data: [{ memory_key: "rehearsal:not-this-one" }] },
      5: { data: [] },
    },
  },
  {
    name: "another learner's journey id is not_found for every action, raw or routed",
    steps: [
      { do: "action", as: "b", body: () => ({ action: "start", templateId: "quebec-move" }) },
      ...(["set_date", "start_step", "skip", "end", "delete"] as const).map((action): Step => ({
        do: "action",
        body: (c) => ({
          action,
          id: c.otherJourneyId,
          stepKey: "place",
          anchorDate: null,
        }),
      })),
      {
        do: "rpc",
        fn: "end_journey",
        args: (c) => ({ _user_id: c.a, _journey_id: c.otherJourneyId }),
      },
      {
        do: "rpc",
        fn: "start_journey_step",
        args: (c) => ({ ...startArgs(c, "place", false), _journey_id: c.otherJourneyId }),
      },
      { do: "state" },
    ],
    want: {
      1: { status: 404, body: { error: "not_found" } },
      2: { status: 404 },
      3: { status: 404 },
      4: { status: 404 },
      5: { status: 404 },
      6: { error: { code: "P0002", message: "journey_not_found" } },
      7: { error: { code: "P0002" } },
    },
  },
  {
    name: "a typo'd column fails on a select and on a filter, a real one reads",
    steps: [
      start(),
      { do: "select", table: "journeys", cols: "tempalte_id" },
      { do: "select", table: "journeys", cols: "template_id,status" },
      { do: "select", table: "journeys", cols: "template_id", eq: ["usre_id", "x"] },
      { do: "select", table: "rehearsals", cols: "journey_stpe" },
    ],
    want: {
      1: { error: { code: "42703" } },
      2: { data: [{ template_id: "quebec-move", status: "active" }] },
      3: { error: { code: "42703" } },
      4: { error: { code: "42703" } },
    },
  },
  {
    name: "a journey flow end to end: start, open step 1 free, paywall step 2, state at each point",
    steps: [
      { do: "state", pro: "inactive" },
      start("quebec-move", "2027-03-01"),
      act("start_step", { stepKey: "place" }, "inactive"),
      act("start_step", { stepKey: "bank" }, "inactive"),
      act("skip", { stepKey: "place" }, "inactive"),
      act("start_step", { stepKey: "bank" }, "inactive"),
      { do: "state", pro: "inactive" },
      { do: "state", course: "es", pro: "unavailable" },
    ],
    want: {
      2: { status: 200 },
      3: { status: 409, body: { error: "step_not_next" } },
      5: { status: 402, body: { error: "paywall", reason: "journey_pro" } },
    },
  },
  {
    name: "share links: create, read by the hash of the token, replace, revoke, and the same answer for every dead link",
    steps: [
      start("quebec-move", "2027-03-01"),
      share(),
      readThis,
      readShare(() => hashShareToken("x".repeat(43))),
      share({ label: "", include: { stages: false, phrases: false, dates: false } }),
      { do: "state" },
      act("share_revoke"),
      readThis,
      act("share_revoke"),
      { do: "state" },
    ],
    want: {
      1: { status: 200 },
      2: { error: null, data: { template_id: "quebec-move" } },
      3: { error: null, data: null },
      4: { status: 200 },
      6: { status: 200 },
      7: { error: null, data: null },
      8: { status: 200 },
    },
  },
  {
    name: "share links: ending the journey revokes the link, deleting it removes the row, a stranger's id is not_found",
    steps: [
      start(),
      share(),
      act("end"),
      readThis,
      { do: "select", table: "journey_shares", cols: "label" },
      act("delete"),
      { do: "select", table: "journey_shares", cols: "label" },
      { do: "action", as: "b", body: () => ({ action: "start", templateId: "quebec-move" }) },
      { do: "action", body: (c) => ({ action: "share_create", id: c.otherJourneyId, label: "" }) },
      { do: "action", body: (c) => ({ action: "share_revoke", id: c.otherJourneyId }) },
    ],
    want: {
      1: { status: 200 },
      2: { status: 200 },
      3: { error: null, data: null },
      4: { data: [{ label: "Sam" }] },
      6: { data: [] },
      8: { status: 404, body: { error: "not_found" } },
      9: { status: 404, body: { error: "not_found" } },
    },
  },
  {
    name: "share links: raw create_journey_share refuses another learner's journey, a bad include and a bad hash",
    steps: [
      start(),
      {
        do: "rpc",
        fn: "create_journey_share",
        args: (c) => ({
          _user_id: c.b,
          _journey_id: c.journeyId,
          _token_hash: "a".repeat(64),
          _label: "",
          _include: { stages: true, phrases: true, dates: true },
        }),
      },
      {
        do: "rpc",
        fn: "create_journey_share",
        args: (c) => ({
          _user_id: c.a,
          _journey_id: c.journeyId,
          _token_hash: "a".repeat(64),
          _label: "",
          _include: { stages: true },
        }),
      },
      {
        do: "rpc",
        fn: "create_journey_share",
        args: (c) => ({
          _user_id: c.a,
          _journey_id: c.journeyId,
          _token_hash: "not-a-hash",
          _label: "",
          _include: { stages: true, phrases: true, dates: true },
        }),
      },
      {
        do: "rpc",
        fn: "create_journey_share",
        args: (c) => ({
          _user_id: c.a,
          _journey_id: c.journeyId,
          _token_hash: "b".repeat(64),
          _label: "<b>x</b>",
          _include: { stages: true, phrases: true, dates: true },
        }),
      },
    ],
    want: {
      1: { error: { code: "P0002", message: "journey_not_found" } },
      2: { error: { code: "22023" } },
      3: { error: { code: "23514" } },
      4: { error: { code: "23514" } },
    },
  },
];

// -------------------------------------------------------------------------------------------------------------- runner
const DROP = new Set([
  "createdAt",
  "closedAt",
  "created_at",
  "closed_at",
  "ended_at",
  "used_at",
  "last_seen_at",
  "expiresAt",
]);
const ROW_KEYS = [
  "id",
  "status",
  "free",
  "journey_step",
  "skipped_steps",
  "anchor_date",
  "template_id",
];
const pick = (row: Json) =>
  row && typeof row === "object" && !Array.isArray(row)
    ? Object.fromEntries(ROW_KEYS.filter((k) => k in row).map((k) => [k, row[k]]))
    : row;
/** Only the errors that are ours carry a message worth comparing; a database's own wording is not the contract. */
const OWN_CODES = ["P0001", "P0002", "22023"];
const err = (e: Json) =>
  e
    ? { code: e.code ?? null, ...(OWN_CODES.includes(e.code) ? { message: e.message } : {}) }
    : null;

/** Replaces every uuid by its order of first appearance, so two databases that made different ids compare equal. */
function normalise(trace: unknown): Json {
  const text = JSON.stringify(trace, (k, v) => (DROP.has(k) ? undefined : v));
  const seen = new Map<string, string>();
  return JSON.parse(
    text
      // A share link's token is random per run; only its shape is part of the contract.
      .replace(/\/j\/[A-Za-z0-9_-]{43}/g, "/j/<token>")
      .replace(
        /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,
        (m) => seen.get(m) ?? (seen.set(m, `<id${seen.size + 1}>`), seen.get(m)!),
      ),
  );
}

type Backend = {
  db: unknown;
  addUser: (id: string) => Promise<void>;
  memory: (userId: string, keys: string[]) => Promise<void>;
};
const fakeBackend = (): Backend => {
  const f = makeFakeDb();
  return {
    db: f.db,
    addUser: async () => {},
    memory: async (user, keys) => {
      for (const memory_key of keys) f.tables.tutor_memory.push({ user_id: user, memory_key });
    },
  };
};
const pgBackend = (): Backend => ({
  db: pgAdapter(),
  addUser: async (id) => {
    await pg.query("INSERT INTO auth.users(id) VALUES ($1)", [id]);
  },
  memory: async (user, keys) => {
    for (const key of keys) {
      await pg.query(
        "INSERT INTO public.tutor_memory (user_id, course, kind, memory_key, text) VALUES ($1, 'fr', 'phrase', $2, 'x')",
        [user, key],
      );
    }
  },
});

async function run(
  backend: Backend,
  scenario: Scenario,
): Promise<{ trace: Json[]; rows: Json; events: Json[] }> {
  const ctx: Ctx = { a: randomUUID(), b: randomUUID() };
  // Both journeys are drafts, so the two learners are on the preview list for the run.
  vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", `${ctx.a},${ctx.b}`);
  await backend.addUser(ctx.a);
  await backend.addUser(ctx.b);
  h.usage = [];
  const trace: Json[] = [];
  const db = backend.db as any;
  for (const s of scenario.steps) {
    if (s.do === "action") {
      h.pro.mockResolvedValue(s.pro ?? "active");
      const who = s.as === "b" ? ctx.b : ctx.a;
      const r = await handleJourneyAction(db, who, s.body(ctx), "https://example.test");
      trace.push({ status: r.status, body: r.body });
      const b = r.body as Json;
      if (b?.journey?.id) {
        if (s.as === "b") ctx.otherJourneyId = b.journey.id;
        else ctx.journeyId = b.journey.id;
      }
      if (b?.rehearsal?.id) ctx.rehearsalId = b.rehearsal.id;
      if (typeof b?.url === "string") ctx.token = b.url.split("/j/")[1];
    } else if (s.do === "state") {
      h.pro.mockResolvedValue(s.pro ?? "active");
      try {
        trace.push({ state: await loadJourneyState(db, ctx.a, (s.course ?? "fr") as never) });
      } catch (e) {
        trace.push({ stateError: (e as Error).message });
      }
    } else if (s.do === "rpc") {
      const r = await db.rpc(s.fn, s.args(ctx));
      trace.push({ error: err(r.error), data: pick(r.data) });
    } else if (s.do === "select") {
      let q = db.from(s.table).select(s.cols);
      if (s.eq) q = q.eq(s.eq[0], s.eq[1]);
      else q = q.eq("user_id", ctx.a);
      const r = await q;
      const rows = r.data
        ? [...r.data].sort((x: Json, y: Json) => JSON.stringify(x).localeCompare(JSON.stringify(y)))
        : r.data;
      trace.push({ error: err(r.error), data: rows });
    } else {
      await backend.memory(ctx.a, s.keys(ctx));
      trace.push({ memory: "seeded" });
    }
  }
  // The final rows of the learner, read through the same adapter (so the columns are honoured on both).
  const rows: Json = {};
  for (const [table, cols] of [
    ["journeys", "template_id,status,anchor_date,skipped_steps"],
    ["rehearsals", "journey_step,status,free,event_date,course"],
    ["journey_free_used", "user_id"],
    ["tutor_memory", "memory_key"],
    ["journey_shares", "label,include_stages,include_phrases,include_dates"],
  ] as const) {
    const r = await db.from(table).select(cols).eq("user_id", ctx.a);
    rows[table] = [...(r.data ?? [])].sort((x: Json, y: Json) =>
      JSON.stringify(x).localeCompare(JSON.stringify(y)),
    );
  }
  const events = h.usage.map((u) => [u.event, u.detail]);
  return normalise({ trace, rows, events });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
  vi.stubEnv("REHEARSALS_ENABLED", "true");
  vi.stubEnv("JOURNEYS_ENABLED", "true");
  vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("the journey server code and the real SQL answer the same, scenario by scenario", () => {
  for (const scenario of SCENARIOS) {
    it(scenario.name, async () => {
      const standIn = await run(fakeBackend(), scenario);
      const database = await run(pgBackend(), scenario);
      expect(database.trace).toEqual(standIn.trace);
      expect(database.rows).toEqual(standIn.rows);
      expect(database.events).toEqual(standIn.events);
      for (const [i, want] of Object.entries(scenario.want)) {
        expect(database.trace[Number(i)], `step ${i} on the database`).toMatchObject(want);
        expect(standIn.trace[Number(i)], `step ${i} on the stand-in`).toMatchObject(want);
      }
    });
  }
});
