import { readFileSync } from "node:fs";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asUser, buildFullSchema } from "./__testutils__/full-schema";
import { computeStreakUpdate } from "./progress-math";
import { PODCAST_QUIZZES } from "../data/podcast-quizzes";

/**
 * 20261206100000_streak_freeze_saved.sql, EXECUTED against the whole migration history in PGlite: the real
 * apply_lesson_completion writes the streak step the TypeScript rule decided, and freeze_saved_on must be set exactly
 * when that step SPENT a freeze. Every case takes its "next" values from computeStreakUpdate, so the database and the
 * rule the server applies are asked the same question.
 */
const FILE = "20261206100000_streak_freeze_saved.sql";
let db: PGlite;
let counter = 0xb100;

beforeAll(async () => {
  db = await buildFullSchema();
}, 600_000);
afterAll(async () => {
  await db.close();
});

async function learner(p: {
  streak: number;
  last: string;
  freezes: number;
  basis: "utc" | "local";
}): Promise<string> {
  const id = `00000000-0000-4000-8000-${(++counter).toString(16).padStart(12, "0")}`;
  await db.query("INSERT INTO auth.users (id, email) VALUES ($1, $2)", [id, `fz${counter}@x.test`]);
  await db.query(
    `INSERT INTO public.user_progress (user_id, streak, longest_streak, last_active_date, streak_freezes, day_basis)
     VALUES ($1,$2,$2,$3::date,$4,$5)
     ON CONFLICT (user_id) DO UPDATE SET streak = $2, longest_streak = $2, last_active_date = $3::date,
       streak_freezes = $4, day_basis = $5`,
    [id, p.streak, p.last, p.freezes, p.basis],
  );
  return id;
}

/** One lesson completion on `today`, with the streak step the server's TypeScript rule decides. */
async function completeOn(id: string, today: string): Promise<void> {
  const cur = (
    await db.query<{
      streak: number;
      longest_streak: number;
      last_active_date: string;
      streak_freezes: number;
      day_basis: string;
    }>(
      "SELECT streak, longest_streak, last_active_date::text, streak_freezes, day_basis FROM public.user_progress WHERE user_id = $1",
      [id],
    )
  ).rows[0]!;
  const next = computeStreakUpdate({
    lastActiveDate: cur.last_active_date,
    today,
    streak: cur.streak,
    longestStreak: cur.longest_streak,
    freezes: cur.streak_freezes,
    bridgeUtcDay: cur.day_basis !== "local",
  });
  const nextJson = {
    streak: next.streak,
    longest_streak: next.longestStreak,
    last_active_date: today,
    hearts: 5,
    hearts_refill_at: null,
    streak_freezes: next.freezes,
    day_basis: "local",
    xp: 20,
    league_tier: "bronze",
    best_correct: 5,
    total: 5,
    best_xp: 20,
    day_xp: 20,
  };
  const { rows } = await db.query<{ r: { status: string } }>(
    `SELECT public.apply_lesson_completion($1::uuid, 'en', $2, 'A1', $3::date,
       jsonb_build_object(
         'p_updated_at', (SELECT updated_at FROM public.user_progress WHERE user_id = $1::uuid),
         'lp_updated_at', (SELECT updated_at FROM public.language_progress WHERE user_id = $1::uuid AND language = 'en'),
         'completion_xp', NULL, 'day_xp', (SELECT xp_earned FROM public.activity_days WHERE user_id = $1::uuid AND day = $3::date)),
       $4::jsonb, '[]'::jsonb, '[]'::jsonb) AS r`,
    [id, `l-${id.slice(-4)}-${today}`, today, JSON.stringify(nextJson)],
  );
  expect(rows[0]!.r.status).toBe("applied");
}
const savedOn = async (id: string) =>
  (
    await db.query<{ d: string | null }>(
      "SELECT freeze_saved_on::text AS d FROM public.user_progress WHERE user_id = $1",
      [id],
    )
  ).rows[0]!.d;

