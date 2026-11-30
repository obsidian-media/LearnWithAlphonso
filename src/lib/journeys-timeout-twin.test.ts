import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * The SQL half of the timeout twin: tests/fixtures/rehearsal-timeout-cases.json (also read by
 * rehearsal-timeout-twin.test.ts against rehearsalTimedOut) is run through the REAL close_stale_rehearsals of
 * 20261205100000_journeys.sql in PGlite. If the two ever disagree on a row, one of these two files goes red.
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

type TimeoutCase = {
  name: string;
  dated: boolean;
  journey: boolean;
  stagesDone: number;
  ageDays: number;
  daysPastEvent: number;
  expectedClosed: boolean;
};
const timeoutCases: TimeoutCase[] = JSON.parse(
  readFileSync(path.join(process.cwd(), "tests/fixtures/rehearsal-timeout-cases.json"), "utf8"),
);

/** The learner's own calendar day passed to close_stale_rehearsals (the TS twin test uses the same one). */
const TODAY = "2026-12-20";
const STAGES = ["warmup", "conversation", "hard_moments"];
const brief = JSON.stringify({ setting: "x" });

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

/** Seeds one active rehearsal exactly as the case describes, closes stale ones, and says whether it was closed. */
async function closedAfterClose(c: TimeoutCase): Promise<boolean> {
  const user = randomUUID();
  await db.exec(`INSERT INTO auth.users(id) VALUES ('${user}')`);
  let id: string;
  if (c.journey) {
    const j = await asServer(() =>
      db.query<{ id: string }>(
        `SELECT * FROM public.create_journey('${user}', 'quebec-move', 'fr', NULL)`,
      ),
    );
    const r = await asServer(() =>
      db.query<{ id: string }>(
        `SELECT * FROM public.start_journey_step('${user}', '${j.rows[0]!.id}', 'place', 'fr', 'housing', NULL, 'a landlord', '${brief}'::jsonb, false)`,
      ),
    );
    id = r.rows[0]!.id;
  } else {
    const r = await asServer(() =>
      db.query<{ id: string }>(
        `SELECT * FROM public.create_rehearsal('${user}', 'fr', 'interview', NULL, 'a manager', NULL, '${brief}'::jsonb, false, 3)`,
      ),
    );
    id = r.rows[0]!.id;
  }
  const eventDate = c.dated ? `DATE '${TODAY}' - ${c.daysPastEvent}` : "NULL";
  await db.exec(
    `UPDATE public.rehearsals SET created_at = now() - interval '${c.ageDays} days', event_date = ${eventDate} WHERE id = '${id}'`,
  );
  for (const stage of STAGES.slice(0, c.stagesDone)) {
    // The runs finished when the rehearsal was created: they keep nothing alive.
    await db.exec(
      `INSERT INTO public.rehearsal_runs (rehearsal_id, user_id, stage, persona, hard_mode, finished_at)
       VALUES ('${id}', '${user}', '${stage}', 'alphonso', false, now() - interval '${c.ageDays} days')`,
    );
  }
  await asServer(() => db.query(`SELECT public.close_stale_rehearsals('${user}', '${TODAY}')`));
  const { rows } = await db.query<{ status: string }>(
    `SELECT status FROM public.rehearsals WHERE id = '${id}'`,
  );
  return rows[0]!.status !== "active";
}

describe("close_stale_rehearsals against the shared case table (the SQL twin)", () => {
  it.each(timeoutCases)("$name", async (c) => {
    expect(await closedAfterClose(c)).toBe(c.expectedClosed);
  });
});
