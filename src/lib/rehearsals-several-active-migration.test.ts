import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Rehearsals v3, slice A (20261204100000_rehearsals_several_active.sql), EXECUTED in a real Postgres (PGlite), built on
 * the real earlier migrations: the cap, the per-learner lock, the free rule, and compatibility with the route that is
 * running while this migration deploys.
 */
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
];
const NEW_FILE = "20261204100000_rehearsals_several_active.sql";
/** The only other migrations that may take the 'rehearsals:' advisory key (rehearsals v4). Exact names, never a pattern. */
const JOURNEY_LOCK_SHARERS = ["20261205100000_journeys.sql", "20261205110000_journey_shares.sql"];
const MIGRATION = read(NEW_FILE);

const U = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const [P, FREE, OTHER, LAPSED, RACE] = [U(1), U(2), U(3), U(4), U(5)];

let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE service_role BYPASSRLS; CREATE ROLE authenticated; CREATE ROLE anon;
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
    CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
    GRANT USAGE ON SCHEMA auth TO authenticated, anon, service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT NULLIF(current_setting('app.uid', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA public TO authenticated, anon, service_role;
    INSERT INTO auth.users(id) VALUES ('${P}'), ('${FREE}'), ('${OTHER}'), ('${LAPSED}'), ('${RACE}');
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
  for (const m of MIGRATIONS) await db.exec(read(m));
  await db.exec(MIGRATION);
}, 120_000);
afterAll(async () => {
  await db.close();
});

const asServer = async <T>(fn: () => Promise<T>) => {
  await db.exec("SET ROLE service_role");
  try {
    return await fn();
  } finally {
    await db.exec("RESET ROLE");
  }
};
const brief = JSON.stringify({ setting: "x" });
/** The route's call with the cap; `max` left undefined is the OLD eight-argument call (what the running route sends). */
const create = (user: string, opts: { course?: string; free?: boolean; max?: number } = {}) =>
  asServer(() =>
    db.query<{ id: string; status: string; free: boolean }>(
      `SELECT * FROM public.create_rehearsal('${user}', '${opts.course ?? "en"}', 'interview', NULL, 'a manager', NULL, '${brief}'::jsonb, ${opts.free ? "true" : "false"}${opts.max === undefined ? "" : `, ${opts.max}`})`,
    ),
  );
const count = async (sql: string) =>
  Number((await db.query<{ n: string }>(`SELECT count(*)::text n FROM ${sql}`)).rows[0]!.n);
const activeCount = (user: string, course = "en") =>
  count(
    `public.rehearsals WHERE user_id = '${user}' AND course = '${course}' AND status = 'active'`,
  );

