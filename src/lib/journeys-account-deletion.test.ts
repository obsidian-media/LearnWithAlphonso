/* eslint-disable @typescript-eslint/no-explicit-any -- rows and the stand-in client are compared loosely */
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asTestFns } from "./__testutils__/supabase-mock";
import { newShareToken } from "./journey-share.server";
import { checkNewFunctionGrants, checkNewTableGrants } from "./migration-grants";

/**
 * Rehearsals v4, slice A6: everything a learner's journey leaves in the database is (1) in the data export without a
 * secret, (2) gone when the account is deleted, and (3) closed to clients. The REAL migrations run in PGlite, and the
 * REAL exportMyData and deleteMyAccount run against a small client that sends their queries to that database (as the
 * signed-in role under RLS, or as the service role), so a table dropped from the export, a cascade dropped from a
 * foreign key, or a privilege granted to a client turns a test red instead of hiding behind a mock.
 */
const h = vi.hoisted(() => ({
  userFrom: null as null | ((userId: string, table: string) => unknown),
  adminFrom: null as null | ((table: string) => unknown),
  deleteUser: null as null | ((id: string) => Promise<{ error: null | { code: string } }>),
  signedIn: "",
}));

vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validator: ((d: unknown) => unknown) | undefined;
    const builder = {
      middleware: () => builder,
      inputValidator: (v: (d: unknown) => unknown) => {
        validator = v;
        return builder;
      },
      handler:
        (fn: (opts: { data: unknown; context: unknown }) => unknown) =>
        async (opts: { data?: unknown; context?: unknown } = {}) =>
          fn({ data: validator ? validator(opts.data) : opts.data, context: opts.context ?? {} }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (t: string) => h.adminFrom!(t),
    auth: {
      getUser: async () => ({ data: { user: { id: h.signedIn } }, error: null }),
      admin: {
        getUserById: async (id: string) => ({
          data: { user: { id, identities: [{ provider: "email" }], app_metadata: {} } },
          error: null,
        }),
        deleteUser: (id: string) => h.deleteUser!(id),
      },
    },
  },
}));

