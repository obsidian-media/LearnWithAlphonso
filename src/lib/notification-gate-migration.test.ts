import { readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, buildFullSchema } from "./__testutils__/full-schema";
import { admit, type AdmitInput } from "./notification-policy";

/**
 * 20261204120000_notification_gate.sql, EXECUTED against the whole migration history in PGlite as seeded users: the gate
 * (every case of tests/fixtures/notification-gate-cases.json, the same file the TypeScript reference runs), the dark
 * switch, the gift and duel enqueueing, the outbox constraints, the drain and the grants.
 */
const STAFF = "00000000-0000-4000-8000-0000000000a1";
const fixture = JSON.parse(
  readFileSync(path.join(process.cwd(), "tests/fixtures/notification-gate-cases.json"), "utf8"),
);
const sqlText = readFileSync(
  path.join(process.cwd(), "supabase/migrations/20261204120000_notification_gate.sql"),
  "utf8",
);

let db: PGlite;
let counter = 0x9500;

beforeAll(async () => {
  db = await buildFullSchema();
  // What the Supabase platform provides and the full-schema stand-ins do not: Vault, and a pg_net that remembers its calls.
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS vault;
    CREATE TABLE vault.decrypted_secrets (name text, decrypted_secret text);
    CREATE TABLE net.calls (id bigserial PRIMARY KEY, url text, headers jsonb, body jsonb);
    CREATE OR REPLACE FUNCTION net.http_post(url text DEFAULT NULL, body jsonb DEFAULT NULL, params jsonb DEFAULT NULL,
      headers jsonb DEFAULT NULL, timeout_milliseconds integer DEFAULT NULL) RETURNS bigint LANGUAGE sql
      AS $$ INSERT INTO net.calls (url, headers, body) VALUES (url, headers, body) RETURNING id $$;
  `);
}, 600_000);
afterAll(async () => {
  await db.close();
});

async function newUser(freezes = 0): Promise<string> {
  const id = `00000000-0000-4000-8000-${(++counter).toString(16).padStart(12, "0")}`;
  await db.query("INSERT INTO auth.users (id, email) VALUES ($1, $2)", [
    id,
    `ng${counter}@example.com`,
  ]);
  await db.query(
    "INSERT INTO public.profiles (id, display_name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING",
    [id, `Gate${counter}`],
  );
  await db.query(
    "INSERT INTO public.user_progress (user_id, streak_freezes) VALUES ($1,$2) ON CONFLICT (user_id) DO UPDATE SET streak_freezes = $2",
    [id, freezes],
  );
  await db.query(
    "INSERT INTO public.language_progress (user_id, language, xp) VALUES ($1,'en',0) ON CONFLICT DO NOTHING",
    [id],
  );
  return id;
}
async function befriend(a: string, b: string) {
  await db.query(
    "INSERT INTO public.friendships (user_id, friend_id, status) VALUES ($1,$2,'accepted'),($2,$1,'accepted')",
    [a, b],
  );
}
const as = <T>(uid: string, fn: () => Promise<T>) => asUser(db, uid, fn);
const asServer = <T>(fn: () => Promise<T>) => asUser(db, "", fn, "service_role");
const setSwitch = (on: boolean) =>
  asServer(() => db.query("SELECT public.set_notification_gate_enabled($1)", [on]));
const outbox = async (user?: string) =>
  (
    await db.query<Record<string, any>>( // eslint-disable-line @typescript-eslint/no-explicit-any
      `SELECT * FROM public.notification_outbox ${user ? "WHERE user_id = $1" : ""} ORDER BY id`,
      user ? [user] : [],
    )
  ).rows;
const restrict = (id: string, kind: "block" | "ban") =>
  asServer(() =>
    db.query("SELECT public.staff_set_restriction($1,'owner',$2,$3,'probe')", [STAFF, id, kind]),
  );

type Decision = { decision: string; not_before: string | null; reason: string | null };
async function admitSql(
  user: string,
  type: string,
  now: string,
  alreadyDeferred = false,
  sender: string | null = null,
): Promise<Decision> {
  return (
    await asServer(() =>
      db.query<Decision>(
        "SELECT decision, to_char(not_before AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS not_before, reason FROM public.notification_admit($1,$2,$3::timestamptz,$4,$5)",
        [user, type, now, alreadyDeferred, sender],
      ),
    )
  ).rows[0]!;
}

type Reserved = Decision & { cap_defer: boolean; log_id: number | null };
const reserve = async (user: string, type: string, now: string): Promise<Reserved> =>
  (
    await asServer(() =>
      db.query<Reserved>(
        "SELECT decision, not_before, reason, cap_defer, log_id FROM public.notification_reserve($1,$2,$3::timestamptz)",
        [user, type, now],
      ),
    )
  ).rows[0]!;
const logRows = async (user: string) =>
  (await db.query("SELECT * FROM public.notification_log WHERE user_id = $1", [user])).rows;
async function admitFull(user: string, type: string, now: string, deferred = false) {
  return (
    await asServer(() =>
      db.query<Decision & { cap_defer: boolean }>(
        "SELECT decision, reason, cap_defer FROM public.notification_admit($1,$2,$3::timestamptz,$4)",
        [user, type, now, deferred],
      ),
    )
  ).rows[0]!;
}

/** Seeds one learner so the gate sees exactly the fixture's inputs, then asks the SQL gate. */
async function admitFixtureCase(input: AdmitInput): Promise<Decision> {
  const u = await newUser();
  await db.query("INSERT INTO public.learner_time_zones (user_id, time_zone) VALUES ($1,$2)", [
    u,
    input.timeZone,
  ]);
  if (input.prefs.friends === false) {
    await db.query("INSERT INTO public.notification_prefs (user_id, friends) VALUES ($1,false)", [
      u,
    ]);
  }
  const local = (
    await db.query<{ d: string }>("SELECT ((($1::timestamptz) AT TIME ZONE $2)::date)::text AS d", [
      input.now,
      input.timeZone,
    ])
  ).rows[0]!.d;
  // sentToday rows today (of_type of this type, the rest of another type), overtakes earlier this week for weekOvertakes.
  const other = input.type === "nudge" ? "gift" : "nudge";
  for (let i = 0; i < input.sentToday; i++) {
    await db.query(
      "INSERT INTO public.notification_log (user_id, type, local_day, sent_at) VALUES ($1,$2,$3::date,$4::timestamptz)",
      [u, i < input.sentTodayOfType ? input.type : other, local, input.now],
    );
  }
  for (let i = 0; i < input.weekOvertakes; i++) {
    await db.query(
      "INSERT INTO public.notification_log (user_id, type, local_day, sent_at) VALUES ($1,'overtake',$2::date - 2,$3::timestamptz - interval '2 days')",
      [u, local, input.now],
    );
  }
  if (input.localPlanned > 0) {
    await db.query(
      "INSERT INTO public.notification_local_plan (user_id, local_day, planned) VALUES ($1,$2::date,$3)",
      [u, local, input.localPlanned],
    );
  }
  return admitSql(u, input.type, input.now, input.alreadyDeferred);
}

function fromFixture(c: { override: Record<string, unknown> }): AdmitInput {
  const o = c.override as Partial<AdmitInput>;
  return {
    ...fixture.defaults,
    ...o,
    prefs: { ...fixture.defaults.prefs, ...(o.prefs ?? {}) },
  } as AdmitInput;
}

// FIRST in the file on purpose: nothing has flipped the switch yet, so this reads what the migration shipped.
describe("the shipped state is dark", () => {
  it("the switch is OFF straight after the whole migration history", async () => {
    const on = await asServer(() =>
      db.query<{ on: boolean }>("SELECT public.notification_gate_enabled() AS on"),
    );
    expect(on.rows[0]!.on).toBe(false);
    expect(
      (
        await db.query<{ enabled: boolean }>(
          "SELECT enabled FROM public.notification_gate_settings",
        )
      ).rows,
    ).toEqual([{ enabled: false }]);
  });

  it("the outbox starts empty", async () => {
    expect((await db.query("SELECT 1 FROM public.notification_outbox")).rows).toHaveLength(0);
  });
});

describe("notification_admit: the shared gate fixture", () => {
  it("runs the whole fixture: every case once, none hidden by a duplicate name", () => {
    expect(fixture.cases.length).toBeGreaterThanOrEqual(38);
    expect(new Set(fixture.cases.map((c: { name: string }) => c.name)).size).toBe(
      fixture.cases.length,
    );
  });

  for (const c of fixture.cases as {
    name: string;
    override: Record<string, unknown>;
    expected: { decision: string; notBefore?: string; reason?: string };
  }[]) {
    it(`SQL: ${c.name}`, async () => {
      const got = await admitFixtureCase(fromFixture(c));
      expect(got.decision).toBe(c.expected.decision);
      expect(got.not_before).toBe(c.expected.notBefore ?? null);
      expect(got.reason).toBe(c.expected.reason ?? null);
    });

    it(`SQL and the TypeScript reference agree: ${c.name}`, async () => {
      const input = fromFixture(c);
      const ts = admit(input);
      const sql = await admitFixtureCase(input);
      expect(sql.decision).toBe(ts.decision);
      expect(sql.not_before).toBe(ts.decision === "defer" ? ts.notBefore : null);
      expect(sql.reason).toBe(ts.decision === "drop" ? ts.reason : null);
    });
  }
});

describe("notification_admit: beyond the fixture", () => {
  const NOON = "2026-12-02T13:00:00Z";

  it("an unknown type, and a missing type, are dropped", async () => {
    const u = await newUser();
    expect(await admitSql(u, "promo", NOON)).toMatchObject({
      decision: "drop",
      reason: "unknown-type",
    });
    const r = await asServer(() =>
      db.query<Decision>("SELECT * FROM public.notification_admit($1, NULL, $2::timestamptz)", [
        u,
        NOON,
      ]),
    );
    expect(r.rows[0]).toMatchObject({ decision: "drop", reason: "unknown-type" });
  });

  it("a learner with no prefs row and no stored zone is a UTC learner with the friends switch ON", async () => {
    const u = await newUser();
    expect(await admitSql(u, "nudge", "2026-12-02T12:00:00Z")).toMatchObject({ decision: "send" });
    // 22:00 UTC is quiet for a UTC learner
    expect(await admitSql(u, "nudge", "2026-12-02T22:00:00Z")).toMatchObject({
      decision: "defer",
      not_before: "2026-12-03T08:00:00Z",
    });
  });

  it("a stored zone the database does not know falls back to UTC instead of failing the push", async () => {
    const u = await newUser();
    await db.query(
      "INSERT INTO public.learner_time_zones (user_id, time_zone) VALUES ($1,'Mars/Phobos')",
      [u],
    );
    expect(await admitSql(u, "nudge", "2026-12-02T12:00:00Z")).toMatchObject({ decision: "send" });
  });

  it("a learner under a block or ban receives no friends push (restricted), but still receives product", async () => {
    for (const kind of ["block", "ban"] as const) {
      const u = await newUser();
      await restrict(u, kind);
      expect(await admitSql(u, "nudge", NOON)).toMatchObject({
        decision: "drop",
        reason: "restricted",
      });
      expect(await admitSql(u, "gift", NOON)).toMatchObject({
        decision: "drop",
        reason: "restricted",
      });
      expect(await admitSql(u, "product", NOON)).toMatchObject({ decision: "send" });
    }
  });

  it("a restricted SENDER, or a block in either direction between them, drops the push (blocked); no sender means no check", async () => {
    const a = await newUser();
    const b = await newUser();
    expect(await admitSql(b, "duel", NOON, false, a)).toMatchObject({ decision: "send" });
    await db.query("INSERT INTO public.blocked_users (blocker, blocked) VALUES ($1,$2)", [a, b]);
    expect(await admitSql(b, "duel", NOON, false, a)).toMatchObject({
      decision: "drop",
      reason: "blocked",
    });
    expect(await admitSql(a, "duel", NOON, false, b)).toMatchObject({
      decision: "drop",
      reason: "blocked",
    });
    expect(await admitSql(b, "duel", NOON)).toMatchObject({ decision: "send" });

    const c = await newUser();
    const d = await newUser();
    await restrict(d, "ban");
    expect(await admitSql(c, "gift", NOON, false, d)).toMatchObject({
      decision: "drop",
      reason: "blocked",
    });
  });

  it("the friends switch drops gift, duel, nudge and overtake alike", async () => {
    const u = await newUser();
    await db.query("INSERT INTO public.notification_prefs (user_id, friends) VALUES ($1,false)", [
      u,
    ]);
    for (const t of ["gift", "duel", "nudge", "overtake"]) {
      expect(await admitSql(u, t, NOON)).toMatchObject({ decision: "drop", reason: "toggle-off" });
    }
  });

  it("the count is per learner: another learner's sends and plan do not use up this learner's day", async () => {
    const busy = await newUser();
    const calm = await newUser();
    await db.query(
      "INSERT INTO public.notification_log (user_id, type, local_day, sent_at) VALUES ($1,'gift','2026-12-02',$2),($1,'duel','2026-12-02',$2)",
      [busy, NOON],
    );
    expect(await admitSql(busy, "nudge", NOON)).toMatchObject({ decision: "drop", reason: "cap" });
    expect(await admitSql(calm, "nudge", NOON)).toMatchObject({ decision: "send" });
  });

  it("yesterday's sends and plan do not count today", async () => {
    const u = await newUser();
    await db.query(
      "INSERT INTO public.notification_log (user_id, type, local_day, sent_at) VALUES ($1,'gift','2026-12-01','2026-12-01T13:00:00Z'),($1,'duel','2026-12-01','2026-12-01T14:00:00Z')",
      [u],
    );
    await db.query(
      "INSERT INTO public.notification_local_plan (user_id, local_day, planned) VALUES ($1,'2026-12-01',2)",
      [u],
    );
    expect(await admitSql(u, "nudge", NOON)).toMatchObject({ decision: "send" });
  });
});

describe("notification_log_sent", () => {
  it("writes the learner's LOCAL day (a Tokyo learner at 23:30 UTC is already on the next day) and no text", async () => {
    const u = await newUser();
    await db.query(
      "INSERT INTO public.learner_time_zones (user_id, time_zone) VALUES ($1,'Asia/Tokyo')",
      [u],
    );
    await asServer(() =>
      db.query("SELECT public.notification_log_sent($1,'nudge','2026-12-02T23:30:00Z')", [u]),
    );
    const row = (
      await db.query<{ local_day: Date | string; type: string }>(
        "SELECT local_day::text AS local_day, type FROM public.notification_log WHERE user_id=$1",
        [u],
      )
    ).rows[0]!;
    expect(row).toEqual({ local_day: "2026-12-03", type: "nudge" });
  });

  it("a send recorded by notification_log_sent is counted by the very next gate call (the cap closes the loop)", async () => {
    const u = await newUser();
    const now = "2026-12-02T13:00:00Z";
    await asServer(() =>
      db.query("SELECT public.notification_log_sent($1,'nudge',$2::timestamptz)", [u, now]),
    );
    expect(await admitSql(u, "nudge", now)).toMatchObject({
      decision: "drop",
      reason: "type-limit",
    });
  });
});

describe("the switch is dark by default", () => {
  it("is OFF after the migration, has exactly one row, and cannot hold a second", async () => {
    // Other tests flip it; reset, then read the shipped default from the migration text and from a fresh row.
    expect(sqlText).toMatch(
      /INSERT INTO public\.notification_gate_settings \(singleton, enabled\) VALUES \(true, false\)/,
    );
    expect(
      (await db.query("SELECT count(*)::int AS n FROM public.notification_gate_settings")).rows[0],
    ).toEqual({ n: 1 });
    await expect(
      db.query(
        "INSERT INTO public.notification_gate_settings (singleton, enabled) VALUES (false, true)",
      ),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      db.query(
        "INSERT INTO public.notification_gate_settings (singleton, enabled) VALUES (true, true)",
      ),
    ).rejects.toMatchObject({ code: "23505" });
  });

  it("the function reads false until set, true when on, false again when off; a null is refused", async () => {
    await setSwitch(false);
    const read = async () =>
      (
        await asServer(() =>
          db.query<{ on: boolean }>("SELECT public.notification_gate_enabled() AS on"),
        )
      ).rows[0]!.on;
    expect(await read()).toBe(false);
    await setSwitch(true);
    expect(await read()).toBe(true);
    await setSwitch(false);
    expect(await read()).toBe(false);
    await expect(
      asServer(() => db.query("SELECT public.set_notification_gate_enabled(NULL)")),
    ).rejects.toMatchObject({ code: "22023" });
  });

  it("with the switch off, a successful gift enqueues NOTHING and the gift still works", async () => {
    await setSwitch(false);
    const a = await newUser(2);
    const b = await newUser(0);
    await befriend(a, b);
    const r = await as(a, () => db.query("SELECT * FROM public.gift_streak_freeze($1)", [b]));
    expect(r.rows[0]).toMatchObject({ ok: true });
    expect(await outbox(b)).toHaveLength(0);
  });

  it("with the switch off, a duel challenge enqueues NOTHING and the challenge still works", async () => {
    await setSwitch(false);
    const a = await newUser();
    const b = await newUser();
    await befriend(a, b);
    const r = await as(a, () => db.query("SELECT * FROM public.create_duel($1,'en')", [b]));
    expect(r.rows[0]).toMatchObject({ ok: true });
    expect(await outbox(b)).toHaveLength(0);
  });

  it("with the switch off, the drain hands nothing over and posts nothing, even with a due row and the secret present", async () => {
    await setSwitch(false);
    const u = await newUser();
    await db.query("DELETE FROM net.calls");
    await db.exec(
      "DELETE FROM vault.decrypted_secrets; INSERT INTO vault.decrypted_secrets VALUES ('send_push_secret','s3cret')",
    );
    await db.query(
      "INSERT INTO public.notification_outbox (user_id, type, title_key, body_key, expires_at) VALUES ($1,'gift','friends.gift.title','friends.gift.body', now() + interval '1 day')",
      [u],
    );
    const n = await asServer(() =>
      db.query<{ n: number }>("SELECT public.drain_notification_outbox() AS n"),
    );
    expect(n.rows[0]!.n).toBe(0);
    expect((await db.query("SELECT 1 FROM net.calls")).rows).toHaveLength(0);
    expect((await outbox(u))[0]).toMatchObject({ attempts: 0, done_at: null });
  });
});

describe("the drain's housekeeping does not depend on the switch", () => {
  it("with the switch OFF it still closes expired rows and removes old finished rows, and posts nothing", async () => {
    await setSwitch(false);
    await db.exec(
      "DELETE FROM vault.decrypted_secrets; INSERT INTO vault.decrypted_secrets VALUES ('send_push_secret','s3cret')",
    );
    await db.query("DELETE FROM net.calls");
    const u = await newUser();
    const mk = async (cols: string, vals: string) =>
      (
        await db.query<{ id: number }>(
          `INSERT INTO public.notification_outbox (user_id, type, title_key, body_key, ${cols}) VALUES ($1,'gift','friends.gift.title','friends.gift.body', ${vals}) RETURNING id`,
          [u],
        )
      ).rows[0]!.id;
    const expired = await mk(
      "not_before, expires_at",
      "now() - interval '2 days', now() - interval '1 minute'",
    );
    const old = await mk(
      "expires_at, sent_at, done_at",
      "now() + interval '1 day', now() - interval '15 days', now() - interval '15 days'",
    );
    const due = await mk(
      "not_before, expires_at",
      "now() - interval '1 minute', now() + interval '1 day'",
    );
    const n = await asServer(() =>
      db.query<{ n: number }>("SELECT public.drain_notification_outbox() AS n"),
    );
    expect(n.rows[0]!.n).toBe(0);
    const rows = await outbox(u);
    expect(rows.find((r) => r.id === expired)).toMatchObject({ dropped_reason: "expired" });
    expect(rows.find((r) => r.id === old)).toBeUndefined();
    expect(rows.find((r) => r.id === due)).toMatchObject({ done_at: null, attempts: 0 });
    expect((await db.query("SELECT 1 FROM net.calls")).rows).toHaveLength(0);
  });
});

describe("product (support replies): quiet hours yes, cap no", () => {
  const NOON = "2026-12-02T13:00:00Z";
  it("product rows in today's log do not count toward the cap, however many", async () => {
    const u = await newUser();
    await db.query(
      "INSERT INTO public.notification_log (user_id, type, local_day, sent_at) VALUES ($1,'product','2026-12-02',$2),($1,'product','2026-12-02',$2),($1,'product','2026-12-02',$2)",
      [u, NOON],
    );
    expect(await admitSql(u, "nudge", NOON)).toMatchObject({ decision: "send" });
    expect(await admitSql(u, "gift", NOON)).toMatchObject({ decision: "send" });
    expect(await admitSql(u, "overtake", NOON)).toMatchObject({ decision: "send" });
  });

  it("a product push is sent at the cap, and waits for 08:00 in quiet hours", async () => {
    const u = await newUser();
    await db.query(
      "INSERT INTO public.notification_log (user_id, type, local_day, sent_at) VALUES ($1,'gift','2026-12-02',$2),($1,'duel','2026-12-02',$2)",
      [u, NOON],
    );
    expect(await admitSql(u, "product", NOON)).toMatchObject({ decision: "send" });
    expect(await admitSql(u, "product", "2026-12-02T22:30:00Z")).toMatchObject({
      decision: "defer",
      not_before: "2026-12-03T08:00:00Z",
    });
  });

  it("reserving a product push writes no log row (it does not use up the day)", async () => {
    const u = await newUser();
    const r = await reserve(u, "product", NOON);
    expect(r).toMatchObject({ decision: "send", log_id: null });
    expect(await logRows(u)).toHaveLength(0);
  });
});

describe("cap_defer: only a cap-defer is the gift's one allowance", () => {
  it("a gift deferred by the CAP says cap_defer; a gift deferred by quiet hours does not", async () => {
    const u = await newUser();
    await db.query(
      "INSERT INTO public.notification_log (user_id, type, local_day, sent_at) VALUES ($1,'duel','2026-12-02','2026-12-02T10:00:00Z'),($1,'nudge','2026-12-02','2026-12-02T10:00:00Z')",
      [u],
    );
    const cap = await admitFull(u, "gift", "2026-12-02T13:00:00Z");
    expect(cap).toMatchObject({ decision: "defer", cap_defer: true });
    // 22:00 UTC (no stored zone) is quiet: deferred for the hour, not for the cap
    const quiet = await admitFull(u, "gift", "2026-12-02T22:00:00Z");
    expect(quiet).toMatchObject({ decision: "defer", cap_defer: false });
    expect((await admitFull(u, "nudge", "2026-12-02T22:00:00Z")).cap_defer).toBe(false);
    expect((await admitFull(u, "gift", "2026-12-02T13:00:00Z", true)).decision).toBe("drop");
  });
});

describe("notification_reserve: admit and log are one locked step", () => {
  const NOON = "2026-12-02T13:00:00Z";
  it("a send reserves exactly one log row and a SECOND nudge the same day is then refused (no third push)", async () => {
    const u = await newUser();
    const first = await reserve(u, "nudge", NOON);
    expect(first.decision).toBe("send");
    expect(first.log_id).not.toBeNull();
    expect(await logRows(u)).toHaveLength(1);
    const second = await reserve(u, "nudge", NOON);
    expect(second).toMatchObject({ decision: "drop", reason: "type-limit", log_id: null });
    expect(await logRows(u)).toHaveLength(1);
  });

  it("two gifts and a duel reserved back to back: the cap stops the third at 2", async () => {
    const u = await newUser();
    const results = [
      await reserve(u, "gift", NOON),
      await reserve(u, "duel", NOON),
      await reserve(u, "gift", NOON),
    ];
    expect(results.map((r) => r.decision)).toEqual(["send", "send", "defer"]);
    expect(await logRows(u)).toHaveLength(2);
  });

  it("a drop or a defer reserves nothing", async () => {
    const u = await newUser();
    await db.query("INSERT INTO public.notification_prefs (user_id, friends) VALUES ($1,false)", [
      u,
    ]);
    expect((await reserve(u, "nudge", NOON)).log_id).toBeNull();
    const v = await newUser();
    expect((await reserve(v, "nudge", "2026-12-02T22:30:00Z")).decision).toBe("defer");
    expect(await logRows(v)).toHaveLength(0);
  });

  it("release gives the row back, so a push that reached no device does not spend the cap", async () => {
    const u = await newUser();
    const r = await reserve(u, "nudge", NOON);
    await asServer(() => db.query("SELECT public.notification_release($1)", [r.log_id]));
    expect(await logRows(u)).toHaveLength(0);
    expect((await reserve(u, "nudge", NOON)).decision).toBe("send");
  });

  it("takes this learner's advisory lock for the whole transaction (and no one else's), then lets go", async () => {
    const u = await newUser();
    const other = await newUser();
    const lockCount = async (who: string) =>
      (
        await db.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM pg_locks
            WHERE locktype = 'advisory' AND pid = pg_backend_pid()
              AND ((classid::bigint << 32) | objid::bigint) = hashtextextended('notification-gate:' || $1::text, 0)`,
          [who],
        )
      ).rows[0]!.n;
    await db.exec("BEGIN");
    try {
      await asServer(() =>
        db.query("SELECT * FROM public.notification_reserve($1,'nudge',$2::timestamptz)", [
          u,
          NOON,
        ]),
      );
      expect(await lockCount(u)).toBe(1);
      expect(await lockCount(other)).toBe(0);
    } finally {
      await db.exec("ROLLBACK");
    }
    expect(await lockCount(u)).toBe(0);
  });
});

