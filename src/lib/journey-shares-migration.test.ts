/* eslint-disable @typescript-eslint/no-explicit-any -- jsonb rows are compared loosely */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashShareToken, newShareToken } from "./journey-share.server";

/**
 * Rehearsals v4, slice A5 (20261205110000_journey_shares.sql), EXECUTED in a real Postgres (PGlite) on top of the real
 * earlier migrations, called as the service role the way the server calls it. Every promise the privacy page makes about
 * the link is read back from the database here: lapse, replace, revoke, "never anything said", dates off, no client
 * access, housekeeping, removal with the journey or the account. Each scenario uses its own learner.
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
  "20261201100000_rehearsal_speaking_signals.sql",
  "20261202100000_rehearsal_hector_hard_mode.sql",
  "20261203100000_rehearsal_reply_pauses.sql",
  "20261204100000_rehearsals_several_active.sql",
  "20261205100000_journeys.sql",
];
const SHARES_FILE = "20261205110000_journey_shares.sql";
const SQL = read(SHARES_FILE);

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
  await db.exec(SQL);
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
const count = async (sql: string) =>
  Number((await db.query<{ n: string }>(`SELECT count(*)::text n FROM ${sql}`)).rows[0]!.n);
const ALL_ON = JSON.stringify({ stages: true, phrases: true, dates: true });

const fresh = async () => {
  const id = randomUUID();
  await db.exec(`INSERT INTO auth.users(id) VALUES ('${id}')`);
  return id;
};
const journeyFor = async (user: string, anchor: string | null = "2027-03-01") =>
  (
    await asServer(() =>
      db.query<{ id: string }>(
        `SELECT * FROM public.create_journey('${user}', 'quebec-move', 'fr', ${anchor ? `'${anchor}'` : "NULL"})`,
      ),
    )
  ).rows[0]!.id;
const step = async (user: string, journey: string, key: string) =>
  (
    await asServer(() =>
      db.query<{ id: string }>(
        `SELECT * FROM public.start_journey_step('${user}', '${journey}', '${key}', 'fr', 'housing', NULL, 'a landlord', '${brief}'::jsonb, false)`,
      ),
    )
  ).rows[0]!.id;
const run = (rehearsal: string, user: string, stage: string, hard = false) =>
  db.exec(
    `INSERT INTO public.rehearsal_runs (rehearsal_id, user_id, stage, persona, hard_mode)
     VALUES ('${rehearsal}', '${user}', '${stage}', '${hard ? "hector" : "alphonso"}', ${hard})`,
  );
const create = async (
  user: string,
  journey: string,
  hash: string,
  label = "Sam",
  include: string = ALL_ON,
) =>
  (
    await asServer(() =>
      db.query<{ s: Record<string, unknown> }>(
        `SELECT public.create_journey_share('${user}', '${journey}', '${hash}', '${label}', '${include}'::jsonb) AS s`,
      ),
    )
  ).rows[0]!.s;
const readShare = async (hash: string) =>
  (
    await asServer(() =>
      db.query<{ r: Record<string, any> | null }>(
        `SELECT public.read_journey_share('${hash}') AS r`,
      ),
    )
  ).rows[0]!.r;
const revoke = (user: string, journey: string) =>
  asServer(() => db.query(`SELECT public.revoke_journey_share('${user}', '${journey}')`));
const setShare = (hash: string, assignments: string) =>
  db.exec(`UPDATE public.journey_shares SET ${assignments} WHERE token_hash = '${hash}'`);

/** A learner with a journey and one shared link; returns the raw token too (only this test holds it). */
async function shared(opts: { label?: string; include?: string; anchor?: string | null } = {}) {
  const user = await fresh();
  const journey = await journeyFor(user, opts.anchor === undefined ? "2027-03-01" : opts.anchor);
  const { token, hash } = newShareToken();
  await create(user, journey, hash, opts.label ?? "Sam", opts.include ?? ALL_ON);
  return { user, journey, token, hash };
}

