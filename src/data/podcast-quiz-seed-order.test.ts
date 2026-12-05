import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  blocksQuizSeed,
  isLaterQuizSeed,
  migrationsBlockingQuizSeed,
  touchesQuizTables,
} from "./podcast-quiz-seed-order";

const SEED = "20261212100000_podcast_quiz_seed_r53.sql";
const HOST_SWAP = `CREATE OR REPLACE FUNCTION public.notify_content_report() RETURNS trigger AS $$
BEGIN
  PERFORM net.http_post(url := 'https://example.invalid/api/internal/notify', body := '{}'::jsonb);
  RETURN NEW;
END $$ LANGUAGE plpgsql;`;
const QUIZ_EDIT = "DELETE FROM public.podcast_quiz_questions WHERE id = 'q8';";

describe("quiz seed ordering rule", () => {
  it("blocks a later non-seed migration that touches the quiz tables", () => {
    expect(blocksQuizSeed(SEED, 53, "20261213100000_quiz_cleanup.sql", QUIZ_EDIT)).toBe(true);
    expect(
      blocksQuizSeed(
        SEED,
        53,
        "20261213100000_new_table.sql",
        "create table podcast_quiz_attempts (id int);",
      ),
    ).toBe(true);
  });

  it("allows a later migration that leaves the quiz tables alone", () => {
    expect(blocksQuizSeed(SEED, 53, "20261213100000_internal_calls_new_host.sql", HOST_SWAP)).toBe(
      false,
    );
  });

  it("allows a later round's seed, and ignores the seed itself and earlier migrations", () => {
    expect(blocksQuizSeed(SEED, 53, "20261214100000_podcast_quiz_seed_r54.sql", QUIZ_EDIT)).toBe(
      false,
    );
    expect(blocksQuizSeed(SEED, 53, SEED, QUIZ_EDIT)).toBe(false);
    expect(blocksQuizSeed(SEED, 53, "20261211100000_podcast_quiz_seed_r52.sql", QUIZ_EDIT)).toBe(
      false,
    );
    expect(blocksQuizSeed(SEED, 53, "20261201000000_old_quiz_fix.sql", QUIZ_EDIT)).toBe(false);
  });

  it("matches only quiz table names, not other podcast tables", () => {
    expect(touchesQuizTables("update public.podcast_quiz_questions set sort_order = 1")).toBe(true);
    expect(touchesQuizTables("update public.podcast_episodes set published = true")).toBe(false);
  });

  it("only treats a LATER round's seed file as a seed", () => {
    expect(isLaterQuizSeed("20261213100000_podcast_quiz_seed_r54.sql", 53)).toBe(true);
    expect(isLaterQuizSeed(SEED, 53)).toBe(false);
    expect(isLaterQuizSeed("20261213100000_something_else.sql", 53)).toBe(false);
  });

  it("the seed migrations really do write the table the rule watches", () => {
    const dir = path.join(process.cwd(), "supabase/migrations");
    expect(touchesQuizTables(readFileSync(path.join(dir, SEED), "utf8"))).toBe(true);
    expect(migrationsBlockingQuizSeed(dir, SEED, 53)).toEqual([]);
  });
});