describe("gift trigger (switch on)", () => {
  beforeAll(async () => {
    await setSwitch(true);
  });
  afterAll(async () => {
    await setSwitch(false);
  });

  it("a successful gift enqueues exactly ONE gift push for the recipient, keys only, expiring in 36 hours", async () => {
    const a = await newUser(2);
    const b = await newUser(0);
    await befriend(a, b);
    await as(a, () => db.query("SELECT * FROM public.gift_streak_freeze($1)", [b]));
    const rows = await outbox(b);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: "gift",
      title_key: "friends.gift.title",
      body_key: "friends.gift.body",
      sender_id: a,
      params: {},
      data: { type: "friends", kind: "gift" },
      deferred: false,
      attempts: 0,
      done_at: null,
    });
    const hours =
      (new Date(rows[0].expires_at).getTime() - new Date(rows[0].not_before).getTime()) / 3_600_000;
    expect(Math.round(hours)).toBe(36);
    expect(await outbox(a)).toHaveLength(0);
  });

  it("the queued row carries no name and no text of any kind (a test over every value)", async () => {
    const a = await newUser(1);
    const b = await newUser(0);
    await befriend(a, b);
    await as(a, () => db.query("SELECT * FROM public.gift_streak_freeze($1)", [b]));
    const row = (await outbox(b))[0]!;
    const text = JSON.stringify([row.title_key, row.body_key, row.params, row.data]);
    expect(text).not.toMatch(/Gate\d+/); // the display name every seeded learner has
    expect(text).not.toContain(a);
  });

  it("every refused gift enqueues nothing (recipient-full, not-friends, no-freeze, already-gifted)", async () => {
    const a = await newUser(5);
    const full = await newUser(3);
    const stranger = await newUser(0);
    const empty = await newUser(0);
    const friendOfEmpty = await newUser(0);
    await befriend(a, full);
    await befriend(empty, friendOfEmpty);
    const results = [
      (await as(a, () => db.query("SELECT * FROM public.gift_streak_freeze($1)", [full]))).rows[0],
      (await as(a, () => db.query("SELECT * FROM public.gift_streak_freeze($1)", [stranger])))
        .rows[0],
      (
        await as(empty, () =>
          db.query("SELECT * FROM public.gift_streak_freeze($1)", [friendOfEmpty]),
        )
      ).rows[0],
    ];
    expect(results.map((r) => (r as { reason: string }).reason)).toEqual([
      "recipient-full",
      "not-friends",
      "no-freeze",
    ]);
    expect(await outbox(full)).toHaveLength(0);
    expect(await outbox(stranger)).toHaveLength(0);
    expect(await outbox(friendOfEmpty)).toHaveLength(0);

    const b = await newUser(0);
    await befriend(a, b);
    await as(a, () => db.query("SELECT * FROM public.gift_streak_freeze($1)", [b]));
    const again = await as(a, () => db.query("SELECT * FROM public.gift_streak_freeze($1)", [b]));
    expect(again.rows[0]).toMatchObject({ ok: false, reason: "already-gifted-today" });
    expect(await outbox(b)).toHaveLength(1);
  });

  it("a failing enqueue NEVER fails the gift: the freeze still moves and the receipt is still written", async () => {
    const a = await newUser(2);
    const b = await newUser(0);
    await befriend(a, b);
    await db.exec(
      "ALTER TABLE public.notification_outbox ADD CONSTRAINT boom CHECK (false) NOT VALID",
    );
    try {
      const r = await as(a, () => db.query("SELECT * FROM public.gift_streak_freeze($1)", [b]));
      expect(r.rows[0]).toMatchObject({ ok: true, freezes: 1 });
    } finally {
      await db.exec("ALTER TABLE public.notification_outbox DROP CONSTRAINT boom");
    }
    expect(await outbox(b)).toHaveLength(0);
    const bal = await db.query<{ streak_freezes: number }>(
      "SELECT streak_freezes FROM public.user_progress WHERE user_id=$1",
      [b],
    );
    expect(bal.rows[0]!.streak_freezes).toBe(1);
    expect(
      (await db.query("SELECT 1 FROM public.streak_freeze_gifts WHERE recipient_id=$1", [b])).rows,
    ).toHaveLength(1);
  });
});

