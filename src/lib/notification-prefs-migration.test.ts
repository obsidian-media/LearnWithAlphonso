import { readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, buildFullSchema } from "./__testutils__/full-schema";
import { DEFAULT_PREFS } from "./notification-policy";

/**
 * 20261204110000_notification_prefs.sql, EXECUTED against the whole migration history in PGlite as seeded users:
 * the defaults when there is no row, the patch validation, the local-plan report limits, both RLS directions, the
 * grants, the cascade on account deletion and the retention. The prefs cases come from tests/fixtures/notification-prefs.json,
 * the same file the web library and (later) the apps are held to.
 */
const MIGRATION = "20261204110000_notification_prefs.sql";
const sqlText = readFileSync(path.join(process.cwd(), "supabase/migrations", MIGRATION), "utf8");
const fixture = JSON.parse(
  readFileSync(path.join(process.cwd(), "tests/fixtures/notification-prefs.json"), "utf8"),
);

/** [name, case] pairs for it.each, typed loosely: the fixture is JSON. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FixtureCase = { name: string; [key: string]: any };
const named = (list: FixtureCase[]) => list.map((c) => [c.name, c] as [string, FixtureCase]);

let db: PGlite;
let counter = 0x9100;

beforeAll(async () => {
  db = await buildFullSchema();
}, 600_000);
afterAll(async () => {
  await db.close();
});

async function newUser(): Promise<string> {
  const id = `00000000-0000-4000-8000-${(++counter).toString(16).padStart(12, "0")}`;
  await db.query("INSERT INTO auth.users (id, email) VALUES ($1, $2)", [
    id,
    `n${counter}@example.com`,
  ]);
  return id;
}
const as = <T>(uid: string, fn: () => Promise<T>) => asUser(db, uid, fn);
const asServer = <T>(fn: () => Promise<T>) => asUser(db, "", fn, "service_role");

type Row = Record<string, unknown>;
const getPrefs = (uid: string) =>
  as(uid, () => db.query<Row>("SELECT * FROM public.get_my_notification_prefs()")).then(
    (r) => r.rows,
  );
const setPrefs = (uid: string, patch: unknown) =>
  as(uid, () =>
    db.query<Row>("SELECT * FROM public.set_my_notification_prefs($1::jsonb)", [
      patch === null ? null : JSON.stringify(patch),
    ]),
  ).then((r) => r.rows);
const report = (uid: string, days: unknown) =>
  as(uid, () =>
    db.query<{ report_local_plan: number }>("SELECT public.report_local_plan($1::jsonb)", [
      JSON.stringify(days),
    ]),
  );
const dayOf = async (offset: number, zone = "UTC") =>
  (
    await db.query<{ d: string }>(
      `SELECT to_char((now() AT TIME ZONE $1)::date + $2::int, 'YYYY-MM-DD') AS d`,
      [zone, offset],
    )
  ).rows[0]!.d;

describe("the table and the defaults", () => {
  it("a learner with no row gets the defaults from get_my_notification_prefs, and no row is written", async () => {
    const u = await newUser();
    expect(await getPrefs(u)).toEqual([{ ...fixture.get.responseForLearnerWithNoRow }]);
    expect(
      (await db.query("SELECT 1 FROM public.notification_prefs WHERE user_id=$1", [u])).rows,
    ).toHaveLength(0);
  });

  it("the function's defaults, the column defaults and the TypeScript defaults are the same", async () => {
    const u = await newUser();
    await db.query("INSERT INTO public.notification_prefs (user_id) VALUES ($1)", [u]);
    const fromColumns = (
      await db.query<Row>(
        "SELECT streak, practice, rehearsal, hearts, recap, friends, study_minute::int AS study_minute FROM public.notification_prefs WHERE user_id=$1",
        [u],
      )
    ).rows[0];
    const fromFunction = (await getPrefs(await newUser()))[0]!;
    const { updated_at: _ignored, ...functionPrefs } = fromFunction;
    expect(fromColumns).toEqual(functionPrefs);
    expect(functionPrefs).toEqual(DEFAULT_PREFS);
    expect(functionPrefs).toEqual(fixture.defaults);
  });

  it("rehearsal and hearts start OFF and the study time starts at 18:00 (1080)", async () => {
    const [row] = await getPrefs(await newUser());
    expect(row).toMatchObject({ rehearsal: false, hearts: false, study_minute: 1080 });
  });

  it("the table itself refuses a study time outside 08:00-21:00 or off the quarter hour", async () => {
    for (const bad of [470, 1275, 500, 0]) {
      const u = await newUser();
      await expect(
        db.query("INSERT INTO public.notification_prefs (user_id, study_minute) VALUES ($1,$2)", [
          u,
          bad,
        ]),
      ).rejects.toMatchObject({ code: "23514" });
    }
  });
});

describe("set_my_notification_prefs: the fixture's valid patches", () => {
  it.each(named(fixture.validPatches))("%s", async (_n, c) => {
    const u = await newUser();
    const [row] = await setPrefs(u, c.patch);
    const { updated_at, ...rest } = row!;
    const { updated_at: _expectedStamp, ...expected } = c.response;
    expect(rest).toEqual(expected);
    if (c.updatedAt === "present") expect(updated_at).not.toBeNull();
    else expect(updated_at).toBeNull();
  });

  it("a whole number written 1260.0 or 1.26e3 is accepted and stored as an integer (JSON.stringify cannot write these, so raw text)", async () => {
    for (const [raw, expected] of [
      ['{"study_minute":1080.0}', 1080],
      ['{"study_minute":1.08e3}', 1080],
      ['{"study_minute":1260.00}', 1260],
    ] as const) {
      const u = await newUser();
      const r = await as(u, () =>
        db.query<Row>("SELECT * FROM public.set_my_notification_prefs($1::jsonb)", [raw]),
      );
      expect(r.rows[0]).toMatchObject({ study_minute: expected });
    }
  });

  it("1080.5 written as raw text is refused with 22023", async () => {
    const u = await newUser();
    await expect(
      as(u, () =>
        db.query("SELECT * FROM public.set_my_notification_prefs($1::jsonb)", [
          '{"study_minute":1080.5}',
        ]),
      ),
    ).rejects.toMatchObject({ code: "22023" });
  });

  it("a later patch changes only its own keys and the earlier ones stay", async () => {
    const u = await newUser();
    await setPrefs(u, { rehearsal: true, study_minute: 1200 });
    const [row] = await setPrefs(u, { hearts: true });
    expect(row).toMatchObject({ rehearsal: true, hearts: true, study_minute: 1200, streak: true });
    expect(await getPrefs(u)).toEqual([row]);
  });

  it("the last write wins and updated_at moves forward", async () => {
    const u = await newUser();
    const [first] = await setPrefs(u, { streak: false });
    await db.query("SELECT pg_sleep(0.01)");
    const [second] = await setPrefs(u, { streak: true });
    expect(second!.streak).toBe(true);
    expect(new Date(second!.updated_at as string).getTime()).toBeGreaterThan(
      new Date(first!.updated_at as string).getTime(),
    );
  });
});

describe("set_my_notification_prefs: the fixture's invalid patches", () => {
  it.each(named(fixture.invalidPatches))("%s is refused with 22023", async (_n, c) => {
    const u = await newUser();
    await expect(setPrefs(u, c.patch)).rejects.toMatchObject({
      code: "22023",
      message: expect.stringContaining(c.messageContains),
    });
    // Nothing was written, not even the valid key beside an invalid one.
    expect(
      (await db.query("SELECT 1 FROM public.notification_prefs WHERE user_id=$1", [u])).rows,
    ).toHaveLength(0);
  });

  it("a refused patch leaves an existing row exactly as it was", async () => {
    const u = await newUser();
    const [before] = await setPrefs(u, { recap: false });
    await expect(setPrefs(u, { recap: true, study_minute: 7 })).rejects.toMatchObject({
      code: "22023",
    });
    expect(await getPrefs(u)).toEqual([before]);
  });
});

describe("row level security and grants", () => {
  it("a learner reads only their own prefs row, directly or through the function", async () => {
    const a = await newUser();
    const b = await newUser();
    await setPrefs(a, { rehearsal: true });
    await setPrefs(b, { hearts: true });
    const seen = await as(a, () => db.query<Row>("SELECT user_id FROM public.notification_prefs"));
    expect(seen.rows).toEqual([{ user_id: a }]);
    expect((await getPrefs(a))[0]).toMatchObject({ rehearsal: true, hearts: false });
  });

  it("a client cannot write the table directly, for itself or for another learner", async () => {
    const a = await newUser();
    const b = await newUser();
    await setPrefs(b, { hearts: true });
    for (const stmt of [
      `INSERT INTO public.notification_prefs (user_id) VALUES ('${a}')`,
      `UPDATE public.notification_prefs SET hearts = false WHERE user_id = '${b}'`,
      `DELETE FROM public.notification_prefs WHERE user_id = '${b}'`,
    ]) {
      await expect(as(a, () => db.query(stmt))).rejects.toMatchObject({ code: "42501" });
    }
    expect((await getPrefs(b))[0]).toMatchObject({ hearts: true });
  });

  it("the functions never take a user id, so one learner cannot touch another's row", async () => {
    expect(sqlText).not.toMatch(
      /CREATE FUNCTION public\.(get_my_notification_prefs|set_my_notification_prefs|report_local_plan)\([^)]*(user|uuid)/i,
    );
    const a = await newUser();
    const b = await newUser();
    await setPrefs(a, { streak: false });
    expect((await getPrefs(b))[0]).toMatchObject({ streak: true });
  });

  it("anon cannot execute any of the three functions, even carrying a real user id", async () => {
    const u = await newUser();
    for (const call of [
      "SELECT * FROM public.get_my_notification_prefs()",
      "SELECT * FROM public.set_my_notification_prefs('{}')",
      "SELECT public.report_local_plan('[]')",
    ]) {
      await expect(asUser(db, u, () => db.query(call), "anon")).rejects.toMatchObject({
        code: "42501",
        message: expect.stringContaining("permission denied"),
      });
    }
  });

  it("each client function explicitly revokes anon (Supabase grants it by default; PGlite does not, so read the SQL)", () => {
    for (const fn of [
      "get_my_notification_prefs()",
      "set_my_notification_prefs(jsonb)",
      "report_local_plan(jsonb)",
    ]) {
      const revoke = `REVOKE ALL ON FUNCTION public.${fn} FROM PUBLIC, anon;`;
      expect(sqlText, fn).toContain(revoke);
    }
  });

  it("a signed-out caller gets nothing", async () => {
    for (const call of [
      "SELECT * FROM public.get_my_notification_prefs()",
      "SELECT * FROM public.set_my_notification_prefs('{}')",
      "SELECT public.report_local_plan('[]')",
    ]) {
      await expect(as("", () => db.query(call))).rejects.toMatchObject({
        code: "42501",
        message: expect.stringContaining("not signed in"),
      });
    }
  });

  it("notification_log is closed to every client role", async () => {
    const a = await newUser();
    await asServer(() =>
      db.query(
        "INSERT INTO public.notification_log (user_id, type, local_day) VALUES ($1,'nudge','2026-12-02')",
        [a],
      ),
    );
    for (const role of ["authenticated", "anon"] as const) {
      await expect(
        asUser(db, a, () => db.query("SELECT * FROM public.notification_log"), role),
      ).rejects.toMatchObject({ code: "42501" });
      await expect(
        asUser(
          db,
          a,
          () =>
            db.query(
              "INSERT INTO public.notification_log (user_id, type, local_day) VALUES ($1,'x','2026-12-02')",
              [a],
            ),
          role,
        ),
      ).rejects.toMatchObject({ code: "42501" });
    }
    expect(
      (
        await asServer(() =>
          db.query("SELECT * FROM public.notification_log WHERE user_id=$1", [a]),
        )
      ).rows,
    ).toHaveLength(1);
  });

  it("notification_log accepts only a short lower-case type word, never text", async () => {
    const a = await newUser();
    for (const bad of ["Hello there", "a".repeat(33), "", "UPPER"]) {
      await expect(
        asServer(() =>
          db.query(
            "INSERT INTO public.notification_log (user_id, type, local_day) VALUES ($1,$2,'2026-12-02')",
            [a, bad],
          ),
        ),
      ).rejects.toMatchObject({ code: "23514" });
    }
  });

  it("a client cannot write notification_local_plan directly and reads only its own rows", async () => {
    const a = await newUser();
    const b = await newUser();
    const today = await dayOf(0);
    await report(a, [{ day: today, planned: 1 }]);
    await report(b, [{ day: today, planned: 2 }]);
    await expect(
      as(a, () =>
        db.query(
          "INSERT INTO public.notification_local_plan (user_id, local_day, planned) VALUES ($1,$2,0)",
          [a, "2026-01-01"],
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      as(a, () =>
        db.query("UPDATE public.notification_local_plan SET planned = 0 WHERE user_id = $1", [b]),
      ),
    ).rejects.toMatchObject({ code: "42501" });
    const seen = await as(a, () =>
      db.query<Row>("SELECT user_id, planned FROM public.notification_local_plan"),
    );
    expect(seen.rows).toEqual([{ user_id: a, planned: 1 }]);
  });

  it("every one of the three tables has row level security on", async () => {
    const r = await db.query<{ relname: string; relrowsecurity: boolean }>(
      "SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('notification_prefs','notification_log','notification_local_plan') AND relkind='r'",
    );
    expect(r.rows).toHaveLength(3);
    for (const row of r.rows) expect(row.relrowsecurity, row.relname).toBe(true);
  });
});

describe("report_local_plan", () => {
  const resolve = (days: unknown, ctx: Record<string, string>) =>
    JSON.parse(JSON.stringify(days).replace(/\{(\w+)\}/g, (_m, k) => ctx[k] ?? `{${k}}`));
  const context = async (zone = "UTC") => ({
    yesterday: await dayOf(-1, zone),
    today: await dayOf(0, zone),
    tomorrow: await dayOf(1, zone),
    dayAfterTomorrow: await dayOf(2, zone),
  });

  it.each(named(fixture.reportLocalPlan.valid))("valid: %s", async (_n, c) => {
    const u = await newUser();
    const days = resolve(c.days, await context());
    const r = await report(u, days);
    expect(r.rows[0]!.report_local_plan).toBe(c.written);
    const stored = await asServer(() =>
      db.query<{ local_day: string; planned: number }>(
        "SELECT to_char(local_day,'YYYY-MM-DD') AS local_day, planned FROM public.notification_local_plan WHERE user_id=$1 ORDER BY local_day",
        [u],
      ),
    );
    expect(stored.rows).toEqual(
      [...days]
        .sort((x: { day: string }, y: { day: string }) => (x.day < y.day ? -1 : 1))
        .map((d: { day: string; planned: number }) => ({ local_day: d.day, planned: d.planned })),
    );
  });

  it.each(named(fixture.reportLocalPlan.invalid))(
    "invalid: %s is refused and writes nothing",
    async (_n, c) => {
      const u = await newUser();
      const days = resolve(c.days, await context());
      await expect(report(u, days)).rejects.toMatchObject({
        code: "22023",
        message: expect.stringContaining(c.messageContains),
      });
      const n = await asServer(() =>
        db.query("SELECT 1 FROM public.notification_local_plan WHERE user_id=$1", [u]),
      );
      expect(n.rows).toHaveLength(0);
    },
  );

  it("a second report for the same day replaces the first", async () => {
    const u = await newUser();
    const today = await dayOf(0);
    await report(u, [{ day: today, planned: 2 }]);
    await report(u, [{ day: today, planned: 0 }]);
    const r = await asServer(() =>
      db.query("SELECT planned FROM public.notification_local_plan WHERE user_id=$1", [u]),
    );
    expect(r.rows).toEqual([{ planned: 0 }]);
  });

  it("a bad second entry stops the whole report: the good first entry is not kept", async () => {
    const u = await newUser();
    const today = await dayOf(0);
    await expect(
      report(u, [
        { day: today, planned: 1 },
        { day: "2020-01-01", planned: 1 },
      ]),
    ).rejects.toMatchObject({ code: "22023" });
    const r = await asServer(() =>
      db.query("SELECT 1 FROM public.notification_local_plan WHERE user_id=$1", [u]),
    );
    expect(r.rows).toHaveLength(0);
  });

  it("'today' follows the learner's stored time zone, not UTC", async () => {
    const u = await newUser();
    // A zone whose calendar day differs from UTC's right now: UTC+14 from 10:00 UTC, UTC-11 before 11:00 UTC.
    const utcToday = await dayOf(0);
    const zone =
      (await dayOf(0, "Pacific/Kiritimati")) !== utcToday
        ? "Pacific/Kiritimati"
        : "Pacific/Pago_Pago";
    expect(await dayOf(0, zone)).not.toBe(utcToday);
    await asServer(() => db.query("SELECT public.set_learner_time_zone($1,$2)", [u, zone]));
    const ahead = await context(zone);
    await expect(report(u, [{ day: ahead.yesterday, planned: 1 }])).rejects.toMatchObject({
      code: "22023",
    });
    await expect(report(u, [{ day: ahead.dayAfterTomorrow, planned: 1 }])).rejects.toMatchObject({
      code: "22023",
    });
    const ok = await report(u, [
      { day: ahead.today, planned: 1 },
      { day: ahead.tomorrow, planned: 2 },
    ]);
    expect(ok.rows[0]!.report_local_plan).toBe(2);
  });

  it("a report only ever writes the caller's own rows", async () => {
    const a = await newUser();
    const b = await newUser();
    const today = await dayOf(0);
    await report(a, [{ day: today, planned: 2 }]);
    const rows = await asServer(() =>
      db.query<{ user_id: string }>(
        "SELECT user_id FROM public.notification_local_plan WHERE user_id IN ($1,$2)",
        [a, b],
      ),
    );
    expect(rows.rows).toEqual([{ user_id: a }]);
  });
});

describe("account deletion and retention", () => {
  it("deleting the auth user removes the prefs, log and plan rows (ON DELETE CASCADE)", async () => {
    const u = await newUser();
    await setPrefs(u, { hearts: true });
    await report(u, [{ day: await dayOf(0), planned: 1 }]);
    await db.query(
      "INSERT INTO public.notification_log (user_id, type, local_day) VALUES ($1,'nudge','2026-12-02')",
      [u],
    );
    await db.query("DELETE FROM auth.users WHERE id=$1", [u]);
    for (const table of ["notification_prefs", "notification_log", "notification_local_plan"]) {
      const n = await db.query(`SELECT 1 FROM public.${table} WHERE user_id=$1`, [u]);
      expect(n.rows, table).toHaveLength(0);
    }
  });

  it("prune_notification_log removes rows older than 14 days and keeps the rest", async () => {
    const u = await newUser();
    await db.query(
      `INSERT INTO public.notification_log (user_id, type, local_day, sent_at) VALUES
         ($1,'nudge','2026-11-01', now() - interval '15 days'),
         ($1,'gift','2026-11-02',  now() - interval '14 days' + interval '1 hour'),
         ($1,'duel','2026-12-01',  now() - interval '1 day')`,
      [u],
    );
    await db.query(
      `INSERT INTO public.notification_local_plan (user_id, local_day, planned, reported_at) VALUES
         ($1,'2026-11-01',1, now() - interval '20 days'),
         ($1,'2026-12-01',2, now() - interval '1 day')`,
      [u],
    );
    const removed = await asServer(() =>
      db.query<{ prune_notification_log: number }>("SELECT public.prune_notification_log()"),
    );
    expect(removed.rows[0]!.prune_notification_log).toBeGreaterThanOrEqual(2);
    const log = await db.query<{ type: string }>(
      "SELECT type FROM public.notification_log WHERE user_id=$1 ORDER BY type",
      [u],
    );
    expect(log.rows).toEqual([{ type: "duel" }, { type: "gift" }]);
    const plan = await db.query<{ planned: number }>(
      "SELECT planned FROM public.notification_local_plan WHERE user_id=$1",
      [u],
    );
    expect(plan.rows).toEqual([{ planned: 2 }]);
  });

  it("only the server can run the prune", async () => {
    const u = await newUser();
    await expect(
      as(u, () => db.query("SELECT public.prune_notification_log()")),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("the migration schedules the prune daily, and the scheduled command is the prune", async () => {
    await db.exec(`
      CREATE TABLE IF NOT EXISTS public._cron_probe (job text, schedule text, command text);
      CREATE OR REPLACE FUNCTION cron.schedule(job text, schedule text, command text) RETURNS bigint LANGUAGE sql
        AS $$ INSERT INTO public._cron_probe VALUES (job, schedule, command); SELECT 0::bigint $$;
    `);
    try {
      const doBlock = sqlText.slice(sqlText.lastIndexOf("DO $$"));
      await db.exec(doBlock);
      const r = await db.query<{ job: string; schedule: string; command: string }>(
        "SELECT * FROM public._cron_probe",
      );
      expect(r.rows).toEqual([
        {
          job: "notification-log-prune",
          schedule: "41 3 * * *",
          command: "SELECT public.prune_notification_log()",
        },
      ]);
      // The recorded command really runs.
      await asServer(() => db.query(r.rows[0]!.command));
    } finally {
      await db.exec(`
        CREATE OR REPLACE FUNCTION cron.schedule(job text, schedule text, command text) RETURNS bigint LANGUAGE sql AS $$ SELECT 0::bigint $$;
        DROP TABLE public._cron_probe;
      `);
    }
  });
});