describe("a link that is not live reads as nothing, and every dead link reads the same", () => {
  it("unknown, expired, revoked and ended-journey reads all return NULL and are indistinguishable", async () => {
    const live = await shared();
    expect(await readShare(live.hash)).not.toBeNull();

    const expired = await shared();
    await setShare(expired.hash, "expires_at = now() - interval '1 minute'");
    const revoked = await shared();
    await revoke(revoked.user, revoked.journey);
    const ended = await shared();
    await asServer(() =>
      db.query(`SELECT public.end_journey('${ended.user}', '${ended.journey}')`),
    );
    const unknown = hashShareToken("never-issued");

    const answers = await Promise.all(
      [unknown, expired.hash, revoked.hash, ended.hash].map((h) => readShare(h)),
    );
    expect(answers).toEqual([null, null, null, null]);
    // The same raw answer too: not an empty object, not an error, not a different shape per case.
    const raw = await asServer(() =>
      db.query<{ r: string | null }>(
        `SELECT public.read_journey_share(h)::text AS r FROM unnest(ARRAY['${unknown}','${expired.hash}','${revoked.hash}','${ended.hash}']) AS h`,
      ),
    );
    expect(new Set(raw.rows.map((r) => r.r))).toEqual(new Set([null]));
  });

  it("the journey being active is checked on its own: an unrevoked link of a journey that is ended reads NULL", async () => {
    // end_journey also revokes, so the journey check is a second lock; set the status directly to prove it holds alone.
    const { journey, hash } = await shared();
    expect(await readShare(hash)).not.toBeNull();
    await db.exec(
      `UPDATE public.journeys SET status = 'ended', ended_at = now() WHERE id = '${journey}'`,
    );
    expect(
      await count(`public.journey_shares WHERE journey_id = '${journey}' AND revoked_at IS NULL`),
    ).toBe(1);
    expect(await readShare(hash)).toBeNull();
  });

  it("a NULL hash reads as nothing too", async () => {
    const r = await asServer(() =>
      db.query<{ r: unknown }>(`SELECT public.read_journey_share(NULL) AS r`),
    );
    expect(r.rows[0]!.r).toBeNull();
  });

  it("the lapse is fixed at 30 days from creation", async () => {
    const { hash } = await shared();
    const { rows } = await db.query<{ days: number }>(
      `SELECT extract(epoch FROM (expires_at - created_at)) / 86400 AS days FROM public.journey_shares WHERE token_hash = '${hash}'`,
    );
    expect(Number(rows[0]!.days)).toBeCloseTo(30, 3);
    // 29 days in: still live. 31 days in: gone. Not rolling: reading it does not move expires_at.
    await setShare(
      hash,
      "created_at = now() - interval '29 days', expires_at = now() + interval '1 day'",
    );
    expect(await readShare(hash)).not.toBeNull();
    const before = (
      await db.query<{ e: string }>(
        `SELECT expires_at::text e FROM public.journey_shares WHERE token_hash = '${hash}'`,
      )
    ).rows[0]!.e;
    await readShare(hash);
    const after = (
      await db.query<{ e: string }>(
        `SELECT expires_at::text e FROM public.journey_shares WHERE token_hash = '${hash}'`,
      )
    ).rows[0]!.e;
    expect(after).toBe(before);
    await setShare(hash, "expires_at = now() - interval '1 day'");
    expect(await readShare(hash)).toBeNull();
  });
});