describe("duel trigger (switch on)", () => {
  beforeAll(async () => {
    await setSwitch(true);
  });
  afterAll(async () => {
    await setSwitch(false);
  });

  it("a challenge enqueues ONE duel push for the opponent with the duel id for routing, expiring in 24 hours", async () => {
    const a = await newUser();
    const b = await newUser();
    await befriend(a, b);
    const made = await as(a, () =>
      db.query<{ duel_id: string }>("SELECT * FROM public.create_duel($1,'en')", [b]),
    );
    const rows = await outbox(b);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: "duel",
      title_key: "friends.duel.title",
      body_key: "friends.duel.body",
      sender_id: a,
      data: { type: "friends", kind: "duel", id: made.rows[0]!.duel_id },
    });
    const hours =
      (new Date(rows[0].expires_at).getTime() - new Date(rows[0].not_before).getTime()) / 3_600_000;
    expect(Math.round(hours)).toBe(24);
    expect(await outbox(a)).toHaveLength(0);
  });

  it("a second challenge between the same two within 24 hours enqueues nothing more", async () => {
    const a = await newUser();
    const b = await newUser();
    await befriend(a, b);
    const first = await as(a, () =>
      db.query<{ duel_id: string }>("SELECT * FROM public.create_duel($1,'en')", [b]),
    );
    await as(b, () =>
      db.query("SELECT * FROM public.respond_to_duel($1,false)", [first.rows[0]!.duel_id]),
    );
    const second = await as(a, () => db.query("SELECT * FROM public.create_duel($1,'en')", [b]));
    expect(second.rows[0]).toMatchObject({ ok: true });
    expect(await outbox(b)).toHaveLength(1);
  });

  it("a refused challenge (not friends, blocked) enqueues nothing", async () => {
    const a = await newUser();
    const stranger = await newUser();
    const refused = await as(a, () =>
      db.query("SELECT * FROM public.create_duel($1,'en')", [stranger]),
    );
    expect(refused.rows[0]).toMatchObject({ ok: false, reason: "not-friends" });
    const x = await newUser();
    const y = await newUser();
    await befriend(x, y);
    await restrict(y, "block");
    const blocked = await as(x, () => db.query("SELECT * FROM public.create_duel($1,'en')", [y]));
    expect(blocked.rows[0]).toMatchObject({ ok: false });
    expect(await outbox(stranger)).toHaveLength(0);
    expect(await outbox(y)).toHaveLength(0);
  });

  it("an ACTIVE duel inserted by the system (a weekly challenge) pushes nothing", async () => {
    const a = await newUser();
    const b = await newUser();
    await db.query(
      "INSERT INTO public.duels (challenger_id, opponent_id, status, ends_at) VALUES ($1,$2,'active', now() + interval '3 days')",
      [a, b],
    );
    expect(await outbox(b)).toHaveLength(0);
  });

  it("a failing enqueue never fails the challenge", async () => {
    const a = await newUser();
    const b = await newUser();
    await befriend(a, b);
    await db.exec(
      "ALTER TABLE public.notification_outbox ADD CONSTRAINT boom2 CHECK (false) NOT VALID",
    );
    try {
      const r = await as(a, () => db.query("SELECT * FROM public.create_duel($1,'en')", [b]));
      expect(r.rows[0]).toMatchObject({ ok: true });
    } finally {
      await db.exec("ALTER TABLE public.notification_outbox DROP CONSTRAINT boom2");
    }
    expect(
      (
        await db.query("SELECT 1 FROM public.duels WHERE challenger_id=$1 AND opponent_id=$2", [
          a,
          b,
        ])
      ).rows,
    ).toHaveLength(1);
  });
});