const account = await import("./account.functions");
const { exportMyData, deleteMyAccount } = asTestFns({
  exportMyData: account.exportMyData,
  deleteMyAccount: account.deleteMyAccount,
});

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
];
/** Every migration that talks about journeys (a table, a function or a column), found by reading all of them. */
const JOURNEY_FILES = readdirSync(path.join(process.cwd(), "supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .filter((f) => /public\.journey|journey_[a-z]|\bjourneys\b/i.test(read(f)));
// A later journey migration is applied too, after the fixed base, so its tables take part in every check below.
for (const f of JOURNEY_FILES) if (!MIGRATIONS.includes(f)) MIGRATIONS.push(f);
const JOURNEY_SQL = JOURNEY_FILES.map(read).join("\n");

/** Every table the two journey migrations create, read from the SQL so a new one cannot be forgotten here. */
const JOURNEY_TABLES = [
  ...JOURNEY_SQL.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?public\.([a-z_]+)\s*\(/gi),
].map((m) => m[1]!);
/** The tables a journey touches without creating them (journey columns on rehearsals; recap lines in tutor_memory). */
const RELATED_TABLES = ["rehearsals", "rehearsal_runs", "rehearsal_free_used", "tutor_memory"];
const REAL_TABLES = new Set([...JOURNEY_TABLES, ...RELATED_TABLES]);

let db: PGlite;
let chain: Promise<unknown> = Promise.resolve();
/** One statement at a time: the role switch below is connection-wide, and the export reads tables in parallel. */
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
  const next = chain.then(fn, fn);
  chain = next.catch(() => undefined);
  return next;
};
const asRole = <T>(role: string, uid: string | null, fn: () => Promise<T>) =>
  serial(async () => {
    await db.exec(`SET ROLE ${role}`);
    try {
      if (uid) await db.query("SELECT set_config('app.uid', $1, false)", [uid]);
      return await fn();
    } finally {
      await db.exec("RESET ROLE");
    }
  });

type Result = {
  data: unknown[] | null;
  error: { message: string; code?: string } | null;
  count: number | null;
};

/** The query builder exportMyData and deleteMyAccount use, sending SELECT and DELETE to the real database. */
function client(role: "authenticated" | "service_role", uid: string | null) {
  return (table: string) => {
    let op: "select" | "delete" | "upsert" = "select";
    let cols = "*";
    const eqs: [string, string][] = [];
    let or: string[] = [];
    let range: [number, number] | null = null;
    const exec = async (): Promise<Result> => {
      // Tables this suite does not create are not part of the question; they answer "no rows" like an empty table.
      if (!REAL_TABLES.has(table)) {
        stubbed.add(table);
        return { data: [], error: null, count: 0 };
      }
      const where: string[] = [];
      const params: string[] = [];
      for (const [c, v] of eqs) {
        params.push(v);
        where.push(`"${c}" = $${params.length}::uuid`);
      }
      if (or.length) {
        const parts = or.map((p) => {
          const [c, , v] = p.split(".");
          params.push(v!);
          return `"${c}" = $${params.length}::uuid`;
        });
        where.push(`(${parts.join(" OR ")})`);
      }
      const w = where.length ? ` WHERE ${where.join(" AND ")}` : "";
      return asRole(role, uid, async () => {
        try {
          if (op === "delete") {
            await db.query(`DELETE FROM public."${table}"${w}`, params);
            return { data: null, error: null, count: null };
          }
          const total = Number(
            (
              await db.query<{ n: string }>(
                `SELECT count(*)::text n FROM public."${table}"${w}`,
                params,
              )
            ).rows[0]!.n,
          );
          const page = range ? ` OFFSET ${range[0]} LIMIT ${range[1] - range[0] + 1}` : "";
          const rows = (
            await db.query(`SELECT ${cols} FROM public."${table}"${w} ORDER BY 1${page}`, params)
          ).rows;
          return { data: rows, error: null, count: total };
        } catch (e) {
          return { data: null, error: { message: (e as Error).message }, count: null };
        }
      });
    };
    const b: any = {
      select: (c: string) => ((cols = c), b),
      delete: () => ((op = "delete"), b),
      upsert: () => ((op = "upsert"), b),
      eq: (c: string, v: string) => (eqs.push([c, v]), b),
      or: (clause: string) => ((or = clause.split(",")), b),
      range: (a: number, z: number) => ((range = [a, z]), b),
      maybeSingle: async () => ({ data: null, error: null }),
      then: (ok: (r: Result) => unknown, bad?: (e: unknown) => unknown) => exec().then(ok, bad),
    };
    return b;
  };
}
const stubbed = new Set<string>();
const authedClient = (uid: string) => ({ from: client("authenticated", uid) });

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
  // The account's removal: the auth server deleting the auth.users row (it is not a table the service role can write).
  h.deleteUser = (id) =>
    serial(async () => {
      await db.query("DELETE FROM auth.users WHERE id = $1::uuid", [id]);
      return { error: null };
    });
  h.adminFrom = client("service_role", null);
}, 120_000);
afterAll(async () => {
  await db.close();
});
beforeEach(() => {
  stubbed.clear();
});

const brief = JSON.stringify({ setting: "x" });
const count = async (sql: string) =>
  Number((await db.query<{ n: string }>(`SELECT count(*)::text n FROM ${sql}`)).rows[0]!.n);
const asServer = <T>(fn: () => Promise<T>) => asRole("service_role", null, fn);

