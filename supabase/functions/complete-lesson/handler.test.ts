// Drives the real complete-lesson handler with fake dependencies: no network, no database, no secrets.
// Run: deno test supabase/functions/complete-lesson/handler.test.ts
import { assert, assertEquals } from "jsr:@std/assert@1";
import { completionInstantMs, HOURLY_COMPLETION_LIMIT } from "./anti-farming.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type CompleteLessonDeps, createCompleteLessonHandler } from "./handler.ts";
import { computeXpGain } from "./progress-math.ts";

type Row = Record<string, unknown>;
type Filter = { op: "eq" | "in" | "gt" | "lte"; col: string; val: unknown };

/** The subset of supabase-js the handler uses, over in-memory tables. */
class FakeDb {
  tables: Record<string, Row[]> = {};
  failReads = new Set<string>();
  rpcCalls: { name: string; args: Record<string, unknown> }[] = [];
  profileCalls: { name: string; args: Record<string, unknown> }[] = [];
  recordCompletions = true;
  upserts: { table: string; rows: Row[] }[] = [];
  /** Rows the handler wrote to ops_events (the operational-event recorder). */
  opsEvents: Row[] = [];
  /** Make the ops_events write fail or hang, to prove a recording failure never touches the lesson. */
  opsEventsMode: "ok" | "error" | "throw" | "hang" = "ok";
  rpcResult: { data: unknown; error: unknown } = {
    data: { status: "applied" },
    error: null,
  };
  lesson: (Row & { id: string; course: string }) | null = null;

  from(table: string) {
    return new Query(this, table);
  }
  settleCalls: Record<string, unknown>[] = [];
  /** What settle_lesson_hearts answers. null (default): a settlement that charges nothing, echoing the saved hearts. */
  settleResult: { data: unknown; error: unknown } | null = null;
  lastNext: Row | null = null;
  finalizeCalls: Record<string, unknown>[] = [];
  /** The migration is not applied yet: the new function answers PGRST202, the new table 42P01. */
  onceMissing = false;
  missingTables = new Set<string>();
  finalizeError: unknown = null;
  rpc(name: string, args: Record<string, unknown>) {
    // The hearts settlement is recorded on its own, so the completion's rpcCalls stay exactly the save.
    if (name === "settle_lesson_hearts") {
      this.settleCalls.push(args);
      if (this.settleResult) return Promise.resolve(this.settleResult);
      const n = this.lastNext;
      return Promise.resolve({
        data: [
          {
            hearts: n?.hearts ?? 5,
            hearts_refill_at: n?.hearts_refill_at ?? null,
            charged: 0,
            settled_now: true,
          },
        ],
        error: null,
      });
    }
    // Stored on its own as well, so rpcCalls stays exactly the save.
    if (name === "finalize_lesson_session_result") {
      this.finalizeCalls.push(args);
      if (this.finalizeError) return Promise.resolve({ data: null, error: this.finalizeError });
      const row = (this.tables.lesson_session_redemptions ?? []).find(
        (r) => r.token_hash === args._token_hash,
      );
      if (row) row.result = args._result;
      return Promise.resolve({ data: null, error: null });
    }
    // Profile data (20261107120000) is recorded on its own too, so rpcCalls stays exactly the save.
    if (name === "add_learning_seconds" || name === "add_skill_results") {
      this.profileCalls.push({ name, args });
      return Promise.resolve({ data: null, error: null });
    }
    this.rpcCalls.push({ name, args });
    if (name === "apply_lesson_completion_once" && this.onceMissing) {
      return Promise.resolve({ data: null, error: { code: "PGRST202", message: "not found" } });
    }
    // Like the real apply_lesson_completion_once: a token already redeemed answers with what it stored and saves nothing.
    if (name === "apply_lesson_completion_once") {
      const prior = (this.tables.lesson_session_redemptions ?? []).find(
        (r) => r.token_hash === args._token_hash,
      );
      if (prior) {
        return Promise.resolve({
          data: {
            status: "redeemed",
            result: prior.result,
            misses: prior.misses,
            settle_since: prior.settle_since,
          },
          error: null,
        });
      }
    }
    // Like the real apply_lesson_completion_once: an applied save writes the completion row the later reads see.
    if (
      (name === "apply_lesson_completion_once" || name === "apply_lesson_completion") &&
      this.recordCompletions &&
      (this.rpcResult.data as Row | null)?.status === "applied"
    ) {
      const next = args._next as Row;
      this.lastNext = next;
      if (name === "apply_lesson_completion_once") {
        this.tables.lesson_session_redemptions = [
          ...(this.tables.lesson_session_redemptions ?? []),
          {
            token_hash: args._token_hash,
            user_id: args._user_id,
            lesson_id: args._lesson_id,
            course: args._course,
            result: args._result,
            misses: args._misses,
            settle_since: args._settle_since,
          },
        ];
      }
      const rows = (this.tables.lesson_completions ?? []).filter(
        (r) => r.lesson_id !== args._lesson_id,
      );
      rows.push({
        user_id: args._user_id,
        lesson_id: args._lesson_id,
        language: args._course,
        correct: next.best_correct,
        total: next.total,
        xp_earned: next.best_xp,
      });
      this.tables.lesson_completions = rows;
    }
    return Promise.resolve(this.rpcResult);
  }
  client() {
    return this as unknown as SupabaseClient;
  }
}

class Query {
  private filters: Filter[] = [];
  private countHead = false;
  private window: [number, number] | null = null;
  constructor(
    private db: FakeDb,
    private table: string,
  ) {}
  select(_cols?: string, opts?: { count?: string; head?: boolean }) {
    this.countHead = !!opts?.head;
    return this;
  }
  eq(col: string, val: unknown) {
    this.filters.push({ op: "eq", col, val });
    return this;
  }
  in(col: string, val: unknown[]) {
    this.filters.push({ op: "in", col, val });
    return this;
  }
  gt(col: string, val: unknown) {
    this.filters.push({ op: "gt", col, val });
    return this;
  }
  lte(col: string, val: unknown) {
    this.filters.push({ op: "lte", col, val });
    return this;
  }
  order(_col: string, _opts?: unknown) {
    return this;
  }
  range(from: number, to: number) {
    this.window = [from, to];
    return this;
  }
  insert(row: Row) {
    if (this.table !== "ops_events") return Promise.resolve({ data: null, error: null });
    const mode = this.db.opsEventsMode;
    if (mode === "throw") throw new Error("insert exploded");
    if (mode === "hang") return new Promise<never>(() => {});
    if (mode === "error") return Promise.resolve({ data: null, error: { message: "denied" } });
    this.db.opsEvents.push(row);
    return Promise.resolve({ data: null, error: null });
  }
  upsert(rows: Row[], _opts?: unknown) {
    this.db.upserts.push({ table: this.table, rows });
    return Promise.resolve({ data: null, error: null });
  }
  private rows(): Row[] {
    return (this.db.tables[this.table] ?? []).filter((r) =>
      this.filters.every((f) => {
        const v = r[f.col];
        if (f.op === "eq") return v === f.val;
        if (f.op === "in") return (f.val as unknown[]).includes(v);
        if (f.op === "gt") return (v as number) > (f.val as number);
        return (v as number) <= (f.val as number);
      }),
    );
  }
  private result() {
    if (this.db.missingTables.has(this.table)) {
      return { data: null, error: { code: "42P01", message: "no such table" }, count: null };
    }
    if (this.db.failReads.has(this.table)) {
      return { data: null, error: { message: "read failed" }, count: null };
    }
    if (this.table === "lessons") {
      // The handler scopes the lesson to the claimed course through the units join ("units.course").
      const l = this.db.lesson;
      const match =
        l &&
        this.filters.every((f) =>
          f.col === "id" ? f.val === l.id : f.col === "units.course" ? f.val === l.course : false,
        );
      return { data: match ? l : null, error: null, count: null };
    }
    const rows = this.rows();
    // Like PostgREST: a read never returns more than max-rows (1000), range or not.
    const [from, to] = this.window ?? [0, Infinity];
    const page = rows.slice(from, Math.min(to + 1, from + 1000));
    return this.countHead
      ? { data: null, error: null, count: rows.length }
      : { data: page, error: null, count: rows.length };
  }
  maybeSingle() {
    const r = this.result();
    return Promise.resolve({
      data: Array.isArray(r.data) ? (r.data[0] ?? null) : r.data,
      error: r.error,
    });
  }
  then<T>(resolve: (v: ReturnType<Query["result"]>) => T, reject?: (e: unknown) => T) {
    return Promise.resolve(this.result()).then(resolve, reject);
  }
}

const USER = "user-1";
const QUESTIONS = [
  {
    id: "q1",
    type: "mc",
    prompt: "p1",
    choices: ["a", "b"],
    bank: null,
    answer_index: 0,
    answer_text: null,
  },
  {
    id: "q2",
    type: "mc",
    prompt: "p2",
    choices: ["c", "d"],
    bank: null,
    answer_index: 1,
    answer_text: null,
  },
];
const NOW = new Date("2026-10-17T12:00:00Z");