describe("the nudge trigger", () => {
  it("still sends the old title and body, and now also says type 'nudge' (the legacy data.type is unchanged)", async () => {
    await db.query("DELETE FROM net.calls");
    await db.exec(
      "DELETE FROM vault.decrypted_secrets; INSERT INTO vault.decrypted_secrets VALUES ('send_push_secret','s3cret')",
    );
    const a = await newUser();
    const b = await newUser();
    await befriend(a, b);
    await as(a, () => db.query("INSERT INTO public.nudges (recipient_id) VALUES ($1)", [b]));
    const calls = (await db.query<{ body: Record<string, unknown> }>("SELECT body FROM net.calls"))
      .rows;
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toEqual({
      userId: b,
      type: "nudge",
      title: "You've been nudged!",
      body: "A friend nudged you to keep your streak going.",
      data: { type: "nudge", senderId: a },
    });
  });

  it("the 24 hour per sender-recipient cooldown still holds", async () => {
    await db.query("DELETE FROM net.calls");
    const a = await newUser();
    const b = await newUser();
    await befriend(a, b);
    for (let i = 0; i < 3; i++) {
      await as(a, () => db.query("INSERT INTO public.nudges (recipient_id) VALUES ($1)", [b]));
    }
    expect((await db.query("SELECT 1 FROM net.calls")).rows).toHaveLength(1);
  });
});