describe("one live link per journey", () => {
  it("create replaces: a second create revokes the first (first read -> NULL, second -> object)", async () => {
    const { user, journey, hash } = await shared();
    const second = newShareToken();
    await create(user, journey, second.hash, "Lee");
    expect(await readShare(hash)).toBeNull();
    expect(await readShare(second.hash)).toMatchObject({ label: "Lee" });
    expect(
      await count(`public.journey_shares WHERE journey_id = '${journey}' AND revoked_at IS NULL`),
    ).toBe(1);
  });

  it("a raw second live row is refused by the index (the backstop under the function)", async () => {
    const { user, journey } = await shared();
    await expect(
      db.exec(
        `INSERT INTO public.journey_shares (journey_id, user_id, token_hash, include_stages, include_phrases, include_dates, expires_at)
         VALUES ('${journey}', '${user}', '${"c".repeat(64)}', true, true, true, now() + interval '1 day')`,
      ),
    ).rejects.toMatchObject({ code: "23505" });
  });

  it("revoke stops the link and can be repeated; live_journey_share follows", async () => {
    const { user, journey, hash } = await shared({ label: "Kim" });
    const live = await asServer(() =>
      db.query<{ s: Record<string, any> }>(
        `SELECT public.live_journey_share('${user}', '${journey}') AS s`,
      ),
    );
    expect(live.rows[0]!.s).toMatchObject({
      label: "Kim",
      include: { stages: true, phrases: true, dates: true },
    });
    expect(Object.keys(live.rows[0]!.s).sort()).toEqual(["expiresAt", "include", "label"]);
    await revoke(user, journey);
    await revoke(user, journey);
    expect(await readShare(hash)).toBeNull();
    const after = await asServer(() =>
      db.query<{ s: unknown }>(`SELECT public.live_journey_share('${user}', '${journey}') AS s`),
    );
    expect(after.rows[0]!.s).toBeNull();
  });

  it("an expired link is not the learner's live link", async () => {
    const { user, journey, hash } = await shared();
    await setShare(hash, "expires_at = now() - interval '1 minute'");
    const r = await asServer(() =>
      db.query<{ s: unknown }>(`SELECT public.live_journey_share('${user}', '${journey}') AS s`),
    );
    expect(r.rows[0]!.s).toBeNull();
  });

  it("another learner can neither create on, nor revoke, this journey", async () => {
    const { user, journey, hash } = await shared();
    const stranger = await fresh();
    await expect(create(stranger, journey, newShareToken().hash)).rejects.toMatchObject({
      code: "P0002",
    });
    await revoke(stranger, journey);
    expect(await readShare(hash)).not.toBeNull();
    const none = await asServer(() =>
      db.query<{ s: unknown }>(
        `SELECT public.live_journey_share('${stranger}', '${journey}') AS s`,
      ),
    );
    expect(none.rows[0]!.s).toBeNull();
    void user;
  });

  it("an ended journey cannot get a new link", async () => {
    const { user, journey } = await shared();
    await asServer(() => db.query(`SELECT public.end_journey('${user}', '${journey}')`));
    await expect(create(user, journey, newShareToken().hash)).rejects.toMatchObject({
      code: "P0002",
    });
  });

  it("refuses a malformed hash, an over-long or markup label, and an include that is not three booleans", async () => {
    const user = await fresh();
    const journey = await journeyFor(user);
    await expect(create(user, journey, "not-a-hash")).rejects.toMatchObject({ code: "23514" });
    await expect(create(user, journey, "d".repeat(64), "x".repeat(25))).rejects.toMatchObject({
      code: "23514",
    });
    await expect(create(user, journey, "d".repeat(64), "<b>x</b>")).rejects.toMatchObject({
      code: "23514",
    });
    await expect(
      create(user, journey, "d".repeat(64), "Sam", JSON.stringify({ stages: true })),
    ).rejects.toMatchObject({ code: "22023" });
    await expect(
      create(
        user,
        journey,
        "d".repeat(64),
        "Sam",
        JSON.stringify({ stages: "yes", phrases: true, dates: true }),
      ),
    ).rejects.toMatchObject({ code: "22023" });
    expect(await count(`public.journey_shares WHERE user_id = '${user}'`)).toBe(0);
  });
});