type Seeded = {
  user: string;
  journey: string;
  rehearsals: string[];
  token: string;
  hash: string;
  memoryLines: string[];
};
/** A learner with a journey, two journey rehearsals with runs, a share link, the free marker and recap lines. */
async function seed(): Promise<Seeded> {
  const user = randomUUID();
  await db.exec(`INSERT INTO auth.users(id) VALUES ('${user}')`);
  const journey = (
    await asServer(() =>
      db.query<{ id: string }>(
        `SELECT * FROM public.create_journey('${user}', 'quebec-move', 'fr', '2027-03-01')`,
      ),
    )
  ).rows[0]!.id;
  const rehearsals: string[] = [];
  for (const [i, key] of ["place", "bank"].entries()) {
    const id = (
      await asServer(() =>
        db.query<{ id: string }>(
          `SELECT * FROM public.start_journey_step('${user}', '${journey}', '${key}', 'fr', 'housing', NULL, 'a landlord', '${brief}'::jsonb, ${i === 0})`,
        ),
      )
    ).rows[0]!.id;
    rehearsals.push(id);
    for (const stage of ["warmup", "conversation", "hard_moments"]) {
      await db.exec(
        `INSERT INTO public.rehearsal_runs (rehearsal_id, user_id, stage, persona, hard_mode)
         VALUES ('${id}', '${user}', '${stage}', 'alphonso', false)`,
      );
    }
  }
  const { token, hash } = newShareToken();
  await asServer(() =>
    db.query(
      `SELECT public.create_journey_share('${user}', '${journey}', '${hash}', 'Sam', '{"stages":true,"phrases":true,"dates":true}'::jsonb)`,
    ),
  );
  const memoryLines = rehearsals.map((id) => `rehearsal:${id}`);
  for (const key of memoryLines) {
    await db.exec(
      `INSERT INTO public.tutor_memory (user_id, course, kind, memory_key, text)
       VALUES ('${user}', 'fr', 'phrase', '${key}', 'a recap line')`,
    );
  }
  return { user, journey, rehearsals, token, hash, memoryLines };
}

const JOURNEY_ROW_TABLES: [string, string][] = [
  ["journeys", "user_id"],
  ["journey_free_used", "user_id"],
  ["journey_shares", "user_id"],
  ["rehearsals", "user_id"],
  ["rehearsal_runs", "user_id"],
];
const rowsOf = async (user: string) => {
  const out: Record<string, number> = {};
  for (const [table, col] of JOURNEY_ROW_TABLES)
    out[table] = await count(`public.${table} WHERE ${col} = '${user}'`);
  return out;
};

describe("the export", () => {
  it("lists every table the journey migrations create, with the share link read through explicit columns", () => {
    for (const t of ["journey_free_used", "journey_shares", "journeys"])
      expect(JOURNEY_TABLES, t).toContain(t);
    const userIdTables: readonly string[] = account.USER_ID_EXPORT_TABLES;
    expect(userIdTables).toContain("journeys");
    expect(userIdTables).toContain("journey_free_used");
    for (const t of RELATED_TABLES) expect(userIdTables, t).toContain(t);
    const shares = account.SERVICE_SCOPED_EXPORT_TABLES.find(
      (e) => e.table === "journey_shares",
    ) as any;
    expect(shares.column).toBe("user_id");
    expect(shares.columns.split(",").map((c: string) => c.trim())).toEqual([
      "id",
      "journey_id",
      "label",
      "include_stages",
      "include_phrases",
      "include_dates",
      "created_at",
      "expires_at",
      "revoked_at",
    ]);
    // Every journey table is exported by SOME list; a new journey table that no list names fails here.
    const named = new Set<string>([
      ...userIdTables,
      ...account.SERVICE_SCOPED_EXPORT_TABLES.map((e) => e.table),
    ]);
    for (const t of JOURNEY_TABLES) expect(named.has(t), t).toBe(true);
  });

  it("returns every journey row of the learner, none of anyone else's, and no secret", async () => {
    const a = await seed();
    const b = await seed();
    h.signedIn = a.user;
    const out = await exportMyData({
      context: { supabase: authedClient(a.user), userId: a.user, claims: {}, accessToken: "t" },
    });
    const tables = JSON.parse(out.tables);
    // The tables this suite really created answered from the database, not from a stub.
    for (const t of REAL_TABLES) expect(stubbed.has(t), `${t} was stubbed`).toBe(false);

    expect(tables.journeys.map((r: any) => r.id)).toEqual([a.journey]);
    expect(tables.journey_free_used.map((r: any) => r.user_id)).toEqual([a.user]);
    expect(tables.rehearsals.map((r: any) => r.id).sort()).toEqual([...a.rehearsals].sort());
    expect(tables.rehearsals.every((r: any) => r.journey_id === a.journey)).toBe(true);
    expect(tables.rehearsal_runs).toHaveLength(6);
    expect(tables.tutor_memory.map((r: any) => r.memory_key).sort()).toEqual(
      [...a.memoryLines].sort(),
    );
    expect(tables.journey_shares).toHaveLength(1);
    expect(Object.keys(tables.journey_shares[0]).sort()).toEqual(
      [
        "id",
        "journey_id",
        "label",
        "include_stages",
        "include_phrases",
        "include_dates",
        "created_at",
        "expires_at",
        "revoked_at",
      ].sort(),
    );
    expect(tables.journey_shares[0].journey_id).toBe(a.journey);

    // export never contains a token hash (or the token): not in the share row, not anywhere in the output.
    for (const secret of [a.hash, a.token, b.hash, b.token])
      expect(out.tables).not.toContain(secret);
    expect(out.tables).not.toContain("token_hash");
    // Nothing of the other learner's journey.
    for (const other of [b.user, b.journey, ...b.rehearsals])
      expect(out.tables).not.toContain(other);
  });
});