describe("the outbox table", () => {
  const base = async () => ({ user: await newUser() });
  const insert = (user: string, over: Record<string, string | null> = {}) => {
    const v = {
      type: "gift",
      title_key: "friends.gift.title",
      body_key: "friends.gift.body",
      params: "{}",
      data: "{}",
      ...over,
    };
    return db.query(
      "INSERT INTO public.notification_outbox (user_id, type, title_key, body_key, params, data, expires_at) VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb, now() + interval '1 day')",
      [user, v.type, v.title_key, v.body_key, v.params, v.data],
    );
  };

  it("holds only gift, duel, nudge and product: overtake is refused by the table itself", async () => {
    const { user } = await base();
    for (const type of ["overtake", "streak", "promo"]) {
      await expect(insert(user, { type })).rejects.toMatchObject({ code: "23514" });
    }
    for (const type of ["gift", "duel", "nudge"]) await insert(user, { type });
    await insert(user, {
      type: "product",
      title_key: "product.support.title",
      body_key: "product.support.body",
      data: JSON.stringify({ type: "support" }),
    });
  });

  it("holds keys, not words: a title with spaces or capitals, or a long params or data blob, is refused", async () => {
    const { user } = await base();
    await expect(insert(user, { title_key: "Alex sent you a freeze" })).rejects.toMatchObject({
      code: "23514",
    });
    await expect(insert(user, { body_key: "friends gift body" })).rejects.toMatchObject({
      code: "23514",
    });
    await expect(
      insert(user, { params: JSON.stringify({ name: "x".repeat(300) }) }),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      insert(user, { data: JSON.stringify({ text: "y".repeat(500) }) }),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(insert(user, { params: "[]" })).rejects.toMatchObject({ code: "23514" });
  });

  it("a row is either open or closed with a reason, never both and never half", async () => {
    const { user } = await base();
    await insert(user);
    const id = (
      await db.query<{ id: number }>("SELECT id FROM public.notification_outbox WHERE user_id=$1", [
        user,
      ])
    ).rows[0]!.id;
    await expect(
      db.query("UPDATE public.notification_outbox SET done_at = now() WHERE id=$1", [id]),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      db.query("UPDATE public.notification_outbox SET sent_at = now() WHERE id=$1", [id]),
    ).rejects.toMatchObject({ code: "23514" });
    await db.query(
      "UPDATE public.notification_outbox SET sent_at = now(), done_at = now() WHERE id=$1",
      [id],
    );
  });

  it("is removed with the recipient AND with the sender (ON DELETE CASCADE)", async () => {
    const recipient = await newUser();
    const sender = await newUser();
    await db.query(
      "INSERT INTO public.notification_outbox (user_id, type, title_key, body_key, sender_id, expires_at) VALUES ($1,'duel','friends.duel.title','friends.duel.body',$2, now() + interval '1 day')",
      [recipient, sender],
    );
    await db.query("DELETE FROM auth.users WHERE id=$1", [sender]);
    expect(await outbox(recipient)).toHaveLength(0);
    await db.query(
      "INSERT INTO public.notification_outbox (user_id, type, title_key, body_key, expires_at) VALUES ($1,'gift','friends.gift.title','friends.gift.body', now() + interval '1 day')",
      [recipient],
    );
    await db.query("DELETE FROM auth.users WHERE id=$1", [recipient]);
    expect(await outbox(recipient)).toHaveLength(0);
  });
});

describe("the drain (switch on, Vault secret present)", () => {
  beforeAll(async () => {
    await setSwitch(true);
  });
  afterAll(async () => {
    await setSwitch(false);
  });
  const drain = async () =>
    (
      await asServer(() =>
        db.query<{ n: number }>("SELECT public.drain_notification_outbox() AS n"),
      )
    ).rows[0]!.n;
  const put = async (user: string, extra: Record<string, string> = {}) => {
    const cols = Object.keys(extra);
    const r = await db.query<{ id: number }>(
      `INSERT INTO public.notification_outbox (user_id, type, title_key, body_key, not_before, expires_at${cols.map((c) => ", " + c).join("")})
       VALUES ($1,'gift','friends.gift.title','friends.gift.body', now() - interval '1 minute', now() + interval '1 day'${cols.map((c) => ", " + extra[c]).join("")}) RETURNING id`,
      [user],
    );
    return r.rows[0]!.id;
  };
  const calls = async () =>
    (
      await db.query<{
        headers: Record<string, string>;
        body: Record<string, unknown>;
        url: string;
      }>("SELECT url, headers, body FROM net.calls ORDER BY id")
    ).rows;

  it("hands a due row to send-push with ONLY its id (no title, body, key, user or secret in the body), claims it, and does not hand it twice", async () => {
    await db.query("DELETE FROM net.calls");
    await db.exec(
      "DELETE FROM vault.decrypted_secrets; INSERT INTO vault.decrypted_secrets VALUES ('send_push_secret','s3cret')",
    );
    const u = await newUser();
    const id = await put(u);
    expect(await drain()).toBeGreaterThanOrEqual(1);
    const c = (await calls()).filter((x) => (x.body as { outboxId: number }).outboxId === id);
    expect(c).toHaveLength(1);
    expect(c[0]!.url).toMatch(/\/functions\/v1\/send-push$/);
    expect(c[0]!.body).toEqual({ outboxId: id });
    expect(c[0]!.headers["X-Send-Push-Secret"]).toBe("s3cret");
    expect(JSON.stringify(c[0]!.body)).not.toContain("s3cret");
    expect((await outbox(u))[0]).toMatchObject({ attempts: 1 });
    expect((await outbox(u))[0]!.claimed_at).not.toBeNull();
    await db.query("DELETE FROM net.calls");
    await drain();
    expect(
      (await calls()).filter((x) => (x.body as { outboxId: number }).outboxId === id),
    ).toHaveLength(0);
  });

  it("falls back to the service-key header only when the dedicated secret is absent, and posts nothing with neither", async () => {
    const u = await newUser();
    const id = await put(u);
    await db.query("DELETE FROM net.calls");
    await db.exec(
      "DELETE FROM vault.decrypted_secrets; INSERT INTO vault.decrypted_secrets VALUES ('push_trigger_service_key','svc')",
    );
    await drain();
    const c = (await calls()).filter((x) => (x.body as { outboxId: number }).outboxId === id);
    expect(c[0]!.headers.Authorization).toBe("Bearer svc");
    expect(c[0]!.headers["X-Send-Push-Secret"]).toBeUndefined();

    const w = await newUser();
    const wid = await put(w);
    await db.query("DELETE FROM net.calls");
    await db.exec("DELETE FROM vault.decrypted_secrets");
    expect(await drain()).toBe(0);
    expect(
      (await calls()).filter((x) => (x.body as { outboxId: number }).outboxId === wid),
    ).toHaveLength(0);
    await db.exec("INSERT INTO vault.decrypted_secrets VALUES ('send_push_secret','s3cret')");
  });

  it("does not hand over a row that is not due yet, is claimed, or is closed", async () => {
    await db.exec(
      "DELETE FROM vault.decrypted_secrets; INSERT INTO vault.decrypted_secrets VALUES ('send_push_secret','s3cret')",
    );
    await db.query("DELETE FROM net.calls");
    const u = await newUser();
    const future = (
      await db.query<{ id: number }>(
        "INSERT INTO public.notification_outbox (user_id, type, title_key, body_key, not_before, expires_at) VALUES ($1,'gift','friends.gift.title','friends.gift.body', now() + interval '2 hours', now() + interval '1 day') RETURNING id",
        [u],
      )
    ).rows[0]!.id;
    const claimed = await put(u, { claimed_at: "now()" });
    const closed = await put(u, { sent_at: "now()", done_at: "now()" });
    await drain();
    const ids = (await calls()).map((x) => (x.body as { outboxId: number }).outboxId);
    for (const id of [future, claimed, closed]) expect(ids).not.toContain(id);
  });

  it("closes expired rows and rows out of attempts, and removes finished rows after 14 days", async () => {
    await db.exec(
      "DELETE FROM vault.decrypted_secrets; INSERT INTO vault.decrypted_secrets VALUES ('send_push_secret','s3cret')",
    );
    const u = await newUser();
    const expired = (
      await db.query<{ id: number }>(
        "INSERT INTO public.notification_outbox (user_id, type, title_key, body_key, not_before, expires_at) VALUES ($1,'gift','friends.gift.title','friends.gift.body', now() - interval '2 days', now() - interval '1 minute') RETURNING id",
        [u],
      )
    ).rows[0]!.id;
    const exhausted = await put(u, { attempts: "3" });
    const old = await put(u, {
      sent_at: "now() - interval '15 days'",
      done_at: "now() - interval '15 days'",
    });
    await drain();
    const rows = await outbox(u);
    expect(rows.find((r) => r.id === expired)).toMatchObject({ dropped_reason: "expired" });
    expect(rows.find((r) => r.id === exhausted)).toMatchObject({ dropped_reason: "attempts" });
    expect(rows.find((r) => r.id === old)).toBeUndefined();
  });
});

describe("grants: service role only", () => {
  const FUNCTIONS = [
    "public.notification_admit($1::uuid,'nudge')",
    "public.notification_log_sent($1::uuid,'nudge')",
    "public.notification_reserve($1::uuid,'nudge')",
    "public.notification_release(1)",
    "public.notification_gate_enabled()",
    "public.set_notification_gate_enabled(false)",
    "public.drain_notification_outbox()",
    "public.enqueue_friend_push($1::uuid,'gift',NULL,'{}'::jsonb)",
  ];
  it("a signed-in learner and an anonymous caller cannot execute any new function", async () => {
    const u = await newUser();
    for (const role of ["authenticated", "anon"] as const) {
      for (const f of FUNCTIONS) {
        await expect(
          asUser(db, u, () => db.query(`SELECT ${f}`, f.includes("$1") ? [u] : []), role),
          `${role} ${f}`,
        ).rejects.toMatchObject({ message: expect.stringMatching(/permission denied/) });
      }
    }
  });

  it("a signed-in learner and an anonymous caller cannot read or write either new table", async () => {
    const u = await newUser();
    for (const role of ["authenticated", "anon"] as const) {
      for (const table of ["notification_outbox", "notification_gate_settings"]) {
        await expect(
          asUser(db, u, () => db.query(`SELECT * FROM public.${table}`), role),
        ).rejects.toMatchObject({
          message: expect.stringMatching(/permission denied/),
        });
        await expect(
          asUser(db, u, () => db.query(`DELETE FROM public.${table}`), role),
        ).rejects.toMatchObject({ message: expect.stringMatching(/permission denied/) });
      }
    }
  });

  it("the service role can read and use all of it", async () => {
    const u = await newUser();
    await asServer(() => db.query("SELECT * FROM public.notification_outbox LIMIT 1"));
    await asServer(() => db.query("SELECT * FROM public.notification_gate_settings"));
    await asServer(() => db.query("SELECT * FROM public.notification_admit($1,'nudge')", [u]));
  });

  it("every new function is SECURITY DEFINER with a pinned, empty search_path", async () => {
    const r = await db.query<{ proname: string; prosecdef: boolean; cfg: string[] | null }>(
      `SELECT proname, prosecdef, proconfig AS cfg FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND proname = ANY($1)`,
      [
        [
          "notification_admit",
          "notification_reserve",
          "notification_release",
          "notification_log_sent",
          "notification_gate_enabled",
          "set_notification_gate_enabled",
          "drain_notification_outbox",
          "enqueue_friend_push",
          "streak_freeze_gifts_push",
          "duels_push",
        ],
      ],
    );
    expect(r.rows).toHaveLength(10);
    for (const f of r.rows) {
      expect(f.prosecdef, f.proname).toBe(true);
      expect(f.cfg, f.proname).toContain('search_path=""');
    }
  });
});
