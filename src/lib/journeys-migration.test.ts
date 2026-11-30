import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Rehearsals v4, slice A1 (20261205100000_journeys.sql), EXECUTED in a real Postgres (PGlite), built on the real earlier
 * migrations: the tables, the cap predicate, the close exemption and every journey function. The functions are called
 * as the service role, the way the server calls them (a green text test has hidden a broken function before).
 * Every scenario uses its own learner, so no test depends on another's leftovers.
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
];
const NEW_FILE = "20261205100000_journeys.sql";
const MIGRATION = read(NEW_FILE);

/** The learner's own calendar day for the close tests. */
const TODAY = "2026-12-20";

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
  await db.exec(MIGRATION);
}, 120_000);
afterAll(async () => {
  await db.close();
});

const fresh = async () => {
  const id = randomUUID();
  await db.exec(`INSERT INTO auth.users(id) VALUES ('${id}')`);
  return id;
};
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

type Journey = {
  id: string;
  status: string;
  anchor_date: string | null;
  skipped_steps: string[];
  ended_at: string | null;
};
const createRehearsal = (user: string, max: number | undefined, course = "fr") =>
  asServer(() =>
    db.query<{ id: string; journey_id: string | null; status: string }>(
      `SELECT * FROM public.create_rehearsal('${user}', '${course}', 'interview', NULL, 'a manager', NULL, '${brief}'::jsonb, false${max === undefined ? "" : `, ${max}`})`,
    ),
  );
const createJourney = async (user: string, course = "fr") =>
  (
    await asServer(() =>
      db.query<Journey>(
        `SELECT * FROM public.create_journey('${user}', 'quebec-move', '${course}', NULL)`,
      ),
    )
  ).rows[0]!;
const startStep = (
  user: string,
  journey: string,
  step: string,
  opts: { free?: boolean; date?: string | null } = {},
) =>
  asServer(() =>
    db.query<{ id: string; journey_id: string; journey_step: string; free: boolean }>(
      `SELECT * FROM public.start_journey_step('${user}', '${journey}', '${step}', 'fr', 'housing', ${opts.date ? `'${opts.date}'` : "NULL"}, 'a landlord', '${brief}'::jsonb, ${opts.free ? "true" : "false"})`,
    ),
  );
/** A journey row written directly (the cap must never look at it). */
const insertJourneyRow = (user: string, journey: string, step: string) =>
  asServer(() =>
    db.query(
      `INSERT INTO public.rehearsals (user_id, course, event_kind, counterpart, brief, free, journey_id, journey_step)
       VALUES ('${user}', 'fr', 'housing', 'x', '${brief}'::jsonb, false, '${journey}', '${step}')`,
    ),
  );
const addRun = (rehearsal: string, user: string, stage: string, hard = false) =>
  asServer(() =>
    db.query(
      `INSERT INTO public.rehearsal_runs (rehearsal_id, user_id, stage, persona, hard_mode)
       VALUES ('${rehearsal}', '${user}', '${stage}', '${hard ? "hector" : "alphonso"}', ${hard})`,
    ),
  );
const finish = async (rehearsal: string, user: string) => {
  for (const stage of ["warmup", "conversation", "hard_moments"])
    await addRun(rehearsal, user, stage);
};
const statusOf = async (id: string) =>
  (await db.query<{ status: string }>(`SELECT status FROM public.rehearsals WHERE id = '${id}'`))
    .rows[0]!.status;
const closeStale = (user: string) =>
  asServer(() => db.query(`SELECT public.close_stale_rehearsals('${user}', '${TODAY}')`));
const setRow = (id: string, assignments: string) =>
  db.exec(`UPDATE public.rehearsals SET ${assignments} WHERE id = '${id}'`);