describe("account deletion", () => {
  it("deleteMyAccount removes every journey row of the learner (pre-delete as the caller, then the service-role delete) and only theirs", async () => {
    const a = await seed();
    const b = await seed();
    expect(await rowsOf(a.user)).toEqual({
      journeys: 1,
      journey_free_used: 1,
      journey_shares: 1,
      rehearsals: 2,
      rehearsal_runs: 6,
    });
    const keep = await rowsOf(b.user);
    h.signedIn = a.user;
    const result = await deleteMyAccount({
      data: { confirm: "DELETE" },
      context: { supabase: authedClient(a.user), userId: a.user, claims: {}, accessToken: "t" },
    });
    expect(result.deleted).toBe(true);
    expect(await rowsOf(a.user)).toEqual({
      journeys: 0,
      journey_free_used: 0,
      journey_shares: 0,
      rehearsals: 0,
      rehearsal_runs: 0,
    });
    expect(await count(`public.journey_shares WHERE journey_id = '${a.journey}'`)).toBe(0);
    // The recap lines are keyed by user, so they go with the account too (the cascade, not delete_journey).
    expect(await count(`public.tutor_memory WHERE user_id = '${a.user}'`)).toBe(0);
    expect(await rowsOf(b.user)).toEqual(keep);
    expect(await count(`public.tutor_memory WHERE user_id = '${b.user}'`)).toBe(2);
  });

  it("the service-role path alone (the staff delete) leaves zero rows too, and the other learner's rows stay", async () => {
    const a = await seed();
    const b = await seed();
    const keep = await rowsOf(b.user);
    // staffDeleteUser and adminDeleteReportedUser call exactly this: supabaseAdmin.auth.admin.deleteUser.
    expect((await h.deleteUser!(a.user)).error).toBeNull();
    for (const n of Object.values(await rowsOf(a.user))) expect(n).toBe(0);
    expect(await count(`public.tutor_memory WHERE user_id = '${a.user}'`)).toBe(0);
    expect(await rowsOf(b.user)).toEqual(keep);
  });

  it("the caller's own pre-delete cannot be what removes them: no journey table is listed, and the client has no DELETE", async () => {
    const pre: readonly string[] = account.USER_DELETE_TABLES;
    for (const t of JOURNEY_TABLES) expect(pre, t).not.toContain(t);
    for (const t of JOURNEY_TABLES) {
      const r = await db.query<{ ok: boolean }>(
        `SELECT has_table_privilege('authenticated', 'public.${t}', 'DELETE') AS ok`,
      );
      expect(r.rows[0]!.ok, t).toBe(false);
    }
  });

  it("every foreign key from a journey table to auth.users or to a journey is ON DELETE CASCADE", async () => {
    const r = await db.query<{ child: string; parent: string; del: string }>(
      `
      SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent, c.confdeltype AS del
      FROM pg_constraint c
      WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
        AND c.conrelid::regclass::text = ANY($1)`,
      [JOURNEY_TABLES],
    );
    const refs = r.rows.map((x) => `${x.child}->${x.parent}:${x.del}`);
    for (const known of [
      "journeys->auth.users:c",
      "journey_free_used->auth.users:c",
      "journey_shares->auth.users:c",
      "journey_shares->journeys:c",
    ])
      expect(refs, known).toContain(known);
    // Any foreign key of any journey table (a later one too) must cascade.
    expect(r.rows.filter((x) => x.del !== "c")).toEqual([]);
    // And the journey columns on rehearsals cascade from the journey.
    const j = await db.query<{ del: string }>(`
      SELECT c.confdeltype AS del FROM pg_constraint c
      WHERE c.contype = 'f' AND c.conrelid = 'public.rehearsals'::regclass AND c.confrelid = 'public.journeys'::regclass`);
    expect(j.rows.map((x) => x.del)).toEqual(["c"]);
  });

  it("recap lines of a deleted journey are removed by delete_journey, not by the account path (parity with rehearsals)", async () => {
    const a = await seed();
    await asServer(() => db.query(`SELECT public.delete_journey('${a.user}', '${a.journey}')`));
    expect(await count(`public.tutor_memory WHERE user_id = '${a.user}'`)).toBe(0);
    expect(await count(`public.journey_shares WHERE journey_id = '${a.journey}'`)).toBe(0);
    // The marker stays until the account goes.
    expect(await count(`public.journey_free_used WHERE user_id = '${a.user}'`)).toBe(1);
  });
});