function setup(
  opts: {
    tokenOk?: boolean;
    auth?: Response;
    pushFails?: boolean;
    consent?: boolean;
    now?: Date;
    sessionAgeMs?: number;
    /** Max completions the fake guard allows within an hour of one another; default is unlimited. */
    slotLimit?: number;
    slotError?: boolean;
    /** Each call is a different lesson: the fake does not remember completions, so none is an XP-less replay. */
    fresh?: boolean;
    heartsMode?: "off" | "shadow" | "on";
    pro?: boolean;
  } = {},
) {
  const db = new FakeDb();
  db.lesson = {
    id: "u1l1",
    course: "fr",
    units: { level_id: "A2" },
    questions: QUESTIONS,
  };
  db.tables.achievements = [
    {
      id: "first_lesson",
      category: "lessons",
      threshold: 1,
    },
  ];
  db.recordCompletions = !opts.fresh;
  const pushes: string[] = [];
  const tokenClaims: Row[] = [];
  const ageLimits: (number | undefined)[] = [];
  const consentReads: string[] = [];
  const slots: number[] = [];
  const deps: CompleteLessonDeps = {
    authenticate: () => Promise.resolve(opts.auth ?? { userId: USER, userClient: db.client() }),
    admin: () => db.client(),
    translateQuotaCheck: () => () => Promise.resolve(true),
    hasAiConsent: (_admin, userId) => {
      consentReads.push(userId);
      return Promise.resolve(opts.consent ?? true);
    },
    verifySessionToken: (_token, claim, maxAgeMs) => {
      tokenClaims.push(claim as unknown as Row);
      ageLimits.push(maxAgeMs);
      return opts.tokenOk ?? true;
    },
    sessionIssuedAt: () => (opts.now ?? NOW).getTime() - (opts.sessionAgeMs ?? 60 * 60 * 1000),
    sendPush: (_admin, userId) => {
      pushes.push(userId);
      // The real sendPushToUser fails asynchronously, so the fake rejects rather than throws.
      if (opts.pushFails) return Promise.reject(new Error("push down"));
      return Promise.resolve({ sent: 1, skipped: null });
    },
    consumeCompletionSlot: (_admin, _userId, atIso) => {
      const at = Date.parse(atIso);
      if (opts.slotError) return Promise.resolve(true);
      const near = slots.filter((t) => Math.abs(t - at) < 3_600_000).length;
      if (near >= (opts.slotLimit ?? Infinity)) return Promise.resolve(false);
      slots.push(at);
      return Promise.resolve(true);
    },
    releaseCompletionSlot: (_admin, _userId, atIso) => {
      const i = slots.indexOf(Date.parse(atIso));
      if (i >= 0) slots.splice(i, 1);
      return Promise.resolve();
    },
    heartsMode: () => opts.heartsMode ?? "on",
    heartsUnlimited: () => Promise.resolve(opts.pro ?? false),
    now: () => opts.now ?? NOW,
  };
  return {
    slots,
    db,
    pushes,
    tokenClaims,
    ageLimits,
    consentReads,
    handler: createCompleteLessonHandler(deps),
  };
}

function post(body: unknown, method = "POST") {
  return new Request("http://local/complete-lesson", {
    method,
    headers: { "Content-Type": "application/json" },
    body: method === "POST" ? JSON.stringify(body) : undefined,
  });
}

const body = (answers: string[], total = 2) => ({
  lessonId: "u1l1",
  total,
  answers: answers.map((answer, i) => ({ questionId: `q${i + 1}`, answer })),
  course: "fr",
  sessionToken: "tok",
});

Deno.test(
  "an offline completion crossing UTC midnight credits its bounded original day",
  async () => {
    const now = new Date("2026-10-18T00:20:00Z");
    const { db, handler } = setup({ now });
    db.tables.user_progress = [
      {
        user_id: USER,
        streak: 4,
        longest_streak: 4,
        last_active_date: "2026-10-16",
        hearts: 5,
        hearts_refill_at: null,
        streak_freezes: 0,
        updated_at: "2026-10-16T12:00:00Z",
      },
    ];
    const res = await handler(
      post({
        ...body(["a", "d"]),
        completedAt: "2026-10-17T23:55:00.000Z",
      }),
    );
    assertEquals(res.status, 200);
    assertEquals(db.rpcCalls[0].args._today, "2026-10-17");
    assertEquals((db.rpcCalls[0].args._next as Row).streak, 5);
  },
);

// ---- local days (owner decision 2026-11-12): the learner's own calendar day, UTC when no zone is known ----

const progressRow = (over: Row = {}): Row => ({
  user_id: USER,
  streak: 4,
  longest_streak: 4,
  last_active_date: "2026-10-16",
  hearts: 5,
  hearts_refill_at: null,
  streak_freezes: 0,
  updated_at: "2026-10-16T12:00:00Z",
  ...over,
});

Deno.test(
  "the day is the learner's local day: 23:30 UTC is already tomorrow in Sydney",
  async () => {
    const now = new Date("2026-10-17T23:30:00Z");
    const { db, handler } = setup({ now });
    db.tables.learner_time_zones = [{ user_id: USER, time_zone: "Australia/Sydney" }];
    assertEquals((await handler(post(body(["a", "d"])))).status, 200);
    assertEquals(db.rpcCalls[0].args._today, "2026-10-18");
    assertEquals((db.rpcCalls[0].args._next as Row).last_active_date, "2026-10-18");
  },
);

Deno.test(
  "west of UTC the day is still yesterday's: 02:00 UTC is the 16th in Los Angeles",
  async () => {
    const now = new Date("2026-10-17T02:00:00Z");
    const { db, handler } = setup({ now });
    db.tables.learner_time_zones = [{ user_id: USER, time_zone: "America/Los_Angeles" }];
    assertEquals((await handler(post(body(["a", "d"])))).status, 200);
    assertEquals(db.rpcCalls[0].args._today, "2026-10-16");
  },
);

Deno.test("no stored zone, or one that does not exist, is UTC", async () => {
  for (const rows of [[], [{ user_id: USER, time_zone: "Not/AZone" }]]) {
    const { db, handler } = setup({ now: new Date("2026-10-17T23:30:00Z") });
    db.tables.learner_time_zones = rows;
    assertEquals((await handler(post(body(["a", "d"])))).status, 200);
    assertEquals(db.rpcCalls[0].args._today, "2026-10-17");
  }
});

Deno.test(
  "an unreadable zone is a retryable 503 and nothing is written (no day booked from unread data)",
  async () => {
    const { db, handler } = setup({ now: new Date("2026-10-17T23:30:00Z") });
    db.failReads.add("learner_time_zones");
    assertEquals((await handler(post(body(["a", "d"])))).status, 503);
    assertEquals(db.rpcCalls.length, 0);
  },
);

Deno.test("an offline completion's original day is the learner's local day too", async () => {
  const now = new Date("2026-10-18T05:00:00Z");
  const { db, handler } = setup({ now });
  db.tables.learner_time_zones = [{ user_id: USER, time_zone: "Australia/Sydney" }];
  // 23:55 UTC on the 17th is 10:55 on the 18th in Sydney.
  const res = await handler(post({ ...body(["a", "d"]), completedAt: "2026-10-17T23:55:00.000Z" }));
  assertEquals(res.status, 200);
  assertEquals(db.rpcCalls[0].args._today, "2026-10-18");
});

Deno.test(
  "the switch cannot drop a streak: a UTC-basis streak bridges a two-date gap once, then goes local",
  async () => {
    // Last active 2026-10-16 (a UTC date); this lesson is on the learner's 18th: two dates later, no freeze.
    const now = new Date("2026-10-18T01:00:00Z");
    const { db, handler } = setup({ now });
    db.tables.user_progress = [progressRow({ day_basis: "utc" })];
    assertEquals((await handler(post(body(["a", "d"])))).status, 200);
    const next = db.rpcCalls[0].args._next as Row;
    assertEquals(next.streak, 5);
    assertEquals(next.streak_freezes, 0);
    assertEquals(next.day_basis, "local");
  },
);

Deno.test("a row with no day basis counts as the old UTC basis", async () => {
  const now = new Date("2026-10-18T01:00:00Z");
  const { db, handler } = setup({ now });
  db.tables.user_progress = [progressRow()];
  await handler(post(body(["a", "d"])));
  assertEquals((db.rpcCalls[0].args._next as Row).streak, 5);
});

Deno.test(
  "once on the local basis, a two-date gap is a real missed day and resets the streak",
  async () => {
    const now = new Date("2026-10-18T01:00:00Z");
    const { db, handler } = setup({ now });
    db.tables.user_progress = [progressRow({ day_basis: "local" })];
    await handler(post(body(["a", "d"])));
    assertEquals((db.rpcCalls[0].args._next as Row).streak, 1);
  },
);

Deno.test("the bridge never lets a gap of three dates continue a streak", async () => {
  const now = new Date("2026-10-19T01:00:00Z");
  const { db, handler } = setup({ now });
  db.tables.user_progress = [progressRow({ day_basis: "utc" })];
  await handler(post(body(["a", "d"])));
  assertEquals((db.rpcCalls[0].args._next as Row).streak, 1);
});