describe("the link stores a hash, and shows counts and flags only", () => {
  it("only the hash is stored: the token string appears in no column of any journey_* table", async () => {
    const { token, hash, journey, user } = await shared();
    await step(user, journey, "place");
    for (const table of ["journey_shares", "journeys", "journey_free_used"]) {
      const { rows } = await db.query<{ t: string }>(
        `SELECT row_to_json(x)::text AS t FROM public.${table} x`,
      );
      for (const r of rows) expect(r.t.includes(token), table).toBe(false);
    }
    const { rows } = await db.query<{ token_hash: string }>(
      `SELECT token_hash FROM public.journey_shares WHERE journey_id = '${journey}'`,
    );
    expect(rows[0]!.token_hash).toBe(hash);
    expect(hash).toBe(hashShareToken(token));
    // The raw token itself reads as nothing: only the hash opens the link.
    expect(await readShare(token)).toBeNull();
  });

  it("create returns no hash and no token", async () => {
    const user = await fresh();
    const journey = await journeyFor(user);
    const { token, hash } = newShareToken();
    const made = await create(user, journey, hash);
    expect(Object.keys(made).sort()).toEqual(["expiresAt", "include", "label"]);
    expect(JSON.stringify(made)).not.toContain(hash);
    expect(JSON.stringify(made)).not.toContain(token);
  });

  it("read returns counts and flags only: the result keys are exactly [anchor_date, include_phrases, include_stages, label, steps, template_id]", async () => {
    const { user, journey, hash } = await shared();
    const r1 = await step(user, journey, "place");
    await run(r1, user, "warmup");
    await db.exec(
      `INSERT INTO public.tutor_memory (user_id, course, kind, memory_key, text) VALUES ('${user}', 'fr', 'phrase', 'rehearsal:${r1}', 'my salary is 50k')`,
    );
    const got = (await readShare(hash))!;
    expect(Object.keys(got).sort()).toEqual([
      "anchor_date",
      "include_phrases",
      "include_stages",
      "label",
      "steps",
      "template_id",
    ]);
    expect(got.steps).toEqual([{ key: "place", stages_done: 1, started: true }]);
    expect(JSON.stringify(got)).not.toContain("50k");
    for (const s of got.steps)
      expect(Object.keys(s).sort()).toEqual(["key", "stages_done", "started"]);
  });

  it("dates off nulls anchor_date, dates on shows it (the toggle is applied inside the function)", async () => {
    const off = await shared({
      include: JSON.stringify({ stages: true, phrases: true, dates: false }),
    });
    expect((await readShare(off.hash))!.anchor_date).toBeNull();
    const on = await shared();
    expect((await readShare(on.hash))!.anchor_date).toBe("2027-03-01");
    const unsure = await shared({ anchor: null });
    expect((await readShare(unsure.hash))!.anchor_date).toBeNull();
  });

  it("hard-mode runs do not count as stages, and a stage run twice counts once", async () => {
    const { user, journey, hash } = await shared();
    const r = await step(user, journey, "place");
    await run(r, user, "warmup");
    await run(r, user, "warmup");
    await run(r, user, "hard_moments", true);
    expect((await readShare(hash))!.steps).toEqual([
      { key: "place", stages_done: 1, started: true },
    ]);
    await run(r, user, "conversation");
    await run(r, user, "hard_moments");
    expect((await readShare(hash))!.steps).toEqual([
      { key: "place", stages_done: 3, started: true },
    ]);
  });

  it("counts only this journey's rehearsals, and ordinary rehearsals never appear", async () => {
    const { user, journey, hash } = await shared();
    const other = await fresh();
    const otherJourney = await journeyFor(other);
    const theirs = await step(other, otherJourney, "place");
    await run(theirs, other, "warmup");
    await asServer(() =>
      db.query(
        `SELECT * FROM public.create_rehearsal('${user}', 'fr', 'interview', NULL, 'a manager', NULL, '${brief}'::jsonb, false)`,
      ),
    );
    expect((await readShare(hash))!.steps).toEqual([]);
  });

  it("the function never reads what the learner said (static: no tutor_memory, no SELECT * over the private tables)", () => {
    const body = SQL.slice(SQL.indexOf("CREATE FUNCTION public.read_journey_share"));
    const fn = body.slice(0, body.indexOf("REVOKE ALL ON FUNCTION public.read_journey_share"));
    expect(fn).not.toMatch(
      /tutor_memory|corrections|went_well|moments_shown|counterpart|worries|brief|outcome/,
    );
    expect(fn).not.toMatch(/SELECT\s+\*/i);
    expect(fn).not.toMatch(/\br\.\*|\brr\.\*/);
  });
});