describe("freeze_saved_on (real Postgres)", () => {
  it("records the day a lesson spent a freeze on one missed day", async () => {
    const id = await learner({ streak: 5, last: "2026-11-18", freezes: 2, basis: "local" });
    await completeOn(id, "2026-11-20");
    expect(await savedOn(id)).toBe("2026-11-20");
  });

  it("records it when the same completion also earns a freeze on day 10", async () => {
    const id = await learner({ streak: 9, last: "2026-11-18", freezes: 1, basis: "local" });
    await completeOn(id, "2026-11-20");
    expect(await savedOn(id)).toBe("2026-11-20");
  });

  it("stays empty when no freeze was spent", async () => {
    const consecutive = await learner({
      streak: 5,
      last: "2026-11-19",
      freezes: 2,
      basis: "local",
    });
    await completeOn(consecutive, "2026-11-20");
    expect(await savedOn(consecutive)).toBeNull();

    const sameDay = await learner({ streak: 5, last: "2026-11-20", freezes: 2, basis: "local" });
    await completeOn(sameDay, "2026-11-20");
    expect(await savedOn(sameDay)).toBeNull();

    // Two days missed with no freeze held: the streak restarts, nothing was saved.
    const noFreeze = await learner({ streak: 5, last: "2026-11-18", freezes: 0, basis: "local" });
    await completeOn(noFreeze, "2026-11-20");
    expect(await savedOn(noFreeze)).toBeNull();

    // Three days missed: a freeze does not cover it.
    const tooLong = await learner({ streak: 5, last: "2026-11-17", freezes: 2, basis: "local" });
    await completeOn(tooLong, "2026-11-20");
    expect(await savedOn(tooLong)).toBeNull();

    // The one-time UTC to local bridge also moves two days and spends nothing.
    const bridge = await learner({ streak: 5, last: "2026-11-18", freezes: 2, basis: "utc" });
    await completeOn(bridge, "2026-11-20");
    expect(await savedOn(bridge)).toBeNull();
  });

  it("is not set by earning, buying or being gifted a freeze, nor by a heart change", async () => {
    const id = await learner({ streak: 9, last: "2026-11-19", freezes: 1, basis: "local" });
    await completeOn(id, "2026-11-20"); // day 10 earns one, spends none
    expect(await savedOn(id)).toBeNull();
    await db.query(
      "UPDATE public.user_progress SET streak_freezes = streak_freezes + 1 WHERE user_id = $1",
      [id],
    );
    await db.query("UPDATE public.user_progress SET hearts = 3 WHERE user_id = $1", [id]);
    expect(await savedOn(id)).toBeNull();
  });

  it("keeps the last spend until the next one", async () => {
    const id = await learner({ streak: 5, last: "2026-11-18", freezes: 2, basis: "local" });
    await completeOn(id, "2026-11-20");
    await completeOn(id, "2026-11-21");
    expect(await savedOn(id)).toBe("2026-11-20");
    await completeOn(id, "2026-11-23");
    expect(await savedOn(id)).toBe("2026-11-23");
  });

  it("the learner reads it through their own row, and the trigger function is not callable by clients", async () => {
    const id = await learner({ streak: 5, last: "2026-11-18", freezes: 2, basis: "local" });
    await completeOn(id, "2026-11-20");
    const own = await asUser(db, id, () =>
      db.query<{ d: string }>("SELECT freeze_saved_on::text d FROM public.user_progress"),
    );
    expect(own.rows).toEqual([{ d: "2026-11-20" }]);
    const { rows } = await db.query<{ ok: boolean }>(
      "SELECT has_function_privilege('authenticated','public.user_progress_note_freeze_saved()','EXECUTE') ok",
    );
    expect(rows[0]!.ok).toBe(false);
  });

  it("the migration is the one that adds the column and trigger", () => {
    const sql = readFileSync(path.join(process.cwd(), "supabase/migrations", FILE), "utf8");
    expect(sql).toMatch(/ADD COLUMN freeze_saved_on date/);
    expect(sql).toMatch(/BEFORE UPDATE ON public\.user_progress/);
  });
});

describe("freeze_saved_on through the podcast quiz (real submit_podcast_quiz)", () => {
  const quiz = PODCAST_QUIZZES[0]!;
  let episode: string;

  async function episodeId(): Promise<string> {
    if (episode) return episode;
    const f = await db.query<{ id: string }>(
      "INSERT INTO public.podcast_folders (slug, title) VALUES ($1, 'Quiz folder') ON CONFLICT DO NOTHING RETURNING id",
      [quiz.folder],
    );
    const e = await db.query<{ id: string }>(
      "INSERT INTO public.podcast_episodes (folder_id, slug, title, audio_path, duration_seconds, source, voice_provider, course, published) VALUES ($1,$2,'Quiz episode','a.mp3',60,'tts','deepgram',$3,true) RETURNING id",
      [f.rows[0]!.id, quiz.slug, quiz.course],
    );
    episode = e.rows[0]!.id;
    // The questions are seeded by episode slug, so the seed migration runs once the episode exists.
    await db.exec(
      readFileSync(
        path.join(process.cwd(), "supabase/migrations/20261104100300_podcast_quiz_seed.sql"),
        "utf8",
      ),
    );
    return episode;
  }
  const answers = () =>
    quiz.questions.map((q) => ({ questionId: q.id, choiceIndex: q.answerIndex }));
  async function submitOn(id: string, at: string) {
    const { rows } = await db.query<{ r: { status: string } }>(
      "SELECT public.submit_podcast_quiz($1::uuid,$2::uuid,$3::jsonb,$4::timestamptz,NULL,60) AS r",
      [id, await episodeId(), JSON.stringify(answers()), at],
    );
    expect(rows[0]!.r.status).toBe("applied");
  }

  it("is set when a quiz carries the learner across one missed day with a freeze held", async () => {
    const id = await learner({ streak: 5, last: "2026-11-18", freezes: 2, basis: "local" });
    await submitOn(id, "2026-11-20T12:00:00Z");
    const row = (
      await db.query<{ streak: number; streak_freezes: number }>(
        "SELECT streak, streak_freezes FROM public.user_progress WHERE user_id = $1",
        [id],
      )
    ).rows[0]!;
    expect(row).toEqual({ streak: 6, streak_freezes: 1 });
    expect(await savedOn(id)).toBe("2026-11-20");
  });

  it("is not set on a consecutive day", async () => {
    const id = await learner({ streak: 5, last: "2026-11-19", freezes: 2, basis: "local" });
    await submitOn(id, "2026-11-20T12:00:00Z");
    expect(await savedOn(id)).toBeNull();
  });
});