Deno.test(
  "a dated replay never moves the activity marker backwards or restarts the streak",
  async () => {
    // The learner already trained online today (2026-10-18); the offline lesson from yesterday syncs afterwards.
    const now = new Date("2026-10-18T09:00:00Z");
    const { db, handler } = setup({ now, sessionAgeMs: 24 * 60 * 60 * 1000 });
    db.tables.user_progress = [
      {
        user_id: USER,
        streak: 7,
        longest_streak: 9,
        last_active_date: "2026-10-18",
        hearts: 5,
        hearts_refill_at: null,
        streak_freezes: 0,
        updated_at: "2026-10-18T08:00:00Z",
      },
    ];
    const res = await handler(
      post({
        ...body(["a", "d"]),
        completedAt: "2026-10-17T22:00:00.000Z",
      }),
    );
    assertEquals(res.status, 200);
    const next = db.rpcCalls[0].args._next as Row;
    assertEquals(db.rpcCalls[0].args._today, "2026-10-18");
    assertEquals(next.last_active_date, "2026-10-18");
    assertEquals(next.streak, 7);
  },
);

Deno.test(
  "a queued completion cannot claim activity before its server-issued session (clamped, not lost)",
  async () => {
    // Session issued 2026-10-17T23:20 (setup: now - 1 h). A claim days earlier lands on the session's day.
    const now = new Date("2026-10-18T00:20:00Z");
    const { db, handler } = setup({ now });
    const res = await handler(
      post({
        ...body(["a", "d"]),
        completedAt: "2026-10-10T12:00:00.000Z",
      }),
    );
    assertEquals(res.status, 200);
    assertEquals(db.rpcCalls[0].args._today, "2026-10-17");
  },
);

Deno.test(
  "a device clock ahead of the server still saves the lesson, on the server's day",
  async () => {
    // Both native clients dead-letter a 400, so a fast clock must never produce one.
    const now = new Date("2026-10-18T00:20:00Z");
    const { db, handler } = setup({ now });
    const res = await handler(
      post({
        ...body(["a", "d"]),
        completedAt: "2026-10-18T00:20:07.000Z",
      }),
    );
    assertEquals(res.status, 200);
    assertEquals(db.rpcCalls[0].args._today, "2026-10-18");
  },
);

Deno.test(
  "a completion right after its session was minted is accepted (offline queue and 3 h re-mint do exactly this)",
  async () => {
    // LessonCompletionService mints a token and completes immediately when a queued lesson has none, so the session is
    // ~100 ms old. A per-question speed floor would refuse every such lesson and the client would lose it.
    const { db, handler } = setup({ sessionAgeMs: 100 });
    const res = await handler(post(body(["a", "d"])));
    assertEquals(res.status, 200);
    assertEquals(db.rpcCalls.length, 1);
    const queued = setup({ sessionAgeMs: 100 });
    const replay = await queued.handler(
      post({ ...body(["a", "d"]), completedAt: "2026-10-17T11:59:00.000Z" }),
    );
    assertEquals(replay.status, 200);
  },
);

Deno.test("an already-recorded completion replayed (no XP gain) uses no slot", async () => {
  const { db, handler, slots } = setup({ slotLimit: 1 });
  db.tables.lesson_completions = [
    { user_id: USER, lesson_id: "u1l1", language: "fr", correct: 2, total: 2, xp_earned: 100 },
  ];
  assertEquals((await handler(post(body(["a", "d"])))).status, 200);
  assertEquals((await handler(post(body(["a", "d"])))).status, 200);
  assertEquals(slots.length, 0);
});

Deno.test(
  "a save that then fails gives its slot back, so the client's retry is not double counted",
  async () => {
    const { db, handler, slots } = setup({ slotLimit: 1 });
    db.rpcResult = { data: { status: "conflict" }, error: null };
    assertEquals((await handler(post(body(["a", "d"])))).status, 503);
    assertEquals(slots.length, 0);
    db.rpcResult = { data: { status: "applied" }, error: null };
    assertEquals((await handler(post(body(["a", "d"])))).status, 200);
    assertEquals(slots.length, 1);
  },
);

Deno.test("a guard that cannot run fails open: the lesson still saves", async () => {
  const { handler } = setup({ slotError: true });
  assertEquals((await handler(post(body(["a", "d"])))).status, 200);
});

Deno.test(
  "over the hourly ceiling is refused: 429 rate-limited, no XP and no streak change",
  async () => {
    const { db, handler } = setup({ slotLimit: 2, fresh: true });
    assertEquals((await handler(post(body(["a", "d"])))).status, 200);
    assertEquals((await handler(post(body(["a", "d"])))).status, 200);
    const before = db.rpcCalls.length;
    const res = await handler(post(body(["a", "d"])));
    assertEquals(res.status, 429);
    assertEquals(await res.json(), { error: "rate-limited" });
    assertEquals(db.rpcCalls.length, before);
  },
);

Deno.test(
  "offline replays arriving together are counted at the time they were played, not refused",
  async () => {
    // Ceiling of 2 per hour. Three lessons played an hour apart sync in one burst (session still within 3 hours).
    const now = new Date("2026-10-18T12:00:00Z");
    const min = 60_000;
    const { handler, slots } = setup({ now, slotLimit: 2, sessionAgeMs: 175 * min, fresh: true });
    for (const minsAgo of [170, 110, 50]) {
      const completedAt = new Date(now.getTime() - minsAgo * min).toISOString();
      assertEquals((await handler(post({ ...body(["a", "d"]), completedAt }))).status, 200);
    }
    assertEquals(slots, [
      now.getTime() - 170 * min,
      now.getTime() - 110 * min,
      now.getTime() - 50 * min,
    ]);
  },
);

Deno.test(
  "a hoarded session is counted at receipt, so it cannot dodge the hourly ceiling",
  async () => {
    const now = new Date("2026-10-18T12:00:00Z");
    const { handler, slots } = setup({
      now,
      slotLimit: 2,
      sessionAgeMs: 30 * 3_600_000,
      fresh: true,
    });
    // Three completions each claiming a different old hour: receipt time puts all three in the same hour.
    for (const hoursAgo of [20, 18, 16]) {
      const completedAt = new Date(now.getTime() - hoursAgo * 3_600_000).toISOString();
      await handler(post({ ...body(["a", "d"]), completedAt }));
    }
    assertEquals(slots, [now.getTime(), now.getTime()]);
  },
);

Deno.test(
  "the abuse: a replay of a finished lesson cannot fill a skipped day with an old session",
  async () => {
    // Session minted 23:59 on the 15th, lesson already finished, replayed on the 17th claiming the 15th.
    const now = new Date("2026-10-17T12:00:00Z");
    const issued = Date.parse("2026-10-15T23:59:00Z");
    const { db, handler } = setup({ now, sessionAgeMs: now.getTime() - issued });
    db.tables.lesson_completions = [
      { user_id: USER, lesson_id: "u1l1", language: "fr", correct: 2, total: 2, xp_earned: 100 },
    ];
    db.tables.user_progress = [progressRow({ streak: 5, last_active_date: "2026-10-14" })];
    const res = await handler(
      post({ ...body(["a", "d"]), completedAt: "2026-10-15T23:59:40.000Z" }),
    );
    assertEquals(res.status, 200);
    // Credited to the receipt day: the 15th and 16th stay empty, so the streak is not carried through them.
    assertEquals(db.rpcCalls[0].args._today, "2026-10-17");
    assertEquals((db.rpcCalls[0].args._next as Row).last_active_date, "2026-10-17");
  },
);

Deno.test(
  "a long-window claim made before the lesson could have been played is refused",
  async () => {
    const now = new Date("2026-10-17T12:00:00Z");
    const issued = Date.parse("2026-10-16T12:00:00Z");
    const { db, handler } = setup({ now, sessionAgeMs: now.getTime() - issued });
    // Claimed 5 seconds after the session opened: no lesson is that quick.
    const res = await handler(
      post({ ...body(["a", "d"]), completedAt: "2026-10-16T12:00:05.000Z" }),
    );
    assertEquals(res.status, 403);
    assertEquals(db.rpcCalls.length, 0);
  },
);

Deno.test(
  "the long window applies only to a completion claimed more than 5 minutes ago",
  async () => {
    const { handler, ageLimits } = setup({});
    // Claimed 2 minutes before receipt: a live completion, 3 hour window.
    await handler(post({ ...body(["a", "d"]), completedAt: "2026-10-17T11:58:00.000Z" }));
    assertEquals(ageLimits, [3 * 3_600_000]);
  },
);

Deno.test(
  "claiming a past completedAt cannot dodge the ceiling: the claim is clamped into the session window",
  async () => {
    // Session issued 10 min ago; a claimed time days earlier counts at the session start, so a script gains nothing.
    const now = new Date("2026-10-18T12:00:00Z");
    const { handler, slots } = setup({ now, slotLimit: 2, sessionAgeMs: 10 * 60_000, fresh: true });
    const completedAt = "2026-10-01T00:00:00.000Z";
    assertEquals((await handler(post({ ...body(["a", "d"]), completedAt }))).status, 200);
    assertEquals((await handler(post({ ...body(["a", "d"]), completedAt }))).status, 200);
    assertEquals((await handler(post({ ...body(["a", "d"]), completedAt }))).status, 429);
    assertEquals(slots[0], now.getTime() - 10 * 60_000);
  },
);