describe("the cap of 3 (Pro)", () => {
  it("lets the 1st, 2nd and 3rd be created and refuses the 4th with 23505 rehearsal_active_limit", async () => {
    for (let i = 0; i < 3; i++) await create(P, { max: 3 });
    expect(await activeCount(P)).toBe(3);
    await expect(create(P, { max: 3 })).rejects.toMatchObject({
      code: "23505",
      message: expect.stringContaining("rehearsal_active_limit"),
    });
    expect(await activeCount(P)).toBe(3);
  });

  it("a closed or cancelled rehearsal frees its slot", async () => {
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM public.rehearsals WHERE user_id = '${P}' AND status = 'active' LIMIT 1`,
    );
    await asServer(() => db.query(`SELECT public.cancel_rehearsal('${P}', '${rows[0]!.id}')`));
    expect(await activeCount(P)).toBe(2);
    await create(P, { max: 3 });
    expect(await activeCount(P)).toBe(3);
    await expect(create(P, { max: 3 })).rejects.toMatchObject({ code: "23505" });
  });

  it("another learner's rehearsals and another course never count", async () => {
    await create(OTHER, { max: 3 });
    await create(OTHER, { max: 3 });
    await create(OTHER, { max: 3 });
    // The first learner is full in English, and the second is full too; neither blocks the other, nor a second course.
    await expect(create(OTHER, { max: 3 })).rejects.toMatchObject({ code: "23505" });
    await create(OTHER, { course: "fr", max: 3 });
    await create(P, { course: "fr", max: 3 });
    expect(await activeCount(OTHER, "fr")).toBe(1);
    expect(await activeCount(P, "fr")).toBe(1);
  });

  it("the cap the caller passes is what is enforced (2 stops at 2, 4 allows a 4th)", async () => {
    await create(LAPSED, { max: 2 });
    await create(LAPSED, { max: 2 });
    await expect(create(LAPSED, { max: 2 })).rejects.toMatchObject({ code: "23505" });
    await create(LAPSED, { max: 4 });
    expect(await activeCount(LAPSED)).toBe(3);
  });

  it("refuses an absurd argument rather than reading it as unlimited", async () => {
    await expect(create(FREE, { max: 0 })).rejects.toMatchObject({ code: "22023" });
    await expect(
      asServer(() =>
        db.query(
          `SELECT * FROM public.create_rehearsal('${FREE}', 'en', 'interview', NULL, 'x', NULL, '${brief}'::jsonb, false, NULL)`,
        ),
      ),
    ).rejects.toMatchObject({ code: "22023" });
  });
});

describe("the old eight-argument call (the route that is running while this deploys)", () => {
  it("still works and means a cap of 1: the first succeeds, the second is a plain 23505", async () => {
    const { rows } = await create(FREE);
    expect(rows[0]!.status).toBe("active");
    await expect(create(FREE)).rejects.toMatchObject({ code: "23505" });
    expect(await activeCount(FREE)).toBe(1);
  });

  it("there is exactly one create_rehearsal, so a call can never be ambiguous", async () => {
    expect(await count(`pg_proc WHERE proname = 'create_rehearsal'`)).toBe(1);
  });

  it("only the service role can call it", async () => {
    await expect(
      db.query(
        `SELECT * FROM public.create_rehearsal('${FREE}', 'es', 'interview', NULL, 'x', NULL, '${brief}'::jsonb, false)`,
      ),
    ).resolves.toBeDefined(); // the test connection is a superuser here...
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`SET ROLE ${role}`);
      try {
        await expect(
          db.query(
            `SELECT * FROM public.create_rehearsal('${FREE}', 'es', 'interview', NULL, 'x', NULL, '${brief}'::jsonb, false, 3)`,
          ),
        ).rejects.toThrow(/permission denied/);
      } finally {
        await db.exec("RESET ROLE");
      }
    }
  });
});

describe("the free rule is unchanged", () => {
  it("one free rehearsal ever: the second free create raises rehearsal_free_used (P0001), even after it ends", async () => {
    const { rows } = await create(RACE, { free: true, max: 1 });
    expect(rows[0]!.free).toBe(true);
    await asServer(() => db.query(`SELECT public.cancel_rehearsal('${RACE}', '${rows[0]!.id}')`));
    await expect(create(RACE, { free: true, max: 1 })).rejects.toMatchObject({
      code: "P0001",
      message: expect.stringContaining("rehearsal_free_used"),
    });
    expect(await count(`public.rehearsal_free_used WHERE user_id = '${RACE}'`)).toBe(1);
  });

  it("a create refused at the cap does NOT use the free marker up", async () => {
    // LAPSED has 3 active (above): a free create at cap 1 is refused, and no marker is written for them.
    await expect(create(LAPSED, { free: true, max: 1 })).rejects.toMatchObject({ code: "23505" });
    expect(await count(`public.rehearsal_free_used WHERE user_id = '${LAPSED}'`)).toBe(0);
  });

  it("a Pro create (not free) never touches the marker", async () => {
    expect(await count(`public.rehearsal_free_used WHERE user_id = '${P}'`)).toBe(0);
    expect(await count(`public.rehearsal_free_used WHERE user_id = '${OTHER}'`)).toBe(0);
  });
});

describe("the per-learner lock (what makes the count and the insert one step)", () => {
  const lockKey = (user: string) => `hashtextextended('rehearsals:' || '${user}'::text, 0)`;
  const advisoryHeld = async (user: string) =>
    count(
      `pg_locks WHERE locktype = 'advisory' AND ((classid::bigint << 32) | objid::bigint) = ${lockKey(user)}`,
    );

  it("create_rehearsal holds THIS learner's advisory lock until the transaction ends, and not another's", async () => {
    await db.exec("BEGIN");
    try {
      await create(RACE, { course: "es", max: 3 });
      expect(await advisoryHeld(RACE)).toBeGreaterThan(0);
      expect(await advisoryHeld(P)).toBe(0);
    } finally {
      await db.exec("ROLLBACK");
    }
    // Released at the end of the transaction (it is a transaction-level lock), and the create rolled back with it.
    expect(await advisoryHeld(RACE)).toBe(0);
    expect(await activeCount(RACE, "es")).toBe(0);
  });

  it("the lock is taken BEFORE the count and the insert (a count read before the lock is a race)", () => {
    // The statements only: the header comment talks about the lock too.
    const sql = MIGRATION.replace(/--[^\n]*/g, "");
    const lock = sql.indexOf("pg_advisory_xact_lock");
    expect(lock).toBeGreaterThan(-1);
    expect(lock).toBeLessThan(sql.indexOf("SELECT count(*) INTO active_now"));
    expect(lock).toBeLessThan(sql.indexOf("INSERT INTO public.rehearsals"));
  });

  it("no other migration uses the 'rehearsals:' advisory namespace", () => {
    const dir = path.join(process.cwd(), "supabase/migrations");
    const used = readdirSync(dir)
      // These two share the key on purpose: the journey writers must serialise with create_rehearsal. An exact
      // allow-list: a looser filename match (any "_journey" file) would let a later migration take the key unseen.
      .filter((f) => f.endsWith(".sql") && f !== NEW_FILE && !JOURNEY_LOCK_SHARERS.includes(f))
      .filter((f) => /pg_advisory\w*\(hashtextextended\('rehearsals:/.test(read(f)));
    expect(used).toEqual([]);
  });
});

describe("the indexes", () => {
  it("the one-active unique index is gone and a plain partial lookup index replaces it", async () => {
    const { rows } = await db.query<{ indexname: string; indexdef: string }>(
      `SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'rehearsals' AND indexname LIKE 'rehearsals_%idx'`,
    );
    expect(rows.map((r) => r.indexname)).not.toContain("rehearsals_one_active_idx");
    const active = rows.find((r) => r.indexname === "rehearsals_active_idx");
    expect(active?.indexdef).not.toMatch(/UNIQUE/i);
    expect(active?.indexdef).toMatch(/\(user_id, course, event_date\)/);
    expect(active?.indexdef).toMatch(/WHERE \(?status = 'active'/);
  });

  it("the database itself no longer stops two active rows (the function is the rule now), so a direct insert is the only way past it", async () => {
    await asServer(() =>
      db.query(
        `INSERT INTO public.rehearsals (user_id, course, event_kind, counterpart, brief, free) VALUES ('${FREE}', 'en', 'meeting', 'x', '${brief}'::jsonb, false)`,
      ),
    );
    expect(await activeCount(FREE)).toBe(2);
  });
});

describe("the other writers address a rehearsal by id, never 'the' active one", () => {
  it("with several active, adjust, move, close and cancel each change exactly the one asked for", async () => {
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM public.rehearsals WHERE user_id = '${P}' AND course = 'en' AND status = 'active' ORDER BY id`,
    );
    const [a, b, c] = rows.map((r) => r.id) as [string, string, string];
    await asServer(async () => {
      await db.query(`SELECT public.move_rehearsal('${P}', '${a}', '2026-12-24')`);
      await db.query(
        `SELECT public.adjust_rehearsal('${P}', '${b}', 'meeting', NULL, 'a colleague', NULL, '${brief}'::jsonb)`,
      );
      await db.query(
        `SELECT public.close_rehearsal('${P}', '${c}', '{"choice":"well"}'::jsonb, 'Rehearsed a real conversation: it went well')`,
      );
    });
    const state = await db.query<{
      id: string;
      status: string;
      event_kind: string;
      event_date: string | null;
    }>(
      `SELECT id, status, event_kind, event_date::text FROM public.rehearsals WHERE id IN ('${a}','${b}','${c}')`,
    );
    const by = Object.fromEntries(state.rows.map((r) => [r.id, r]));
    expect(by[a]).toMatchObject({ status: "active", event_date: "2026-12-24" });
    expect(by[b]).toMatchObject({ status: "active", event_kind: "meeting", event_date: null });
    expect(by[c]).toMatchObject({ status: "done" });
    // close_stale_rehearsals touches only the ones that ran out of time.
    await asServer(() => db.query(`SELECT public.close_stale_rehearsals('${P}', '2027-01-15')`));
    const after = await db.query<{ id: string; status: string }>(
      `SELECT id, status FROM public.rehearsals WHERE id IN ('${a}','${b}')`,
    );
    const st = Object.fromEntries(after.rows.map((r) => [r.id, r.status]));
    expect(st[a]).toBe("done"); // 24 December + 7 days is before 15 January
    expect(st[b]).toBe("active"); // undated, created today: 30 days not up
  });
});