describe("usage counts", () => {
  it("write ops_events rows with a null user id and one closed-list label: no account, email, journey, token or step key", async () => {
    const a = await seed();
    const rows: any[] = [];
    h.adminFrom = (table: string) => ({
      insert: async (row: unknown) => {
        if (table === "ops_events") rows.push(row);
        return { error: null };
      },
    });
    try {
      const { recordJourneyUsage, JOURNEY_USAGE_EVENTS } = await import("./journey-usage.server");
      const label: Record<string, Record<string, string>> = {
        journey_started: { course: "fr" },
        journey_ended: { reason: "finished" },
        journey_date: { mode: "set" },
        journey_step_started: { position: "2" },
        journey_step_finished: { position: "2" },
        journey_paywall: { reason: "journey_pro" },
        journey_share: { action: "created" },
      };
      expect(Object.keys(label).sort()).toEqual([...JOURNEY_USAGE_EVENTS].sort());
      for (const e of JOURNEY_USAGE_EVENTS) await recordJourneyUsage(e, label[e] as never);
      expect(rows).toHaveLength(JOURNEY_USAGE_EVENTS.length);
      for (const row of rows) {
        expect(row.user_id, row.event).toBeNull();
        expect(Object.keys(row.detail), row.event).toHaveLength(1);
        const text = JSON.stringify(row);
        for (const secret of [a.user, a.journey, a.token, a.hash, "place", "bank", "@"])
          expect(text, `${row.event} leaks ${secret}`).not.toContain(secret);
      }
    } finally {
      h.adminFrom = client("service_role", null);
    }
  });
});