Deno.test(
  "rejects a non-POST, an unauthenticated call and a malformed body before touching data",
  async () => {
    const { db, handler } = setup();
    assertEquals((await handler(post(null, "GET"))).status, 405);
    const denied = setup({ auth: new Response("{}", { status: 401 }) });
    assertEquals((await denied.handler(post(body(["a", "d"])))).status, 401);
    assertEquals(denied.db.rpcCalls.length, 0);
    const malformed = await handler(post({ lessonId: "u1l1" }));
    assertEquals(malformed.status, 400);
    assertEquals(await malformed.json(), { error: "Invalid request body" });
    assertEquals(db.rpcCalls.length, 0);
  },
);

Deno.test(
  "a payload that no longer matches the lesson is a 409 lesson-version-mismatch",
  async () => {
    const { db, handler } = setup();
    const res = await handler(post(body(["a"], 1)));
    assertEquals(res.status, 409);
    assertEquals((await res.json()).error, "lesson-version-mismatch");
    assertEquals(db.rpcCalls.length, 0);
  },
);

Deno.test("an invalid lesson session token is a 403 and saves nothing", async () => {
  const { db, handler, tokenClaims } = setup({ tokenOk: false });
  assertEquals((await handler(post(body(["a", "d"])))).status, 403);
  assertEquals(db.rpcCalls.length, 0);
  // The token is checked against this user, this lesson and this course, never the client's say-so.
  assertEquals(tokenClaims, [{ userId: USER, lessonId: "u1l1", course: "fr" }]);
});

Deno.test("another course's lesson id is a 409 and saves nothing", async () => {
  const { db, handler } = setup();
  const res = await handler(post({ ...body(["a", "d"]), course: "es" }));
  assertEquals(res.status, 409);
  assertEquals(db.rpcCalls.length, 0);
});

Deno.test(
  "a perfect first completion is saved in one transaction with server-derived results",
  async () => {
    const { db, handler } = setup();
    const res = await handler(post(body(["a", "d"])));
    assertEquals(res.status, 200);
    const json = await res.json();
    const xp = computeXpGain(2, 2);
    assertEquals(json.xpGain, xp);
    assertEquals(json.progress.xp, xp);
    assertEquals(json.progress.streak, 1);
    assertEquals(json.progress.lastActiveDate, "2026-10-17");
    assertEquals(json.heartsBonus, null); // full hearts: no perfect-lesson heart to give
    assertEquals(json.newlyUnlocked, ["first_lesson"]);

    assertEquals(db.rpcCalls.length, 1);
    const { name, args } = db.rpcCalls[0];
    assertEquals(name, "apply_lesson_completion_once");
    assertEquals(args._user_id, USER);
    assertEquals(args._course, "fr");
    assertEquals(args._level, "A2");
    assertEquals(args._today, "2026-10-17");
    assertEquals(args._missed_question_ids, []);
    assertEquals((args._next as Row).day_xp, xp);
    assertEquals((args._expected as Row).completion_xp, null);
    assertEquals(
      (args._activity_events as Row[]).map((e) => e.event_type),
      ["lesson_completed"],
    );
    assertEquals(
      db.upserts.map((u) => u.table),
      ["user_achievements"],
    );
  },
);

Deno.test(
  "the server re-grades answers: a wrong answer is missed whatever the client thinks",
  async () => {
    const { db, handler } = setup();
    const res = await handler(post(body(["a", "c"])));
    assertEquals(res.status, 200);
    assertEquals(db.rpcCalls[0].args._missed_question_ids, ["q2"]);
    const json = await res.json();
    assertEquals(json.xpGain, computeXpGain(1, 2));
    // The count the award was computed from, so the apps' XP lines use the server's grading, not their own.
    assertEquals(json.correct, 1);
  },
);

Deno.test("a replay pays only the improvement over the best earlier score", async () => {
  const { db, handler } = setup();
  db.tables.lesson_completions = [
    {
      user_id: USER,
      lesson_id: "u1l1",
      language: "fr",
      correct: 1,
      xp_earned: computeXpGain(1, 2),
      total: 2,
    },
  ];
  const res = await handler(post(body(["a", "d"])));
  const json = await res.json();
  assertEquals(json.xpGain, computeXpGain(2, 2) - computeXpGain(1, 2));
  assertEquals((db.rpcCalls[0].args._expected as Row).completion_xp, computeXpGain(1, 2));
});

Deno.test("a perfect lesson below full hearts earns one heart", async () => {
  const { handler, db } = setup();
  db.tables.user_progress = [
    {
      user_id: USER,
      streak: 0,
      longest_streak: 0,
      last_active_date: null,
      hearts: 3,
      hearts_refill_at: null,
      streak_freezes: 0,
      updated_at: "t0",
    },
  ];
  const json = await (await handler(post(body(["a", "d"])))).json();
  assertEquals(json.heartsBonus, "perfect");
  assertEquals(json.progress.hearts, 4);
  assertEquals((db.rpcCalls[0].args._expected as Row).p_updated_at, "t0");
});

Deno.test("a failed progress read is a retryable 503 and nothing is written", async () => {
  const { db, handler } = setup();
  db.failReads.add("user_progress");
  const res = await handler(post(body(["a", "d"])));
  assertEquals(res.status, 503);
  assertEquals(db.rpcCalls.length, 0);
  assertEquals(db.upserts.length, 0);
});

Deno.test("a stale snapshot (transaction not applied) is a retryable 503", async () => {
  const { db, handler } = setup();
  db.rpcResult = { data: { status: "conflict" }, error: null };
  const res = await handler(post(body(["a", "d"])));
  assertEquals(res.status, 503);
  assertEquals(db.upserts.length, 0);
});

Deno.test(
  "after a save, a failed unlock read skips achievements instead of rewriting them",
  async () => {
    const { db, handler } = setup();
    db.failReads.add("user_achievements");
    const res = await handler(post(body(["a", "d"])));
    assertEquals(res.status, 200);
    assertEquals((await res.json()).newlyUnlocked, []);
    assertEquals(db.upserts.length, 0);
  },
);

Deno.test(
  "the promotion count is the larger of the stored counter and the saved promotion events",
  async () => {
    const { db, handler } = setup();
    db.tables.achievements = [
      {
        id: "league_promote_3",
        category: "league",
        threshold: 3,
      },
    ];
    db.tables.user_achievements = [];
    db.tables.friend_activity_events = [1, 2, 3].map((i) => ({
      id: i,
      user_id: USER,
      event_type: "league_promotion",
    }));
    const json = await (await handler(post(body(["a", "d"])))).json();
    assertEquals(json.newlyUnlocked, ["league_promote_3"]);
    const row = db.upserts[0].rows[0];
    assertEquals(row.progress, 3);
  },
);

Deno.test(
  "a friend passed on the leaderboard gets an overtake push; a push failure never fails the save",
  async () => {
    const { db, handler, pushes } = setup();
    db.tables.friendships = [
      {
        user_id: USER,
        friend_id: "friend-1",
        status: "accepted",
      },
    ];
    db.tables.language_progress = [
      {
        user_id: "friend-1",
        language: "fr",
        xp: 1,
      },
    ];
    const res = await handler(post(body(["a", "d"])));
    assertEquals(res.status, 200);
    assertEquals(pushes, ["friend-1"]);
    assert(db.rpcCalls.length === 1);

    const failing = setup({ pushFails: true });
    failing.db.tables.friendships = db.tables.friendships;
    failing.db.tables.language_progress = db.tables.language_progress;
    const saved = await failing.handler(post(body(["a", "d"])));
    assertEquals(saved.status, 200);
    assertEquals(failing.pushes, ["friend-1"]);
  },
);

Deno.test(
  "the lesson-count achievements count every completion, past the 1000-row API cap",
  async () => {
    const { db, handler } = setup();
    db.tables.achievements = [{ id: "lessons_1500", category: "lessons", threshold: 1500 }];
    db.tables.user_achievements = [];
    // 1499 earlier completions (other lessons, all courses) plus the one this request saves = 1500.
    db.tables.lesson_completions = Array.from({ length: 1499 }, (_, i) => ({
      id: i,
      user_id: USER,
      lesson_id: "old" + i,
      language: i % 2 ? "fr" : "es",
      correct: 1,
      total: 1,
    }));
    const json = await (await handler(post(body(["a", "d"])))).json();
    assertEquals(json.newlyUnlocked, ["lessons_1500"]);
    assertEquals(db.upserts[0].rows[0].progress, 1500);
  },
);

Deno.test("a stored promotion counter larger than the saved events is kept", async () => {
  const { db, handler } = setup();
  db.tables.achievements = [
    {
      id: "league_promote_3",
      category: "league",
      threshold: 3,
    },
  ];
  db.tables.user_achievements = [
    { user_id: USER, achievement_id: "league_promote_3", progress: 5 },
  ];
  db.tables.friend_activity_events = [
    {
      id: 1,
      user_id: USER,
      event_type: "league_promotion",
    },
  ];
  await handler(post(body(["a", "d"])));
  assertEquals(db.upserts[0].rows[0].progress, 5);
});