describe("the cap ignores journey rows", () => {
  it("cap 3: two ordinary + five journey active rows still allow a 3rd ordinary one, and a 4th is refused", async () => {
    const u = await fresh();
    await createRehearsal(u, 3);
    await createRehearsal(u, 3);
    const j = await createJourney(u);
    for (const step of ["place", "bank", "phone", "doctor", "school"]) {
      await insertJourneyRow(u, j.id, step);
    }
    expect(await count(`public.rehearsals WHERE user_id = '${u}' AND status = 'active'`)).toBe(7);
    const third = await createRehearsal(u, 3);
    expect(third.rows[0]!.journey_id).toBeNull();
    await expect(createRehearsal(u, 3)).rejects.toMatchObject({
      code: "23505",
      message: expect.stringContaining("rehearsal_active_limit"),
    });
  });

  it("three ordinary rows and no journey row: the 4th is refused (the cap itself is unchanged)", async () => {
    const u = await fresh();
    for (let i = 0; i < 3; i++) await createRehearsal(u, 3);
    await expect(createRehearsal(u, 3)).rejects.toMatchObject({ code: "23505" });
  });

  it("closed and cancelled rows never count, another learner's rows never count", async () => {
    const u = await fresh();
    const other = await fresh();
    for (let i = 0; i < 3; i++) await createRehearsal(u, 3);
    await createRehearsal(other, 3);
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM public.rehearsals WHERE user_id = '${u}' ORDER BY id`,
    );
    await asServer(async () => {
      await db.query(`SELECT public.cancel_rehearsal('${u}', '${rows[0]!.id}')`);
      await db.query(
        `SELECT public.close_rehearsal('${u}', '${rows[1]!.id}', '{"choice":"well"}'::jsonb, 'Rehearsed a real conversation: it went well')`,
      );
    });
    await createRehearsal(u, 3);
    await createRehearsal(u, 3);
    await expect(createRehearsal(u, 3)).rejects.toMatchObject({ code: "23505" });
  });

  it("the old call without a cap still means cap 1", async () => {
    const u = await fresh();
    await createRehearsal(u, undefined);
    await expect(createRehearsal(u, undefined)).rejects.toMatchObject({ code: "23505" });
  });

  it("a journey row does not count against cap 1 either (a free learner can still start a plain rehearsal)", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    await startStep(u, j.id, "place");
    const made = await createRehearsal(u, 1);
    expect(made.rows[0]!.journey_id).toBeNull();
    await expect(createRehearsal(u, 1)).rejects.toMatchObject({ code: "23505" });
  });
});

describe("start_journey_step", () => {
  it("is never refused by the cap: a learner with 3 ordinary active rehearsals still starts a step", async () => {
    const u = await fresh();
    for (let i = 0; i < 3; i++) await createRehearsal(u, 3);
    const j = await createJourney(u);
    const made = await startStep(u, j.id, "place");
    expect(made.rows[0]).toMatchObject({ journey_id: j.id, journey_step: "place" });
  });

  it("opens one rehearsal at a time: a second step is refused until the first has three stages done", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const first = (await startStep(u, j.id, "place")).rows[0]!;
    await expect(startStep(u, j.id, "bank")).rejects.toMatchObject({
      code: "P0001",
      message: expect.stringContaining("unfinished_step"),
    });
    await addRun(first.id, u, "warmup");
    await addRun(first.id, u, "conversation");
    await expect(startStep(u, j.id, "bank")).rejects.toMatchObject({ code: "P0001" });
    await addRun(first.id, u, "hard_moments");
    // The finished step stays ACTIVE (waiting for its real date) and does not block the next one.
    expect(await statusOf(first.id)).toBe("active");
    expect((await startStep(u, j.id, "bank")).rows[0]!.journey_step).toBe("bank");
  });

  it("a stage counts once however many runs it has (three runs of one stage are not three stages)", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const first = (await startStep(u, j.id, "place")).rows[0]!;
    await addRun(first.id, u, "warmup");
    await addRun(first.id, u, "warmup");
    await addRun(first.id, u, "warmup");
    await expect(startStep(u, j.id, "bank")).rejects.toMatchObject({
      message: expect.stringContaining("unfinished_step"),
    });
  });

  it("a hard-mode run is not a stage: it never unlocks the next step", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const first = (await startStep(u, j.id, "place")).rows[0]!;
    await addRun(first.id, u, "hard_moments", true);
    await expect(startStep(u, j.id, "bank")).rejects.toMatchObject({
      message: expect.stringContaining("unfinished_step"),
    });
    // Two real stages plus the hard-mode run of the third stage is still two stages.
    await addRun(first.id, u, "warmup");
    await addRun(first.id, u, "conversation");
    await expect(startStep(u, j.id, "bank")).rejects.toMatchObject({
      message: expect.stringContaining("unfinished_step"),
    });
    await addRun(first.id, u, "hard_moments");
    await startStep(u, j.id, "bank");
  });

  it("the same step twice is a 23505 on the one-active-per-step index, finished or not", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const first = (await startStep(u, j.id, "place")).rows[0]!;
    await expect(startStep(u, j.id, "place")).rejects.toMatchObject({
      code: "23505",
      message: expect.stringContaining("rehearsals_journey_step_active_idx"),
    });
    await finish(first.id, u);
    await expect(startStep(u, j.id, "place")).rejects.toMatchObject({ code: "23505" });
  });

  it("a step whose rehearsal was cancelled can be started again", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const first = (await startStep(u, j.id, "place")).rows[0]!;
    await asServer(() => db.query(`SELECT public.cancel_rehearsal('${u}', '${first.id}')`));
    expect((await startStep(u, j.id, "place")).rows[0]!.id).not.toBe(first.id);
  });

  it("refuses a malformed step key", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    for (const bad of ["Place", "1place", "a-b", "", "a".repeat(25)]) {
      await expect(startStep(u, j.id, bad)).rejects.toMatchObject({ code: "22023" });
    }
  });

  it("wrong owner, unknown id and an ended journey all raise journey_not_found (P0002)", async () => {
    const u = await fresh();
    const stranger = await fresh();
    const j = await createJourney(u);
    await expect(startStep(stranger, j.id, "phone")).rejects.toMatchObject({
      code: "P0002",
      message: expect.stringContaining("journey_not_found"),
    });
    await expect(startStep(u, randomUUID(), "phone")).rejects.toMatchObject({ code: "P0002" });
    await asServer(() => db.query(`SELECT public.end_journey('${u}', '${j.id}')`));
    await expect(startStep(u, j.id, "phone")).rejects.toMatchObject({ code: "P0002" });
  });
});

describe("the free marker", () => {
  it("_free takes one journey_free_used row; a second free start raises journey_free_used and leaves one marker", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const first = (await startStep(u, j.id, "place", { free: true })).rows[0]!;
    expect(first.free).toBe(true);
    expect(await count(`public.journey_free_used WHERE user_id = '${u}'`)).toBe(1);
    await finish(first.id, u);
    await expect(startStep(u, j.id, "bank", { free: true })).rejects.toMatchObject({
      code: "P0001",
      message: expect.stringContaining("journey_free_used"),
    });
    expect(await count(`public.journey_free_used WHERE user_id = '${u}'`)).toBe(1);
    // It is separate from the ordinary free marker.
    expect(await count(`public.rehearsal_free_used WHERE user_id = '${u}'`)).toBe(0);
  });

  it("a learner who used their free ordinary rehearsal can still take the free journey step", async () => {
    const u = await fresh();
    await asServer(() =>
      db.query(
        `SELECT * FROM public.create_rehearsal('${u}', 'fr', 'interview', NULL, 'x', NULL, '${brief}'::jsonb, true, 1)`,
      ),
    );
    const j = await createJourney(u);
    expect((await startStep(u, j.id, "place", { free: true })).rows[0]!.free).toBe(true);
  });

  it("delete_journey leaves the marker (the free step is not given back)", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    await startStep(u, j.id, "place", { free: true });
    await asServer(() => db.query(`SELECT public.delete_journey('${u}', '${j.id}')`));
    expect(await count(`public.journey_free_used WHERE user_id = '${u}'`)).toBe(1);
  });

  it("a refused start gives the marker back (the step is already open)", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const open = (await startStep(u, j.id, "place")).rows[0]!;
    await finish(open.id, u);
    await expect(startStep(u, j.id, "place", { free: true })).rejects.toMatchObject({
      code: "23505",
    });
    expect(await count(`public.journey_free_used WHERE user_id = '${u}'`)).toBe(0);
  });

  it("a start refused as unfinished does not use the marker up", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    await startStep(u, j.id, "place");
    await expect(startStep(u, j.id, "bank", { free: true })).rejects.toMatchObject({
      code: "P0001",
    });
    expect(await count(`public.journey_free_used WHERE user_id = '${u}'`)).toBe(0);
  });
});

describe("one active journey per learner", () => {
  it("a second create_journey raises 23505; after end_journey a new one succeeds; another learner is unaffected", async () => {
    const u = await fresh();
    const other = await fresh();
    const first = await createJourney(u);
    await createJourney(other);
    await expect(createJourney(u, "es")).rejects.toMatchObject({
      code: "23505",
      message: expect.stringContaining("journeys_one_active_idx"),
    });
    await asServer(() => db.query(`SELECT public.end_journey('${u}', '${first.id}')`));
    expect((await createJourney(u, "es")).status).toBe("active");
    expect(await count(`public.journeys WHERE user_id = '${other}' AND status = 'active'`)).toBe(1);
  });

  it("refuses a template id, course or user of the wrong shape", async () => {
    const u = await fresh();
    const create = (template: string, course: string, user = u) =>
      asServer(() =>
        db.query(
          `SELECT * FROM public.create_journey('${user}', '${template}', '${course}', NULL)`,
        ),
      );
    await expect(create("Bad Id", "fr")).rejects.toMatchObject({ code: "23514" });
    await expect(create("x", "fr")).rejects.toMatchObject({ code: "23514" });
    await expect(create("ok-id", "de")).rejects.toMatchObject({ code: "23514" });
    await expect(create("ok-id", "fr", randomUUID())).rejects.toMatchObject({ code: "23503" });
  });
});

describe("the close exemption", () => {
  it("a dated journey row 8 days past its date stays active until its three stages are done, then closes with outcome none", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const row = (await startStep(u, j.id, "place", { date: "2026-12-12" })).rows[0]!;
    await closeStale(u);
    expect(await statusOf(row.id)).toBe("active");
    await addRun(row.id, u, "warmup");
    await addRun(row.id, u, "conversation");
    await closeStale(u);
    expect(await statusOf(row.id)).toBe("active");
    await addRun(row.id, u, "hard_moments");
    await closeStale(u);
    expect(await statusOf(row.id)).toBe("done");
    const out = await db.query<{ outcome: unknown }>(
      `SELECT outcome FROM public.rehearsals WHERE id = '${row.id}'`,
    );
    expect(out.rows[0]!.outcome).toEqual({ choice: "none" });
  });

  it("a dated journey row not yet 7 days past stays active even with three stages done", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const row = (await startStep(u, j.id, "place", { date: "2026-12-15" })).rows[0]!;
    await finish(row.id, u);
    await closeStale(u);
    expect(await statusOf(row.id)).toBe("active");
  });

  it("an undated journey row created 31 days ago stays active with 0 stages, and closes once three stages are done", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const row = (await startStep(u, j.id, "place")).rows[0]!;
    await setRow(row.id, "created_at = now() - interval '31 days'");
    await closeStale(u);
    expect(await statusOf(row.id)).toBe("active");
    await finish(row.id, u);
    await db.exec(
      `UPDATE public.rehearsal_runs SET finished_at = now() - interval '31 days' WHERE rehearsal_id = '${row.id}'`,
    );
    await closeStale(u);
    expect(await statusOf(row.id)).toBe("done");
  });

  it("an undated journey row with three stages done but a recent run stays active (the 30 days run from the last activity)", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const row = (await startStep(u, j.id, "place")).rows[0]!;
    await setRow(row.id, "created_at = now() - interval '31 days'");
    await finish(row.id, u);
    await closeStale(u);
    expect(await statusOf(row.id)).toBe("active");
  });

  it("an ORDINARY undated row created 31 days ago still closes (regression)", async () => {
    const u = await fresh();
    const made = (await createRehearsal(u, 3)).rows[0]!;
    await setRow(made.id, "created_at = now() - interval '31 days'");
    await closeStale(u);
    expect(await statusOf(made.id)).toBe("done");
  });

  it("an ORDINARY dated row 8 days past still closes (regression)", async () => {
    const u = await fresh();
    const made = (await createRehearsal(u, 3)).rows[0]!;
    await setRow(made.id, "event_date = '2026-12-12'");
    await closeStale(u);
    expect(await statusOf(made.id)).toBe("done");
  });

  it("a hard-mode run does not count toward the exemption's three stages", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const row = (await startStep(u, j.id, "place", { date: "2026-12-01" })).rows[0]!;
    await addRun(row.id, u, "warmup");
    await addRun(row.id, u, "conversation");
    await addRun(row.id, u, "hard_moments", true);
    await closeStale(u);
    expect(await statusOf(row.id)).toBe("active");
    await addRun(row.id, u, "hard_moments");
    await closeStale(u);
    expect(await statusOf(row.id)).toBe("done");
  });

  it("closing (here: a journey step closed as done) never removes the runs, so the step stays derivable as done", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const row = (await startStep(u, j.id, "place", { date: "2026-12-01" })).rows[0]!;
    await finish(row.id, u);
    await closeStale(u);
    expect(await statusOf(row.id)).toBe("done");
    expect(await count(`public.rehearsal_runs WHERE rehearsal_id = '${row.id}'`)).toBe(3);
  });
});

describe("set_journey_date", () => {
  it("changes only the event_date of the journey's ACTIVE rows named in the map; absent keys are left alone", async () => {
    const u = await fresh();
    const stranger = await fresh();
    const fresh1 = await createJourney(u);
    const r1 = (await startStep(u, fresh1.id, "place", { date: "2027-01-10" })).rows[0]!;
    await finish(r1.id, u);
    const r2 = (await startStep(u, fresh1.id, "bank", { date: "2027-01-12" })).rows[0]!;
    const ordinary = (await createRehearsal(u, 3)).rows[0]!;
    await setRow(ordinary.id, "event_date = '2027-03-03'");
    const out = await asServer(() =>
      db.query<{ anchor_date: string }>(
        `SELECT anchor_date::text FROM public.set_journey_date('${u}', '${fresh1.id}', '2027-02-01', '{"place": "2027-01-25", "phone": "2027-01-27"}'::jsonb)`,
      ),
    );
    expect(out.rows[0]!.anchor_date).toBe("2027-02-01");
    const dates = async (ids: string[]) =>
      Object.fromEntries(
        (
          await db.query<{ id: string; event_date: string | null }>(
            `SELECT id, event_date::text FROM public.rehearsals WHERE id IN (${ids.map((i) => `'${i}'`).join(",")})`,
          )
        ).rows.map((r) => [r.id, r.event_date]),
      );
    const d1 = await dates([r1.id, r2.id, ordinary.id]);
    expect(d1[r1.id]).toBe("2027-01-25"); // in the map
    expect(d1[r2.id]).toBe("2027-01-12"); // NOT in the map: unchanged, not nulled
    expect(d1[ordinary.id]).toBe("2027-03-03");
    // An explicit null clears a date, and a null anchor is "not sure yet".
    await asServer(() =>
      db.query(
        `SELECT public.set_journey_date('${u}', '${fresh1.id}', NULL, '{"bank": null}'::jsonb)`,
      ),
    );
    const d2 = await dates([r1.id, r2.id]);
    expect(d2[r2.id]).toBeNull();
    expect(d2[r1.id]).toBe("2027-01-25");
    expect(
      (
        await db.query<{ anchor_date: string | null }>(
          `SELECT anchor_date::text FROM public.journeys WHERE id = '${fresh1.id}'`,
        )
      ).rows[0]!.anchor_date,
    ).toBeNull();
    // Another learner cannot move this journey.
    await expect(
      asServer(() =>
        db.query(
          `SELECT public.set_journey_date('${stranger}', '${fresh1.id}', NULL, '{}'::jsonb)`,
        ),
      ),
    ).rejects.toMatchObject({ code: "P0002" });
  });

  it("does not touch a closed row, or another journey's rows", async () => {
    const u = await fresh();
    const old = await createJourney(u);
    const oldRow = (await startStep(u, old.id, "place", { date: "2027-05-05" })).rows[0]!;
    await asServer(() => db.query(`SELECT public.end_journey('${u}', '${old.id}')`));
    const now = await createJourney(u, "es");
    const r = (await startStep(u, now.id, "place", { date: "2027-01-25" })).rows[0]!;
    await asServer(() =>
      db.query(
        `SELECT public.close_rehearsal('${u}', '${r.id}', '{"choice":"well"}'::jsonb, 'Rehearsed a real conversation: it went well')`,
      ),
    );
    await asServer(() =>
      db.query(
        `SELECT public.set_journey_date('${u}', '${now.id}', NULL, '{"place": "2030-01-01"}'::jsonb)`,
      ),
    );
    const date = async (id: string) =>
      (
        await db.query<{ event_date: string }>(
          `SELECT event_date::text FROM public.rehearsals WHERE id = '${id}'`,
        )
      ).rows[0]!.event_date;
    expect(await date(r.id)).toBe("2027-01-25");
    expect(await date(oldRow.id)).toBe("2027-05-05");
    // The ended journey cannot be re-dated at all.
    await expect(
      asServer(() =>
        db.query(`SELECT public.set_journey_date('${u}', '${old.id}', NULL, '{}'::jsonb)`),
      ),
    ).rejects.toMatchObject({ code: "P0002" });
  });
});

describe("skip_journey_step", () => {
  it("adds idempotently, removes on unskip, and the ninth distinct key raises (CHECK)", async () => {
    const u = await fresh();
    const stranger = await fresh();
    const j = await createJourney(u);
    const skip = (key: string, on: boolean, user = u) =>
      asServer(() =>
        db.query<{ skipped_steps: string[] }>(
          `SELECT * FROM public.skip_journey_step('${user}', '${j.id}', '${key}', ${on})`,
        ),
      );
    expect((await skip("phone", true)).rows[0]!.skipped_steps).toEqual(["phone"]);
    expect((await skip("phone", true)).rows[0]!.skipped_steps).toEqual(["phone"]);
    expect((await skip("phone", false)).rows[0]!.skipped_steps).toEqual([]);
    expect((await skip("phone", false)).rows[0]!.skipped_steps).toEqual([]);
    for (let i = 1; i <= 8; i++) await skip(`step${i}`, true);
    await expect(skip("step9", true)).rejects.toMatchObject({ code: "23514" });
    expect((await skip("step3", true)).rows[0]!.skipped_steps).toHaveLength(8);
    await expect(skip("Bad Key", true)).rejects.toMatchObject({ code: "22023" });
    await expect(skip("phone", true, stranger)).rejects.toMatchObject({ code: "P0002" });
  });
});

describe("end_journey and delete_journey", () => {
  const memory = (user: string, key: string) =>
    db.exec(
      `INSERT INTO public.tutor_memory (user_id, course, kind, memory_key, text)
       VALUES ('${user}', 'fr', 'phrase', '${key}', 'a line')`,
    );

  it("end_journey cancels the active rows, keeps the runs, marks the journey ended", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const r1 = (await startStep(u, j.id, "place")).rows[0]!;
    await finish(r1.id, u);
    const r2 = (await startStep(u, j.id, "bank")).rows[0]!;
    const ordinary = (await createRehearsal(u, 3)).rows[0]!;
    const out = await asServer(() =>
      db.query<Journey>(`SELECT * FROM public.end_journey('${u}', '${j.id}')`),
    );
    expect(out.rows[0]!.status).toBe("ended");
    expect(out.rows[0]!.ended_at).not.toBeNull();
    expect(await statusOf(r1.id)).toBe("cancelled");
    expect(await statusOf(r2.id)).toBe("cancelled");
    expect(await statusOf(ordinary.id)).toBe("active"); // an ordinary rehearsal is not the journey's
    expect(await count(`public.rehearsal_runs WHERE rehearsal_id = '${r1.id}'`)).toBe(3);
    await expect(
      asServer(() => db.query(`SELECT public.end_journey('${u}', '${j.id}')`)),
    ).rejects.toMatchObject({ code: "P0002" });
  });

  it("delete_journey removes the journey's memory lines, rehearsals, runs and the journey; nothing else", async () => {
    const u = await fresh();
    const other = await fresh();
    const j = await createJourney(u);
    const r1 = (await startStep(u, j.id, "place")).rows[0]!;
    await finish(r1.id, u);
    const r2 = (await startStep(u, j.id, "bank")).rows[0]!;
    await addRun(r2.id, u, "warmup");
    const ordinary = (await createRehearsal(u, 3)).rows[0]!;
    await memory(u, `rehearsal:${r1.id}`);
    await memory(u, `rehearsal:${r2.id}`);
    await memory(u, `rehearsal:${ordinary.id}`);
    await memory(other, `rehearsal:${r1.id}`); // another learner's line with the same key text: never touched
    await expect(
      asServer(() => db.query(`SELECT public.delete_journey('${other}', '${j.id}')`)),
    ).rejects.toMatchObject({ code: "P0002" });
    await asServer(() => db.query(`SELECT public.delete_journey('${u}', '${j.id}')`));
    expect(await count(`public.journeys WHERE id = '${j.id}'`)).toBe(0);
    expect(await count(`public.rehearsals WHERE journey_id = '${j.id}'`)).toBe(0);
    expect(await count(`public.rehearsal_runs WHERE rehearsal_id IN ('${r1.id}','${r2.id}')`)).toBe(
      0,
    );
    expect(
      await count(
        `public.tutor_memory WHERE user_id = '${u}' AND memory_key IN ('rehearsal:${r1.id}','rehearsal:${r2.id}')`,
      ),
    ).toBe(0);
    expect(
      await count(
        `public.tutor_memory WHERE user_id = '${u}' AND memory_key = 'rehearsal:${ordinary.id}'`,
      ),
    ).toBe(1);
    expect(
      await count(
        `public.tutor_memory WHERE user_id = '${other}' AND memory_key = 'rehearsal:${r1.id}'`,
      ),
    ).toBe(1);
    expect(await count(`public.rehearsals WHERE id = '${ordinary.id}'`)).toBe(1);
  });

  it("delete_journey works on an ended journey too", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    await asServer(() => db.query(`SELECT public.end_journey('${u}', '${j.id}')`));
    await asServer(() => db.query(`SELECT public.delete_journey('${u}', '${j.id}')`));
    expect(await count(`public.journeys WHERE id = '${j.id}'`)).toBe(0);
  });
});

describe("account deletion", () => {
  it("deleting the user removes every journeys row, rehearsal, run and marker of theirs, and only theirs", async () => {
    const u = await fresh();
    const keep = await fresh();
    const kj = await createJourney(keep);
    await startStep(keep, kj.id, "place", { free: true });
    const j = await createJourney(u);
    const r1 = (await startStep(u, j.id, "place", { free: true })).rows[0]!;
    await finish(r1.id, u);
    const r2 = (await startStep(u, j.id, "bank")).rows[0]!;
    await addRun(r2.id, u, "warmup");
    await db.exec(`DELETE FROM auth.users WHERE id = '${u}'`);
    for (const table of ["journeys", "journey_free_used", "rehearsals", "rehearsal_runs"]) {
      expect(await count(`public.${table} WHERE user_id = '${u}'`), table).toBe(0);
    }
    expect(await count(`public.journeys WHERE user_id = '${keep}'`)).toBe(1);
    expect(await count(`public.journey_free_used WHERE user_id = '${keep}'`)).toBe(1);
    expect(await count(`public.rehearsals WHERE user_id = '${keep}'`)).toBe(1);
  });

  it("deleting a journey row (a service-role cleanup) cascades its rehearsals and their runs", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const r1 = (await startStep(u, j.id, "place")).rows[0]!;
    await addRun(r1.id, u, "warmup");
    await db.exec(`DELETE FROM public.journeys WHERE id = '${j.id}'`);
    expect(await count(`public.rehearsals WHERE id = '${r1.id}'`)).toBe(0);
    expect(await count(`public.rehearsal_runs WHERE rehearsal_id = '${r1.id}'`)).toBe(0);
  });
});

describe("the label constraints", () => {
  it("journey_id and journey_step are both set or both null, and the step has a shape", async () => {
    const u = await fresh();
    const j = await createJourney(u);
    const insert = (cols: string, vals: string) =>
      asServer(() =>
        db.query(
          `INSERT INTO public.rehearsals (user_id, course, event_kind, counterpart, brief, free${cols})
           VALUES ('${u}', 'fr', 'housing', 'x', '${brief}'::jsonb, false${vals})`,
        ),
      );
    await expect(insert(", journey_id", `, '${j.id}'`)).rejects.toMatchObject({ code: "23514" });
    await expect(insert(", journey_step", ", 'place'")).rejects.toMatchObject({ code: "23514" });
    await expect(
      insert(", journey_id, journey_step", `, '${j.id}', 'Bad Step'`),
    ).rejects.toMatchObject({
      code: "23514",
    });
  });
});

describe("grants and the function definitions", () => {
  const FUNCTIONS = [
    "create_journey(uuid, text, text, date)",
    "start_journey_step(uuid, uuid, text, text, text, date, text, jsonb, boolean)",
    "set_journey_date(uuid, uuid, date, jsonb)",
    "skip_journey_step(uuid, uuid, text, boolean)",
    "end_journey(uuid, uuid)",
    "delete_journey(uuid, uuid)",
  ];
  const priv = async (sql: string) =>
    (await db.query<{ ok: boolean }>(`SELECT ${sql} AS ok`)).rows[0]!.ok;

  it("authenticated and anon cannot write the tables or call any function; service_role can", async () => {
    for (const table of ["journeys", "journey_free_used"]) {
      for (const role of ["authenticated", "anon"]) {
        for (const p of ["INSERT", "UPDATE", "DELETE"]) {
          expect(await priv(`has_table_privilege('${role}', 'public.${table}', '${p}')`)).toBe(
            false,
          );
        }
      }
      expect(await priv(`has_table_privilege('anon', 'public.${table}', 'SELECT')`)).toBe(false);
      expect(await priv(`has_table_privilege('authenticated', 'public.${table}', 'SELECT')`)).toBe(
        true,
      );
      expect(await priv(`has_table_privilege('service_role', 'public.${table}', 'INSERT')`)).toBe(
        true,
      );
    }
    for (const fn of FUNCTIONS) {
      for (const role of ["authenticated", "anon"]) {
        expect(await priv(`has_function_privilege('${role}', 'public.${fn}', 'EXECUTE')`), fn).toBe(
          false,
        );
      }
      expect(
        await priv(`has_function_privilege('service_role', 'public.${fn}', 'EXECUTE')`),
        fn,
      ).toBe(true);
    }
  });

  it("a signed-in learner reads only their own journeys and free marker (RLS), and cannot write", async () => {
    const u = await fresh();
    const other = await fresh();
    const j = await createJourney(u);
    await startStep(u, j.id, "place", { free: true });
    const oj = await createJourney(other);
    await startStep(other, oj.id, "place", { free: true });
    await db.exec("SET ROLE authenticated");
    try {
      await db.exec(`SET app.uid = '${u}'`);
      const mine = await db.query<{ user_id: string }>(`SELECT user_id FROM public.journeys`);
      expect(mine.rows.map((r) => r.user_id)).toEqual([u]);
      const markers = await db.query<{ user_id: string }>(
        `SELECT user_id FROM public.journey_free_used`,
      );
      expect(markers.rows.map((r) => r.user_id)).toEqual([u]);
      await expect(
        db.query(
          `INSERT INTO public.journeys (user_id, template_id, course) VALUES ('${u}', 'abc', 'fr')`,
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(db.query(`UPDATE public.journeys SET status = 'ended'`)).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await db.exec("RESET app.uid");
      await db.exec("RESET ROLE");
    }
  });

  it("every function is SECURITY DEFINER with an empty search_path", async () => {
    for (const fn of FUNCTIONS) {
      const { rows } = await db.query<{ prosecdef: boolean; proconfig: string[] | null }>(
        `SELECT prosecdef, proconfig FROM pg_proc WHERE oid = 'public.${fn}'::regprocedure`,
      );
      expect(rows[0]!.prosecdef, fn).toBe(true);
      expect(rows[0]!.proconfig?.join(","), fn).toMatch(/search_path=""/);
    }
  });

  it("there is still exactly one create_rehearsal and one close_stale_rehearsals", async () => {
    expect(await count(`pg_proc WHERE proname = 'create_rehearsal'`)).toBe(1);
    expect(await count(`pg_proc WHERE proname = 'close_stale_rehearsals'`)).toBe(1);
  });
});

describe("the per-learner lock", () => {
  const def = async (fn: string) =>
    (
      await db.query<{ d: string }>(
        `SELECT pg_get_functiondef(p.oid) AS d FROM pg_proc p WHERE p.proname = '${fn}' AND p.pronamespace = 'public'::regnamespace`,
      )
    ).rows[0]!.d;

  it("every journey writer that reads then writes holds the SAME per-learner key as create_rehearsal", async () => {
    for (const fn of [
      "create_rehearsal",
      "start_journey_step",
      "set_journey_date",
      "end_journey",
      "delete_journey",
    ]) {
      const d = await def(fn);
      expect(d, fn).toContain("pg_advisory_xact_lock");
      expect(d.replace(/\s+/g, " "), fn).toMatch(
        /hashtextextended\('rehearsals:'(::text)? \|\| _user_id::text, 0\)/,
      );
    }
  });

  it("start_journey_step takes the lock BEFORE its checks and its insert", async () => {
    const d = await def("start_journey_step");
    const lock = d.indexOf("pg_advisory_xact_lock");
    expect(lock).toBeGreaterThan(-1);
    expect(lock).toBeLessThan(d.indexOf("journey_not_found"));
    expect(lock).toBeLessThan(d.indexOf("unfinished_step"));
    expect(lock).toBeLessThan(d.indexOf("INSERT INTO public.rehearsals"));
  });

  it("start_journey_step holds the learner's lock until the transaction ends, and not another's", async () => {
    const u = await fresh();
    const other = await fresh();
    const j = await createJourney(u);
    const key = (user: string) => `hashtextextended('rehearsals:' || '${user}'::text, 0)`;
    const held = (user: string) =>
      count(
        `pg_locks WHERE locktype = 'advisory' AND ((classid::bigint << 32) | objid::bigint) = ${key(user)}`,
      );
    await db.exec("BEGIN");
    try {
      await startStep(u, j.id, "place");
      expect(await held(u)).toBeGreaterThan(0);
      expect(await held(other)).toBe(0);
    } finally {
      await db.exec("ROLLBACK");
    }
    expect(await held(u)).toBe(0);
  });
});

describe("the cap predicate in the definition", () => {
  it("create_rehearsal counts only rows with no journey id", async () => {
    const d = (
      await db.query<{ d: string }>(
        `SELECT pg_get_functiondef(p.oid) AS d FROM pg_proc p WHERE p.proname = 'create_rehearsal'`,
      )
    ).rows[0]!.d;
    expect(d.replace(/\s+/g, " ")).toContain("r.status = 'active' AND r.journey_id IS NULL");
  });
});