describe("privilege guards", () => {
  const FUNCTIONS = [
    ...JOURNEY_SQL.matchAll(/CREATE (?:OR REPLACE )?FUNCTION public\.([a-z_]+)\(/gi),
  ].map((m) => m[1]!);

  it("finds the tables and functions (a silently empty scan would pass everything)", () => {
    expect(JOURNEY_FILES.length).toBeGreaterThanOrEqual(2);
    expect(JOURNEY_TABLES.length).toBeGreaterThanOrEqual(3);
    expect(new Set(FUNCTIONS).size).toBeGreaterThanOrEqual(13);
    expect(FUNCTIONS).toContain("read_journey_share");
  });

  it("no client can write a journey table, and journey_shares is closed to clients entirely", async () => {
    for (const t of JOURNEY_TABLES) {
      for (const role of ["anon", "authenticated"]) {
        for (const priv of ["INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER"]) {
          const r = await db.query<{ ok: boolean }>(
            `SELECT has_table_privilege('${role}', 'public.${t}', '${priv}') AS ok`,
          );
          expect(r.rows[0]!.ok, `${role} ${priv} on ${t}`).toBe(false);
        }
      }
      const anon = await db.query<{ ok: boolean }>(
        `SELECT has_table_privilege('anon', 'public.${t}', 'SELECT') AS ok`,
      );
      expect(anon.rows[0]!.ok, `anon SELECT on ${t}`).toBe(false);
      const authed = await db.query<{ ok: boolean }>(
        `SELECT has_table_privilege('authenticated', 'public.${t}', 'SELECT') AS ok`,
      );
      // Own-row reads for the learner's own two tables; nothing at all for the share links (no token_hash reachable).
      expect(authed.rows[0]!.ok, `authenticated SELECT on ${t}`).toBe(t !== "journey_shares");
      const server = await db.query<{ ok: boolean }>(
        `SELECT has_table_privilege('service_role', 'public.${t}', 'SELECT') AS ok`,
      );
      expect(server.rows[0]!.ok, `service_role SELECT on ${t}`).toBe(true);
      const rls = await db.query<{ on: boolean }>(
        `SELECT relrowsecurity AS on FROM pg_class WHERE oid = 'public.${t}'::regclass`,
      );
      expect(rls.rows[0]!.on, `RLS on ${t}`).toBe(true);
    }
  });

  it("a signed-in learner reads only their own journey rows", async () => {
    const a = await seed();
    const b = await seed();
    const mine = await asRole("authenticated", a.user, () =>
      db.query<{ user_id: string }>("SELECT user_id FROM public.journeys"),
    );
    expect(mine.rows.map((r) => r.user_id)).toEqual([a.user]);
    const marker = await asRole("authenticated", b.user, () =>
      db.query<{ user_id: string }>("SELECT user_id FROM public.journey_free_used"),
    );
    expect(marker.rows.map((r) => r.user_id)).toEqual([b.user]);
  });

  it("every journey function is SECURITY DEFINER with an empty search_path and callable by service_role only", async () => {
    const r = await db.query<{
      proname: string;
      secdef: boolean;
      cfg: string[] | null;
      srv: boolean;
      anon: boolean;
      authed: boolean;
    }>(
      `SELECT p.proname, p.prosecdef AS secdef, p.proconfig AS cfg,
              has_function_privilege('service_role', p.oid, 'EXECUTE') AS srv,
              has_function_privilege('anon', p.oid, 'EXECUTE') AS anon,
              has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authed
       FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = ANY($1)`,
      [[...new Set(FUNCTIONS)]],
    );
    expect(new Set(r.rows.map((x) => x.proname))).toEqual(new Set(FUNCTIONS));
    for (const f of r.rows) {
      expect(f.secdef, `${f.proname} SECURITY DEFINER`).toBe(true);
      expect(
        (f.cfg ?? []).some((c) => /^search_path=("")?$/.test(c)),
        `${f.proname} search_path`,
      ).toBe(true);
      expect(f.srv, `${f.proname} service_role`).toBe(true);
      expect(f.anon, `${f.proname} anon`).toBe(false);
      expect(f.authed, `${f.proname} authenticated`).toBe(false);
    }
  });

  it("the share reader refuses a signed-in client even with a real hash", async () => {
    const a = await seed();
    await expect(
      asRole("authenticated", a.user, () =>
        db.query(`SELECT public.read_journey_share('${a.hash}')`),
      ),
    ).rejects.toThrow(/permission denied/i);
    await expect(
      asRole("authenticated", a.user, () =>
        db.query("SELECT token_hash FROM public.journey_shares"),
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it("the repo's own grant checkers accept both journey migrations, and the journey SQL never touches pg_net", () => {
    for (const f of JOURNEY_FILES) {
      expect(checkNewTableGrants(read(f)), f).toEqual([]);
      expect(checkNewFunctionGrants(read(f)), f).toEqual([]);
    }
    expect(JOURNEY_SQL).not.toMatch(/\bnet\.http|pg_net|net\.\w+\(/i);
  });
});