Deno.test("hearts refill against the injected clock, not the machine clock", async () => {
  const { db, handler } = setup();
  // Due one minute before the handler's 'now'; a real clock in 2026-10 or later would also see it due, so
  // also check the not-yet-due case one minute after.
  db.tables.user_progress = [
    {
      user_id: USER,
      streak: 0,
      longest_streak: 0,
      last_active_date: null,
      hearts: 0,
      hearts_refill_at: new Date(NOW.getTime() - 60_000).toISOString(),
      streak_freezes: 0,
      updated_at: "t0",
    },
  ];
  // One heart per 30 minutes: the heart that came due is added, and the next one is a full interval after it.
  const due = (await (await handler(post(body(["a", "c"])))).json()).progress;
  assertEquals(due.hearts, 1);
  assertEquals(due.heartsRefillAt, NOW.getTime() - 60_000 + 30 * 60_000);

  const later = setup();
  later.db.tables.user_progress = [
    {
      user_id: USER,
      streak: 0,
      longest_streak: 0,
      last_active_date: null,
      hearts: 0,
      hearts_refill_at: new Date(NOW.getTime() + 60_000).toISOString(),
      streak_freezes: 0,
      updated_at: "t0",
    },
  ];
  assertEquals((await (await later.handler(post(body(["a", "c"])))).json()).progress.hearts, 0);
});

Deno.test(
  "a translate answer outside the curated list asks for AI consent, and without it counts as missed",
  async () => {
    const { db, handler, consentReads } = setup({ consent: false });
    db.lesson = {
      id: "u1l1",
      course: "fr",
      units: { level_id: "A2" },
      questions: [
        QUESTIONS[0],
        {
          id: "q2",
          type: "translate",
          prompt: "p2",
          choices: null,
          bank: ["the cat"],
          answer_index: null,
          answer_text: "the cat",
        },
      ],
    };
    const res = await handler(post(body(["a", "a feline"])));
    assertEquals(res.status, 200);
    assertEquals(consentReads, [USER]);
    assertEquals(db.rpcCalls[0].args._missed_question_ids, ["q2"]);
  },
);

Deno.test(
  "a goal variant's answer is graded correct when the client names that goal, and nothing else is",
  async () => {
    // The learner saw the travel version of q2 ("e"/"f", right answer "f"); the client names it with the answer.
    // A second goal's version ("g"/"h", right answer "h") exists too and is not right for a travel learner.
    const variantQ2 = {
      ...QUESTIONS[1],
      goal_variants: [
        { goal: "travel", choices: ["e", "f"], answer_index: 1 },
        { goal: "work", choices: ["g", "h"], answer_index: 1 },
      ],
    };
    const run = async (
      answers: { questionId: string; answer: string; variantGoal?: string | null }[],
    ) => {
      const t = setup();
      t.db.lesson = {
        id: "u1l1",
        course: "fr",
        units: { level_id: "A2" },
        questions: [QUESTIONS[0], variantQ2],
      };
      const res = await t.handler(post({ ...body(["a", "c"]), answers }));
      assertEquals(res.status, 200);
      return t.db.rpcCalls[0].args._missed_question_ids;
    };
    const q1 = { questionId: "q1", answer: "a" };
    // Right for the version shown.
    assertEquals(await run([q1, { questionId: "q2", answer: "f", variantGoal: "travel" }]), []);
    // The base answer stays right while a variant is shown.
    assertEquals(await run([q1, { questionId: "q2", answer: "d", variantGoal: "travel" }]), []);
    // The shown version's WRONG choice is a miss.
    assertEquals(await run([q1, { questionId: "q2", answer: "e", variantGoal: "travel" }]), ["q2"]);
    // Another goal's right answer is a miss.
    assertEquals(await run([q1, { questionId: "q2", answer: "h", variantGoal: "travel" }]), ["q2"]);
    // No goal sent (an older build): only the base counts, so the variant's answer is a miss.
    assertEquals(await run([q1, { questionId: "q2", answer: "f" }]), ["q2"]);
    assertEquals(await run([q1, { questionId: "q2", answer: "f", variantGoal: null }]), ["q2"]);
  },
);

Deno.test("only friends actually passed get an overtake push", async () => {
  const { db, handler, pushes } = setup();
  const xp = computeXpGain(2, 2);
  db.tables.friendships = ["ahead", "passed", "behind"].map((f) => ({
    user_id: USER,
    friend_id: f,
    status: "accepted",
  }));
  db.tables.language_progress = [
    { user_id: "ahead", language: "fr", xp: xp + 1 },
    { user_id: "passed", language: "fr", xp: 1 },
    { user_id: "behind", language: "fr", xp: 0 },
  ];
  await handler(post(body(["a", "d"])));
  assertEquals(pushes, ["passed"]);
});

// ---- the notification gate (database switch notification_gate_settings.enabled) ----

/** A friend passed on the leaderboard; the gate's admit answers with `decision`. Returns what the gate was asked and sent. */
async function overtakeWithGate(
  switchRow: Row[] | null,
  decision: "send" | "defer" | "drop" | "throws",
) {
  const { db, handler, pushes } = setup();
  db.tables.friendships = [{ user_id: USER, friend_id: "passed", status: "accepted" }];
  db.tables.language_progress = [{ user_id: "passed", language: "fr", xp: 1 }];
  if (switchRow) db.tables.notification_gate_settings = switchRow;
  const asked: Record<string, unknown>[] = [];
  const realRpc = db.rpc.bind(db);
  db.rpc = (name: string, args: Record<string, unknown>) => {
    if (name !== "notification_reserve") return realRpc(name, args);
    asked.push(args);
    if (decision === "throws") return Promise.resolve({ data: null, error: { message: "boom" } });
    return Promise.resolve({
      data: [
        {
          decision,
          not_before: decision === "defer" ? "2026-12-03T07:00:00Z" : null,
          reason: decision === "drop" ? "cap" : null,
        },
      ],
      error: null,
    });
  };
  await handler(post(body(["a", "d"])));
  return { asked, pushes };
}

Deno.test("overtake, switch row absent or off: the old call, the gate is never asked", async () => {
  for (const row of [null, [{ singleton: true, enabled: false }]]) {
    const { asked, pushes } = await overtakeWithGate(row, "drop");
    assertEquals(asked, []);
    assertEquals(pushes, ["passed"]);
  }
});

Deno.test(
  "overtake, switch on: the friend's own gate decides (send sends; drop, defer and a broken gate send nothing)",
  async () => {
    const on = [{ singleton: true, enabled: true }];
    const sent = await overtakeWithGate(on, "send");
    assertEquals(sent.pushes, ["passed"]);
    assertEquals(sent.asked.length, 1);
    assertEquals(sent.asked[0]._user, "passed");
    assertEquals(sent.asked[0]._type, "overtake");
    for (const decision of ["drop", "defer", "throws"] as const) {
      const r = await overtakeWithGate(on, decision);
      assertEquals(r.pushes, [], decision);
      assertEquals(r.asked.length, 1, decision);
    }
  },
);

Deno.test("the hourly ceiling is 60", () => {
  assertEquals(HOURLY_COMPLETION_LIMIT, 60);
});

Deno.test("completionInstantMs clamps a claim into [session start, now]", () => {
  const issued = Date.parse("2026-10-17T10:00:00Z");
  const now = Date.parse("2026-10-17T12:00:00Z");
  assertEquals(
    completionInstantMs("2026-10-17T11:00:00Z", issued, now),
    Date.parse("2026-10-17T11:00:00Z"),
  );
  assertEquals(completionInstantMs("2026-10-01T00:00:00Z", issued, now), issued);
  assertEquals(completionInstantMs("2026-12-01T00:00:00Z", issued, now), now);
  assertEquals(completionInstantMs(undefined, issued, now), now);
  assertEquals(completionInstantMs("garbage", issued, now), now);
  assertEquals(completionInstantMs("2026-10-17T11:00:00Z", null, now), now);
});

// ---- Hearts settled on the server (settle_lesson_hearts) ----

Deno.test(
  "the lesson's hearts are settled once per session from the server's own grading",
  async () => {
    const { handler, db } = setup({ heartsMode: "on" });
    db.settleResult = {
      data: [{ hearts: 4, hearts_refill_at: null, charged: 1, settled_now: true }],
      error: null,
    };
    const json = await (await handler(post(body(["a", "c"])))).json(); // q2 missed
    assertEquals(db.settleCalls.length, 1);
    const args = db.settleCalls[0];
    assertEquals(args._misses, 1);
    assertEquals(args._enforce, true);
    assertEquals(args._pro, false);
    assertEquals(args._user_id, USER);
    // The token is never stored, only its SHA-256 (of "tok").
    assertEquals(
      args._token_hash,
      "1a7674eb4ee78df7e1ac439a93c3fa8e3c945784d4dec9fd8e3011738b2f1d62",
    );
    // Counted from the signed session start, not from the client.
    assertEquals(args._since, new Date(NOW.getTime() - 60 * 60 * 1000).toISOString());
    assertEquals(json.progress.hearts, 4);
  },
);

Deno.test(
  "misses are counted by the server's grading, not by anything the client says",
  async () => {
    const { handler, db } = setup({ heartsMode: "on" });
    await handler(post(body(["b", "c"]))); // both wrong
    assertEquals(db.settleCalls[0]._misses, 2);
  },
);

Deno.test("hearts are enforced by default: the settlement charges", async () => {
  const { handler, db } = setup();
  await handler(post(body(["b", "c"])));
  assertEquals(db.settleCalls[0]._enforce, true);
});

