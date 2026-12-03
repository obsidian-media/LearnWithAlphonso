import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPodcastQuizSeedSql } from "../lib/podcast-quiz-seed";
import { isGrounded, normText, support } from "./podcast-quiz-grounding";
import {
  PODCAST_QUIZZES,
  PODCAST_QUIZZES_R47,
  PODCAST_QUIZZES_R48,
  PODCAST_QUIZZES_R49,
  PODCAST_QUIZZES_R50,
} from "./podcast-quizzes";

/** True for a podcast quiz seed migration of a round after `round`. */
const isLaterQuizSeed = (f: string, round: number) => {
  const m = /_podcast_quiz_seed_r(\d+)\.sql$/.exec(f);
  return m !== null && Number(m[1]) > round;
};

const SIX = [
  ["en", "buying-clothes-in-a-shop"],
  ["en", "checking-in-at-a-hotel"],
  ["en", "returning-something-to-a-shop"],
  ["en", "reporting-a-problem-in-your-flat"],
  ["en", "answering-tell-me-about-yourself"],
  ["en", "writing-clear-work-emails"],
] as const;

describe("round 50 podcast quizzes (six published English episodes: A2, B1, B2)", () => {
  it("covers exactly the six episodes, in their own course, seven questions each, and none already quizzed", () => {
    expect(PODCAST_QUIZZES_R50.map((x) => `${x.course}/${x.slug}`).sort()).toEqual(
      SIX.map(([c, s]) => `${c}/${s}`).sort(),
    );
    for (const quiz of PODCAST_QUIZZES_R50) expect(quiz.questions.length, quiz.slug).toBe(7);
    const taken = new Set(
      [
        ...PODCAST_QUIZZES,
        ...PODCAST_QUIZZES_R47,
        ...PODCAST_QUIZZES_R48,
        ...PODCAST_QUIZZES_R49,
      ].map((x) => `${x.course}/${x.slug}`),
    );
    for (const quiz of PODCAST_QUIZZES_R50)
      expect(taken.has(`${quiz.course}/${quiz.slug}`), quiz.slug).toBe(false);
  });

  it.each(PODCAST_QUIZZES_R50.map((x) => [x.slug, x] as const))(
    "%s has a sound shape",
    (_n, quiz) => {
      expect(quiz.questions.length).toBeGreaterThanOrEqual(6);
      expect(quiz.questions.length).toBeLessThanOrEqual(7);
      expect(new Set(quiz.questions.map((x) => x.id)).size).toBe(quiz.questions.length);
      expect(new Set(quiz.questions.map((x) => x.answerIndex)).size).toBeGreaterThanOrEqual(2);
      for (const question of quiz.questions) {
        expect(question.id).toMatch(/^q[1-9]$/);
        expect(question.choices.length).toBeGreaterThanOrEqual(3);
        expect(question.choices.length).toBeLessThanOrEqual(3);
        expect(new Set(question.choices.map(normText)).size).toBe(question.choices.length);
        expect(question.choices[question.answerIndex]).toBeDefined();
        expect(question.evidence.trim().length).toBeGreaterThanOrEqual(15);
        expect(question.prompt).not.toMatch(
          /\b(title|caption|on the screen|shown|image|picture|transcript)\b/i,
        );
      }
    },
  );

  it("writes each prompt in the episode's own language", () => {
    for (const quiz of PODCAST_QUIZZES_R50) {
      for (const question of quiz.questions) {
        const id = `${quiz.slug}/${question.id}`;
        if (quiz.course === "fr")
          expect(question.prompt, id).toMatch(
            /\b(le|la|les|il|elle|quel|quelle|que|qu'|combien|comment|pourquoi)\b/i,
          );
        if (quiz.course === "es") expect(question.prompt, id).toMatch(/¿/);
        if (quiz.course === "en") expect(question.prompt, id).not.toMatch(/¿|\b(quel|quelle)\b/i);
      }
    }
  });

  it("the excerpt supports the right answer strictly better than any wrong one", () => {
    for (const quiz of PODCAST_QUIZZES_R50) {
      for (const question of quiz.questions) {
        const scores = question.choices.map((_, i) => support(question, i).toFixed(2)).join(" / ");
        expect(isGrounded(question), `${quiz.slug}/${question.id}: ${scores}`).toBe(true);
      }
    }
  });

  it("an answer-key swap to ANY wrong choice is caught (0 survivors)", () => {
    const survivors: string[] = [];
    let swaps = 0;
    for (const quiz of PODCAST_QUIZZES_R50) {
      for (const question of quiz.questions) {
        question.choices.forEach((_, i) => {
          if (i === question.answerIndex) return;
          swaps++;
          if (isGrounded({ ...question, answerIndex: i }))
            survivors.push(`${quiz.slug}/${question.id}->#${i}`);
        });
      }
    }
    expect(swaps).toBe(84);
    expect(survivors).toEqual([]);
  });

  it("its seed migration is exactly what the generator builds, version-ordered after every other migration", () => {
    const dir = path.join(process.cwd(), "supabase/migrations");
    const file = "20261209100000_podcast_quiz_seed_r50.sql";
    expect(readFileSync(path.join(dir, file), "utf8")).toBe(
      buildPodcastQuizSeedSql(PODCAST_QUIZZES_R50),
    );
    expect(file > "20261112140000_podcast_quiz_review.sql").toBe(true);
    // The seed must sort after EVERY other migration, so a later landing forces a bump rather than a silent reorder.
    // Later podcast quiz seeds (r51, r52, ...) are allowed behind it: they depend only on the podcast tables, so a
    // later batch must not force an edit here. Any other migration at or after this version still fails the test.
    const others = readdirSync(dir).filter((f) => f.endsWith(".sql") && f !== file);
    expect(others.filter((f) => f >= file && !isLaterQuizSeed(f, 49))).toEqual([]);
  });

  it("does not give any quiz a repeating answer key, or park most answers in one position", () => {
    for (const quiz of PODCAST_QUIZZES_R50) {
      const key = quiz.questions.map((x) => x.answerIndex);
      const id = `${quiz.slug}: ${key.join("")}`;
      for (const period of [2, 3])
        expect(
          key.every((v, i) => v === key[i % period]),
          `${id} repeats with period ${period}`,
        ).toBe(false);
      for (const pos of [0, 1, 2])
        expect(
          key.filter((v) => v === pos).length,
          `${id} overuses position ${pos}`,
        ).toBeLessThanOrEqual(3);
    }
  });

  it("does not let the longest option be the right one in more than 60% of questions", () => {
    let total = 0;
    let longest = 0;
    for (const quiz of PODCAST_QUIZZES_R50)
      for (const question of quiz.questions) {
        total++;
        const right = question.choices[question.answerIndex]!.length;
        const others = question.choices.filter((_, i) => i !== question.answerIndex);
        if (others.every((x) => x.length <= right)) longest++;
      }
    expect(total).toBe(42);
    expect(
      longest / total,
      `${longest} of ${total} right answers are the longest option`,
    ).toBeLessThanOrEqual(0.6);
  });

  it("only waves through quiz seeds of a LATER round, never other migrations", () => {
    expect(isLaterQuizSeed("20261210100000_podcast_quiz_seed_r51.sql", 50)).toBe(true);
    expect(isLaterQuizSeed("20261209100000_podcast_quiz_seed_r50.sql", 50)).toBe(false);
    expect(isLaterQuizSeed("20261208100000_podcast_quiz_seed_r49.sql", 50)).toBe(false);
    expect(isLaterQuizSeed("20261210100000_something_else.sql", 50)).toBe(false);
  });

  it("spreads the right answers roughly evenly over the three positions", () => {
    const counts = [0, 0, 0];
    for (const quiz of PODCAST_QUIZZES_R50)
      for (const question of quiz.questions) counts[question.answerIndex]!++;
    for (const n of counts) expect(n, counts.join("/")).toBeGreaterThanOrEqual(11);
    for (const n of counts) expect(n, counts.join("/")).toBeLessThanOrEqual(17);
  });

  it("never ships a transcript excerpt in the seed", () => {
    const sql = buildPodcastQuizSeedSql(PODCAST_QUIZZES_R50);
    for (const quiz of PODCAST_QUIZZES_R50)
      for (const question of quiz.questions) expect(sql).not.toContain(question.evidence);
  });
});