describe("nobody but the server can touch it", () => {
  it("no client privileges: anon and authenticated can neither SELECT journey_shares nor EXECUTE any share function", async () => {
    const { user, journey, hash } = await shared();
    for (const role of ["authenticated", "anon"]) {
      await db.exec(`SET ROLE ${role}`);
      try {
        for (const q of [
          `SELECT * FROM public.journey_shares`,
          `SELECT token_hash FROM public.journey_shares`,
          `INSERT INTO public.journey_shares (journey_id, user_id, token_hash, include_stages, include_phrases, include_dates, expires_at) VALUES ('${journey}', '${user}', '${"e".repeat(64)}', true, true, true, now())`,
          `UPDATE public.journey_shares SET revoked_at = NULL`,
          `DELETE FROM public.journey_shares`,
          `SELECT public.read_journey_share('${hash}')`,
          `SELECT public.live_journey_share('${user}', '${journey}')`,
          `SELECT public.create_journey_share('${user}', '${journey}', '${"f".repeat(64)}', '', '${ALL_ON}'::jsonb)`,
          `SELECT public.revoke_journey_share('${user}', '${journey}')`,
          `SELECT public.prune_journey_shares()`,
        ]) {
          await expect(db.query(q), `${role}: ${q}`).rejects.toMatchObject({
            message: expect.stringContaining("permission denied"),
          });
        }
      } finally {
        await db.exec("RESET ROLE");
      }
    }
  });

  it("the table has row-level security on and no policy at all", async () => {
    const t = await db.query<{ rowsecurity: boolean }>(
      `SELECT relrowsecurity AS rowsecurity FROM pg_class WHERE oid = 'public.journey_shares'::regclass`,
    );
    expect(t.rows[0]!.rowsecurity).toBe(true);
    expect(await count(`pg_policies WHERE tablename = 'journey_shares'`)).toBe(0);
  });

  it("every function is SECURITY DEFINER with an empty search_path and granted to service_role only", async () => {
    const { rows } = await db.query<{
      proname: string;
      secdef: boolean;
      cfg: string[] | null;
      acl: string | null;
    }>(
      `SELECT proname, prosecdef AS secdef, proconfig AS cfg, proacl::text AS acl FROM pg_proc
        WHERE pronamespace = 'public'::regnamespace
          AND proname IN ('create_journey_share','revoke_journey_share','live_journey_share','read_journey_share','prune_journey_shares','end_journey','delete_journey')`,
    );
    expect(rows.map((r) => r.proname).sort()).toEqual([
      "create_journey_share",
      "delete_journey",
      "end_journey",
      "live_journey_share",
      "prune_journey_shares",
      "read_journey_share",
      "revoke_journey_share",
    ]);
    for (const r of rows) {
      expect(r.secdef, r.proname).toBe(true);
      expect(r.cfg, r.proname).toContain('search_path=""');
      expect(r.acl, r.proname).toMatch(/service_role=X/);
      expect(r.acl, r.proname).not.toMatch(/(^|[{,])(authenticated|anon)=/);
    }
  });

  it("the migration carries the no-client-grants marker and a guarded cron job", () => {
    expect(SQL).toContain("-- client-grants: none public.journey_shares");
    expect(SQL).toMatch(/to_regnamespace\('cron'\) IS NOT NULL/);
    expect(SQL).toContain("cron.schedule('journey-shares-prune'");
  });
});

describe("it goes when the journey or the account goes", () => {
  it("ending the journey revokes the link; the row stays until it is pruned", async () => {
    const { user, journey, hash } = await shared();
    await asServer(() => db.query(`SELECT public.end_journey('${user}', '${journey}')`));
    expect(await readShare(hash)).toBeNull();
    expect(
      await count(
        `public.journey_shares WHERE journey_id = '${journey}' AND revoked_at IS NOT NULL`,
      ),
    ).toBe(1);
  });

  it("deleting the journey removes its links", async () => {
    const { user, journey, hash } = await shared();
    await asServer(() => db.query(`SELECT public.delete_journey('${user}', '${journey}')`));
    expect(await readShare(hash)).toBeNull();
    expect(await count(`public.journey_shares WHERE journey_id = '${journey}'`)).toBe(0);
  });

  it("account delete cascades (the full seeded-user case is slice A6)", async () => {
    const { user, journey, hash } = await shared();
    await db.exec(`DELETE FROM auth.users WHERE id = '${user}'`);
    expect(await readShare(hash)).toBeNull();
    expect(
      await count(`public.journey_shares WHERE journey_id = '${journey}' OR user_id = '${user}'`),
    ).toBe(0);
  });
});

describe("housekeeping", () => {
  it("prune deletes only shares that expired more than 60 days ago", async () => {
    const old = await shared();
    const recent = await shared();
    const live = await shared();
    const justUnder = await shared();
    await setShare(old.hash, "expires_at = now() - interval '61 days'");
    await setShare(recent.hash, "expires_at = now() - interval '30 days'");
    await setShare(justUnder.hash, "expires_at = now() - interval '59 days'");
    const before = await count("public.journey_shares");
    const r = await asServer(() =>
      db.query<{ n: number }>(`SELECT public.prune_journey_shares() AS n`),
    );
    expect(Number(r.rows[0]!.n)).toBeGreaterThanOrEqual(1);
    const gone = (h: string) => count(`public.journey_shares WHERE token_hash = '${h}'`);
    expect(await gone(old.hash)).toBe(0);
    expect(await gone(recent.hash)).toBe(1);
    expect(await gone(justUnder.hash)).toBe(1);
    expect(await gone(live.hash)).toBe(1);
    expect(await count("public.journey_shares")).toBe(before - Number(r.rows[0]!.n));
  });

  it("a revoked link is pruned on the same clock (60 days after its expiry)", async () => {
    const x = await shared();
    await revoke(x.user, x.journey);
    await setShare(x.hash, "expires_at = now() - interval '70 days'");
    await asServer(() => db.query(`SELECT public.prune_journey_shares()`));
    expect(await count(`public.journey_shares WHERE token_hash = '${x.hash}'`)).toBe(0);
  });
});