Deno.test("SERVER_HEARTS=shadow settles without charging", async () => {
  const { handler, db } = setup({ heartsMode: "shadow" });
  await handler(post(body(["b", "c"])));
  assertEquals(db.settleCalls[0]._enforce, false);
});

Deno.test("SERVER_HEARTS=off skips the settlement entirely", async () => {
  const { handler, db } = setup({ heartsMode: "off" });
  await handler(post(body(["b", "c"])));
  assertEquals(db.settleCalls.length, 0);
});

Deno.test("Pro learners are settled as unlimited", async () => {
  const { handler, db } = setup({ heartsMode: "on", pro: true });
  await handler(post(body(["b", "c"])));
  assertEquals(db.settleCalls[0]._pro, true);
});

Deno.test("a completion that was not saved settles nothing", async () => {
  const { handler, db } = setup({ heartsMode: "on" });
  db.rpcResult = { data: { status: "conflict" }, error: null };
  const res = await handler(post(body(["b", "c"])));
  assertEquals(res.status, 503);
  assertEquals(db.settleCalls.length, 0);
});

Deno.test(
  "a failed settlement after the save is a 503 so the retry settles (never free misses)",
  async () => {
    const { handler, db } = setup({ heartsMode: "on" });
    db.settleResult = { data: null, error: { message: "down" } };
    db.tables.user_progress = [
      {
        user_id: USER,
        streak: 0,
        longest_streak: 0,
        last_active_date: null,
        hearts: 3,
        hearts_refill_at: null,
        streak_freezes: 0,
        updated_at: "t0",
      },
    ];
    const res = await handler(post(body(["b", "c"])));
    assertEquals(res.status, 503);
    // The lesson itself is saved and redeemed; the retry settles with the original misses (2), whatever it carries.
    assertEquals(db.rpcCalls.length, 1);
    db.settleResult = null;
    const retry = await handler(post(body(["a", "d"]))); // would be 0 misses if it were graded again
    assertEquals(retry.status, 200);
    assertEquals(db.rpcCalls.length, 1); // nothing saved again
    assertEquals(db.settleCalls.at(-1)!._misses, 2);
  },
);

Deno.test(
  "a saved lesson sends its time and each answer's result INSIDE the completion's transaction, not as later calls",
  async () => {
    const { db, handler } = setup({ sessionAgeMs: 120_000 });
    const res = await handler(post(body(["a", "d"])));
    assertEquals(res.status, 200);
    const missed = (db.rpcCalls[0].args._missed_question_ids as string[]).length;
    // The profile rides in _next (apply_lesson_completion books it with the lesson) ...
    assertEquals((db.rpcCalls[0].args._next as { profile: unknown }).profile, {
      lesson_seconds: 120,
      skills: [{ skill: "vocabulary", right: 2 - missed, total: 2 }],
    });
    // ... and nothing calls add_learning_seconds / add_skill_results afterwards (that would book it twice).
    assertEquals(db.profileCalls, []);
  },
);

Deno.test("a rejected completion records no profile data", async () => {
  const { db, handler } = setup({ tokenOk: false });
  const res = await handler(post(body(["a", "d"])));
  assertEquals(res.status, 403);
  assertEquals(db.profileCalls.length, 0);
});

Deno.test(
  "a live completion is checked against the 3 hour session window, a queued one against the offline window",
  async () => {
    const live = setup({});
    assertEquals((await live.handler(post(body(["a", "d"])))).status, 200);
    assertEquals(live.ageLimits, [3 * 60 * 60 * 1000]);

    const queued = setup({});
    const res = await queued.handler(
      post({ ...body(["a", "d"]), completedAt: "2026-10-17T10:00:00.000Z" }),
    );
    assertEquals(res.status, 200);
    assertEquals(queued.ageLimits, [48 * 60 * 60 * 1000]);
  },
);

Deno.test(
  "a lesson finished offline the evening before and synced the next morning keeps its own day",
  async () => {
    // Session opened 19:50 on the 17th, finished 20:05, synced 09:00 on the 18th: 13 hours later, past the live window.
    const now = new Date("2026-10-18T09:00:00Z");
    const { db, handler } = setup({ now, sessionAgeMs: 13 * 60 * 60 * 1000 + 10 * 60_000 });
    const res = await handler(
      post({ ...body(["a", "d"]), completedAt: "2026-10-17T20:05:00.000Z" }),
    );
    assertEquals(res.status, 200);
    assertEquals(db.rpcCalls[0].args._today, "2026-10-17");
  },
);

// ---- Single-use lesson sessions (lesson_session_redemptions) and retryable read errors ----

const HASH_TOK = "1a7674eb4ee78df7e1ac439a93c3fa8e3c945784d4dec9fd8e3011738b2f1d62"; // sha256("tok")

/** A deps set whose pieces a test can override, over a given fake database. */
function depsOver(db: FakeDb, over: Partial<CompleteLessonDeps>): CompleteLessonDeps {
  return {
    authenticate: () => Promise.resolve({ userId: USER, userClient: db.client() }),
    admin: () => db.client(),
    translateQuotaCheck: () => () => Promise.resolve(true),
    hasAiConsent: () => Promise.resolve(true),
    verifySessionToken: () => true,
    sessionIssuedAt: () => NOW.getTime() - 3_600_000,
    sendPush: () => Promise.resolve({ sent: 0, skipped: null }),
    consumeCompletionSlot: () => Promise.resolve(true),
    releaseCompletionSlot: () => Promise.resolve(),
    heartsMode: () => "on",
    heartsUnlimited: () => Promise.resolve(false),
    now: () => NOW,
    ...over,
  };
}

Deno.test("a reused token returns the stored result and grants nothing new", async () => {
  const { db, handler } = setup();
  const first = await (await handler(post(body(["a", "d"])))).json();
  assert(first.xpGain > 0);
  assertEquals(db.rpcCalls.length, 1);
  const completionsBefore = JSON.stringify(db.tables.lesson_completions);
  const res = await handler(post(body(["b", "c"]))); // different (worse) answers: never re-graded
  assertEquals(res.status, 200);
  assertEquals(await res.json(), first);
  assertEquals(db.rpcCalls.length, 1); // no second save: no XP, streak, quest or completion effect
  assertEquals(JSON.stringify(db.tables.lesson_completions), completionsBefore);
  assertEquals(db.tables.lesson_session_redemptions!.length, 1);
  assertEquals(db.tables.lesson_session_redemptions![0].token_hash, HASH_TOK);
});

Deno.test("a repeat past the token window still gets the stored result", async () => {
  const live = setup();
  await live.handler(post(body(["a", "d"])));
  const late = setup({ tokenOk: false });
  late.db.tables.lesson_session_redemptions = live.db.tables.lesson_session_redemptions;
  assertEquals((await late.handler(post(body(["a", "d"])))).status, 200);
});

Deno.test("a token redeemed by another account is not an answer to this request", async () => {
  const { db, handler } = setup({ tokenOk: false });
  db.tables.lesson_session_redemptions = [
    {
      token_hash: HASH_TOK,
      user_id: "someone-else",
      lesson_id: "u1l1",
      course: "fr",
      result: {},
      misses: 0,
      settle_since: "x",
    },
  ];
  assertEquals((await handler(post(body(["a", "d"])))).status, 403);
});

Deno.test("a retry with fewer misses still settles the ORIGINAL misses", async () => {
  const { db, handler } = setup({ heartsMode: "on" });
  db.settleResult = { data: null, error: { message: "down" } }; // first attempt: saved, settlement failed
  assertEquals((await handler(post(body(["b", "c"])))).status, 503); // 2 misses
  db.settleResult = null;
  const retry = await handler(post(body(["a", "d"]))); // the retry claims 0 misses
  assertEquals(retry.status, 200);
  assertEquals(db.settleCalls.at(-1)!._misses, 2);
  assertEquals(
    db.settleCalls.at(-1)!._since,
    db.tables.lesson_session_redemptions![0].settle_since,
  );
  assertEquals(db.rpcCalls.length, 1); // never saved twice
});

Deno.test(
  "a retry after a completed settlement settles the same token with the same misses (idempotent, no second charge)",
  async () => {
    const { db, handler } = setup({ heartsMode: "on" });
    await handler(post(body(["b", "c"])));
    await handler(post(body(["a", "d"])));
    assertEquals(db.settleCalls.length, 2);
    assertEquals(db.settleCalls[0]._token_hash, db.settleCalls[1]._token_hash);
    assertEquals(db.settleCalls[1]._misses, 2);
  },
);

Deno.test("a retry returns the settled hearts, not the stale ones", async () => {
  const { db, handler } = setup({ heartsMode: "on" });
  await handler(post(body(["b", "c"])));
  db.settleResult = {
    data: [{ hearts: 2, hearts_refill_at: null, charged: 0, settled_now: false }],
    error: null,
  };
  const json = await (await handler(post(body(["b", "c"])))).json();
  assertEquals(json.progress.hearts, 2);
});

Deno.test(
  "a second claim for the same token (the winner already stored it) gives the slot back and answers the winner's result",
  async () => {
    const { db, handler, slots } = setup();
    // The early lookup misses, the transaction then finds the winner's row.
    db.rpcResult = {
      data: {
        status: "redeemed",
        result: {
          xpGain: 7,
          correct: 2,
          newlyUnlocked: [],
          heartsBonus: null,
          progress: { hearts: 5, heartsRefillAt: null },
        },
        misses: 0,
        settle_since: NOW.toISOString(),
      },
      error: null,
    };
    const res = await handler(post(body(["a", "d"])));
    assertEquals(res.status, 200);
    assertEquals((await res.json()).xpGain, 7);
    assertEquals(slots.length, 0);
  },
);

Deno.test(
  "the final result (achievements, settled hearts) replaces the stored first copy",
  async () => {
    const { db, handler } = setup();
    const json = await (await handler(post(body(["a", "d"])))).json();
    assertEquals(db.finalizeCalls.length, 1);
    assertEquals(db.finalizeCalls[0]._result, json);
    assertEquals(db.finalizeCalls[0]._token_hash, HASH_TOK);
  },
);

Deno.test("each read error is a retryable 503, never a 4xx, and nothing is written", async () => {
  const reads: [string, string][] = [
    ["lessons", "findLesson (was a permanent 409 lesson-version-mismatch)"],
    ["user_progress", "progress"],
    ["language_progress", "language progress"],
    ["lesson_completions", "existing completion"],
    ["learner_time_zones", "time zone"],
    ["activity_days", "activity day"],
    ["lesson_session_redemptions", "redemption lookup"],
  ];
  for (const [table, what] of reads) {
    const { db, handler } = setup();
    db.failReads.add(table);
    const res = await handler(post(body(["a", "d"])));
    assertEquals(res.status, 503, what);
    assertEquals(db.rpcCalls.length, 0, what);
  }
});

Deno.test(
  "an unreadable AI consent is a 503, not a guessed 'no consent' that saves a wrong verdict",
  async () => {
    const { db } = setup();
    db.lesson = {
      ...db.lesson!,
      questions: [
        {
          id: "q1",
          type: "translate",
          prompt: "p",
          choices: null,
          bank: ["bonjour"],
          answer_index: null,
          answer_text: null,
        },
        QUESTIONS[1],
      ],
    };
    const { AiConsentReadError } = await import("../_shared/ai-consent.ts");
    const handler = createCompleteLessonHandler(
      depsOver(db, { hasAiConsent: () => Promise.reject(new AiConsentReadError("down")) }),
    );
    const res = await handler(post(body(["salut", "d"])));
    assertEquals(res.status, 503);
    assertEquals(db.rpcCalls.length, 0);
  },
);

/** Captures console.error JSON lines for the duration of fn. */
async function captureErrors(fn: () => Promise<void>): Promise<string[]> {
  const lines: string[] = [];
  const original = console.error;
  console.error = (...a: unknown[]) => {
    lines.push(String(a[0]));
  };
  try {
    await fn();
  } finally {
    console.error = original;
  }
  return lines;
}

Deno.test(
  "Pro unknown never fails a saved completion: a stored 'not Pro' is used at any age",
  async () => {
    const { db } = setup();
    const handler = createCompleteLessonHandler(
      depsOver(db, {
        heartsUnlimited: () => Promise.resolve(null),
        heartsProCached: () => Promise.resolve(false),
      }),
    );
    const res = await handler(post(body(["b", "c"])));
    assertEquals(res.status, 200);
    assertEquals(db.settleCalls.length, 1);
    assertEquals(db.settleCalls[0]._pro, false);
    assertEquals(db.settleCalls[0]._enforce, true); // a stored "not Pro" settles as usual
    assertEquals(db.settleCalls[0]._misses, 2);
  },
);

Deno.test(
  "Pro unknown with a stale stored 'Pro' is a SHADOW settlement: a lapsed subscriber is not refilled",
  async () => {
    const { db } = setup();
    const handler = createCompleteLessonHandler(
      depsOver(db, {
        heartsUnlimited: () => Promise.resolve(null),
        heartsProCached: () => Promise.resolve(true),
      }),
    );
    const lines = await captureErrors(async () => {
      assertEquals((await handler(post(body(["b", "c"])))).status, 200);
    });
    assertEquals(db.settleCalls.length, 1);
    assertEquals(db.settleCalls[0]._pro, false);
    assertEquals(db.settleCalls[0]._enforce, false);
    assert(lines.some((l) => l.includes("hearts_settlement_shadow_stale_pro")));
    assertEquals(
      db.opsEvents.map((e) => e.event),
      ["hearts_settlement_shadow_stale_pro"],
    );
    assertEquals(db.opsEvents[0].source, "edge:complete-lesson");
    assertEquals(db.opsEvents[0].user_id, USER);
  },
);

Deno.test(
  "Pro unknown with no stored answer at all is a SHADOW settlement: charges nothing, never _pro=true",
  async () => {
    const { db } = setup();
    const handler = createCompleteLessonHandler(
      depsOver(db, {
        heartsUnlimited: () => Promise.resolve(null),
        heartsProCached: () => Promise.resolve(null),
      }),
    );
    const lines = await captureErrors(async () => {
      const res = await handler(post(body(["b", "c"])));
      assertEquals(res.status, 200);
    });
    assertEquals(db.settleCalls.length, 1);
    assertEquals(db.settleCalls[0]._pro, false);
    assertEquals(db.settleCalls[0]._enforce, false);
    assert(lines.some((l) => l.includes("hearts_settlement_shadow_pro_unknown")));
    assertEquals(
      db.opsEvents.map((e) => e.event),
      ["hearts_settlement_shadow_pro_unknown"],
    );
  },
);

Deno.test(
  "a failed settlement is recorded as an ops event with a code, not free text",
  async () => {
    const { handler, db } = setup({ heartsMode: "on" });
    db.settleResult = { data: null, error: { message: "secret detail from the database" } };
    await captureErrors(async () => {
      assertEquals((await handler(post(body(["b", "c"])))).status, 503);
    });
    assertEquals(db.opsEvents.length, 1);
    assertEquals(db.opsEvents[0].event, "hearts_settlement_failed");
    assertEquals(db.opsEvents[0].detail, { reason: "rpc" });
    assert(!JSON.stringify(db.opsEvents).includes("secret detail"));
  },
);

for (const mode of ["error", "throw", "hang"] as const) {
  Deno.test(
    `a recording failure (${mode}) never changes the failed-settlement answer`,
    async () => {
      const { handler, db } = setup({ heartsMode: "on" });
      db.settleResult = { data: null, error: { message: "down" } };
      db.opsEventsMode = mode;
      await captureErrors(async () => {
        assertEquals((await handler(post(body(["b", "c"])))).status, 503);
      });
    },
  );
}

Deno.test(
  "Pro unknown with no cache dependency at all is also a shadow settlement, never a 503",
  async () => {
    const { db } = setup();
    const handler = createCompleteLessonHandler(
      depsOver(db, { heartsUnlimited: () => Promise.resolve(null) }),
    );
    assertEquals((await handler(post(body(["b", "c"])))).status, 200);
    assertEquals(db.settleCalls[0]._pro, false);
    assertEquals(db.settleCalls[0]._enforce, false);
  },
);

Deno.test(
  "a settlement whose database call fails is still a retryable 503 on the native path",
  async () => {
    const { db, handler } = setup();
    db.settleResult = { data: null, error: { message: "down" } };
    assertEquals((await handler(post(body(["b", "c"])))).status, 503);
  },
);

Deno.test(
  "a replay returns the CURRENT progress, not the first completion's snapshot",
  async () => {
    const { db, handler } = setup();
    const first = await (await handler(post(body(["a", "d"])))).json();
    // Later the learner earned more XP and lost a heart elsewhere.
    db.tables.user_progress = [
      {
        user_id: USER,
        streak: 9,
        longest_streak: 12,
        last_active_date: "2026-10-20",
        hearts: 2,
        hearts_refill_at: "2026-10-20T10:00:00.000Z",
        streak_freezes: 1,
      },
    ];
    db.tables.language_progress = [
      { user_id: USER, language: "fr", xp: 4321, league_tier: "gold" },
    ];
    const again = await (await handler(post(body(["b", "c"])))).json();
    assertEquals(again.xpGain, first.xpGain); // the reward itself is the original's
    assertEquals(again.progress.xp, 4321);
    assertEquals(again.progress.leagueTier, "gold");
    assertEquals(again.progress.streak, 9);
    assertEquals(again.progress.longestStreak, 12);
    assertEquals(again.progress.lastActiveDate, "2026-10-20");
    assertEquals(again.progress.hearts, 2);
    assertEquals(again.progress.heartsRefillAt, Date.parse("2026-10-20T10:00:00.000Z"));
    assertEquals(again.progress.streakFreezes, 1);
  },
);

Deno.test("a replay whose progress read fails keeps the stored copy", async () => {
  const { db, handler } = setup();
  const first = await (await handler(post(body(["a", "d"])))).json();
  db.failReads.add("user_progress");
  db.failReads.add("language_progress");
  const again = await (await handler(post(body(["a", "d"])))).json();
  assertEquals(again.progress.xp, first.progress.xp);
  assertEquals(again.progress.streak, first.progress.streak);
});

Deno.test(
  "a missing apply_lesson_completion_once is a retryable 503, never a save through apply_lesson_completion",
  async () => {
    // The older transaction claims no token, so saving through it would let the token be spent again.
    const { db, handler } = setup();
    db.onceMissing = true;
    assertEquals((await handler(post(body(["a", "d"])))).status, 503);
    assertEquals(
      db.rpcCalls.map((c) => c.name),
      ["apply_lesson_completion_once"],
    );
  },
);

Deno.test("any other save error is a retryable 503 too", async () => {
  const { db, handler } = setup();
  db.rpcResult = { data: null, error: { code: "40001", message: "serialization" } };
  assertEquals((await handler(post(body(["a", "d"])))).status, 503);
  assertEquals(
    db.rpcCalls.map((c) => c.name),
    ["apply_lesson_completion_once"],
  );
});

Deno.test(
  "a missing redemption table on the early lookup is a 503 and nothing is saved, never 'not redeemed'",
  async () => {
    const { db, handler } = setup();
    db.missingTables.add("lesson_session_redemptions");
    assertEquals((await handler(post(body(["a", "d"])))).status, 503);
    assertEquals(db.rpcCalls.length, 0);
  },
);

Deno.test(
  "a token that belongs to another completion is a non-retryable 403, and the slot goes back",
  async () => {
    const { db, handler, slots } = setup();
    db.rpcResult = {
      data: null,
      error: { message: "lesson session token belongs to a different completion" },
    };
    const res = await handler(post(body(["a", "d"])));
    assertEquals(res.status, 403);
    assertEquals((await res.json()).error, "Invalid or expired lesson session");
    assertEquals(slots.length, 0);
  },
);

Deno.test(
  "a finalize that returns an error is logged (the stored first copy stands) and the lesson still succeeds",
  async () => {
    const { db, handler } = setup();
    db.finalizeError = { message: "boom" };
    const lines = await captureErrors(async () => {
      assertEquals((await handler(post(body(["a", "d"])))).status, 200);
    });
    assert(lines.some((l) => l.includes("lesson_result_finalize_failed")));
    assertEquals(
      db.opsEvents.map((e) => e.event),
      ["lesson_result_finalize_failed"],
    );
  },
);

Deno.test(
  "a finalize against a missing function is logged like any other finalize error",
  async () => {
    const { db, handler } = setup();
    db.finalizeError = { code: "PGRST202", message: "not found" };
    const lines = await captureErrors(async () => {
      assertEquals((await handler(post(body(["a", "d"])))).status, 200);
    });
    assert(lines.some((l) => l.includes("lesson_result_finalize_failed")));
    assertEquals(db.opsEvents.length, 1);
  },
);

// Content changeover: the lesson-mix pass appended extra questions (ids lx1/sx1/tx1) to the seeded lessons. Both the
// bundle that has them and the bundle that does not must complete, against a database that has them or does not.
const EXTRA_QUESTION = {
  id: "lx1",
  type: "mc",
  prompt: "listen",
  choices: ["x", "y"],
  bank: null,
  answer_index: 0,
  answer_text: null,
};
const withExtra = (extra: string[] = ["lx1"]) => [
  ...QUESTIONS,
  ...extra.map((id) => ({ ...EXTRA_QUESTION, id })),
];
const answersFor = (pairs: [string, string][]) => ({
  lessonId: "u1l1",
  total: pairs.length,
  answers: pairs.map(([questionId, answer]) => ({ questionId, answer })),
  course: "fr",
  sessionToken: "tok",
});
const BASE: [string, string][] = [
  ["q1", "a"],
  ["q2", "d"],
];

Deno.test("old bundle against the reseeded lesson: accepted, paid on the base count", async () => {
  const { db, handler } = setup();
  db.lesson!.questions = withExtra();
  const res = await handler(post(answersFor(BASE)));
  assertEquals(res.status, 200);
  assertEquals((await res.json()).xpGain, computeXpGain(2, 2));
  assertEquals(db.lastNext?.total, 2);
});

Deno.test("new bundle against the reseeded lesson: accepted, paid on the full count", async () => {
  const { db, handler } = setup();
  db.lesson!.questions = withExtra();
  const res = await handler(post(answersFor([...BASE, ["lx1", "x"]])));
  assertEquals(res.status, 200);
  assertEquals((await res.json()).xpGain, computeXpGain(3, 3));
  assertEquals(db.lastNext?.total, 3);
});

Deno.test(
  "new bundle before the reseed: accepted, the unknown extra is neither graded nor paid",
  async () => {
    const { db, handler } = setup();
    const res = await handler(post(answersFor([...BASE, ["lx1", "wrong"]])));
    assertEquals(res.status, 200);
    // Paid as a perfect two-question lesson: the extra did not lower it (not graded) nor raise it (not counted).
    assertEquals((await res.json()).xpGain, computeXpGain(2, 2));
    assertEquals(db.lastNext?.total, 2);
  },
);

Deno.test("forged extra ids earn nothing on a lesson that has none", async () => {
  const { db, handler } = setup();
  const res = await handler(post(answersFor([...BASE, ["lx1", "x"], ["sx1", "x"], ["tx1", "x"]])));
  assertEquals(res.status, 200);
  assertEquals((await res.json()).xpGain, computeXpGain(2, 2));
  assertEquals(db.lastNext?.total, 2);
});

Deno.test("a submission missing a real question is a 409, with or without extras", async () => {
  const cases: [string, string][][] = [
    [["q1", "a"]],
    [
      ["q1", "a"],
      ["lx1", "x"],
    ],
    [
      ["q2", "d"],
      ["lx1", "x"],
    ],
  ];
  for (const pairs of cases) {
    const { db, handler } = setup();
    db.lesson!.questions = withExtra();
    const res = await handler(post(answersFor(pairs)));
    assertEquals(res.status, 409);
    assertEquals((await res.json()).error, "lesson-version-mismatch");
    assertEquals(db.rpcCalls.length, 0);
  }
});

Deno.test("an id that is neither in the lesson nor exactly an extra id is a 409", async () => {
  const { db, handler } = setup();
  const res = await handler(post(answersFor([...BASE, ["lx2", "x"]])));
  assertEquals(res.status, 409);
  assertEquals(db.rpcCalls.length, 0);
});

Deno.test("a base completion moves hearts and streak like any completion", async () => {
  const { db, handler } = setup();
  db.lesson!.questions = withExtra();
  db.tables.user_progress = [
    {
      user_id: USER,
      streak: 3,
      longest_streak: 3,
      last_active_date: "2026-10-16",
      hearts: 3,
      hearts_refill_at: "2026-10-17T12:30:00Z",
      streak_freezes: 0,
    },
  ];
  const res = await handler(post(answersFor(BASE)));
  assertEquals(res.status, 200);
  assertEquals(db.lastNext!.streak, 4);
  // A perfect lesson on the base set earns the perfect-lesson heart.
  assertEquals(db.lastNext!.hearts, 4);
});

// A stored best is a (correct, total) pair and lesson_completions has CHECK (correct <= total): replaying the shorter
// (base) version of a lesson already completed on the full one must keep the pair consistent and must not pay again.
Deno.test(
  "a base replay of a lesson stored on the full version keeps best_correct <= total and pays nothing",
  async () => {
    const { db, handler } = setup();
    db.lesson!.questions = withExtra();
    db.tables.lesson_completions = [
      {
        user_id: USER,
        lesson_id: "u1l1",
        language: "fr",
        correct: 3,
        total: 3,
        xp_earned: computeXpGain(3, 3),
      },
    ];
    const res = await handler(post(answersFor(BASE)));
    assertEquals(res.status, 200);
    assertEquals((await res.json()).xpGain, 0);
    const next = db.lastNext!;
    assert((next.best_correct as number) <= (next.total as number));
    assertEquals(next.total, 3);
    assertEquals(next.best_correct, 3);
  },
);

Deno.test(
  "a perfect base replay of a lesson stored 2 of 3 on the full version cannot farm the perfect bonus",
  async () => {
    const { db, handler } = setup();
    db.lesson!.questions = withExtra();
    db.tables.lesson_completions = [
      {
        user_id: USER,
        lesson_id: "u1l1",
        language: "fr",
        correct: 2,
        total: 3,
        xp_earned: computeXpGain(2, 3),
      },
    ];
    const res = await handler(post(answersFor(BASE)));
    assertEquals(res.status, 200);
    assertEquals((await res.json()).xpGain, 0);
    const next = db.lastNext!;
    assert((next.best_correct as number) <= (next.total as number));
    assertEquals(next.total, 3);
  },
);

Deno.test(
  "a full replay of a lesson stored on the base version raises the pair together",
  async () => {
    const { db, handler } = setup();
    db.lesson!.questions = withExtra();
    db.tables.lesson_completions = [
      {
        user_id: USER,
        lesson_id: "u1l1",
        language: "fr",
        correct: 2,
        total: 2,
        xp_earned: computeXpGain(2, 2),
      },
    ];
    const res = await handler(post(answersFor([...BASE, ["lx1", "x"]])));
    assertEquals(res.status, 200);
    assertEquals((await res.json()).xpGain, computeXpGain(3, 3) - computeXpGain(2, 2));
    const next = db.lastNext!;
    assertEquals([next.best_correct, next.total], [3, 3]);
  },
);
