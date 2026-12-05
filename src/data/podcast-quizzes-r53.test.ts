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
  PODCAST_QUIZZES_R51,
  PODCAST_QUIZZES_R52,
  PODCAST_QUIZZES_R53,
} from "./podcast-quizzes";

/** True for a podcast quiz seed migration of a round after `round`. */
const isLaterQuizSeed = (f: string, round: number) => {
  const m = /_podcast_quiz_seed_r(\d+)\.sql$/.exec(f);
  return m !== null && Number(m[1]) > round;
};

const EPISODES = [
  ["en", "c1", "why-we-care-what-people-think-v2"],
  ["en", "c1", "why-busy-is-good-v2"],
  ["en", "c1", "is-there-one-true-you-v2"],
  ["en", "c1", "are-we-losing-the-skill-of-thinking-v2"],
  ["fr", "b2", "tu-ou-vous-au-travail-r2"],
  ["fr", "a1", "demander-son-chemin"],
  ["fr", "b2", "ecrire-un-mail-professionnel"],
  ["fr", "b2", "la-bise-ou-la-poignee-de-main"],
  ["fr", "c1", "pourquoi-le-silence-met-mal-a-laise"],
  ["fr", "c1", "pourquoi-on-aime-la-nostalgie"],
  ["fr", "c1", "pourquoi-on-aime-les-ragots"],
  ["es", "a1", "preguntar-el-camino"],
  ["es", "b2", "hacer-una-reclamacion"],
  ["es", "b2", "discrepar-en-una-reunion"],
  ["es", "c1", "la-sobremesa"],
  ["es", "c1", "por-que-cuestan-las-despedidas"],
  ["es", "c1", "por-que-el-humor-no-se-traduce"],
] as const;

describe("round 53 podcast quizzes (17 episodes published 2026-12-05: 4 EN C1 re-voices, the FR B2 tu-ou-vous re-voice, 6 FR, 6 ES)", () => {
  it("covers exactly the 17 episodes, in their own course, seven questions each, and none already quizzed", () => {
    expect(PODCAST_QUIZZES_R53.map((x) => `${x.course}/${x.slug}`).sort()).toEqual(
      EPISODES.map(([c, , s]) => `${c}/${s}`).sort(),
    );
    for (const quiz of PODCAST_QUIZZES_R53) expect(quiz.questions.length, quiz.slug).toBe(7);
    const taken = new Set(
      [
        ...PODCAST_QUIZZES,
        ...PODCAST_QUIZZES_R47,
        ...PODCAST_QUIZZES_R48,
        ...PODCAST_QUIZZES_R49,
        ...PODCAST_QUIZZES_R50,
        ...PODCAST_QUIZZES_R51,
        ...PODCAST_QUIZZES_R52,
      ].map((x) => `${x.course}/${x.slug}`),
    );
    for (const quiz of PODCAST_QUIZZES_R53)
      expect(taken.has(`${quiz.course}/${quiz.slug}`), quiz.slug).toBe(false);
  });

  // The seed matches episodes by (course, folder slug, episode slug): a wrong folder silently seeds zero questions.
  // Every r53 episode lives in its level folder.
  // The -r2 re-voice speaks the same script as the episode it replaces, so it keeps that episode's questions.
  it("gives the tu-ou-vous re-voice the same questions as the episode it replaces", () => {
    const old = PODCAST_QUIZZES_R52.find(
      (x) => x.course === "fr" && x.slug === "tu-ou-vous-au-travail",
    );
    const r2 = PODCAST_QUIZZES_R53.find(
      (x) => x.course === "fr" && x.slug === "tu-ou-vous-au-travail-r2",
    );
    expect(r2?.questions).toEqual(old?.questions);
    expect(r2?.folder).toBe(old?.folder);
  });

  it("keys every quiz to the folder the episode is published in", () => {
    expect(PODCAST_QUIZZES_R53.map((x) => `${x.course}/${x.folder}/${x.slug}`).sort()).toEqual(
      EPISODES.map(([c, f, s]) => `${c}/${f}/${s}`).sort(),
    );
  });

  it.each(PODCAST_QUIZZES_R53.map((x) => [x.slug, x] as const))(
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
    for (const quiz of PODCAST_QUIZZES_R53) {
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
    for (const quiz of PODCAST_QUIZZES_R53) {
      for (const question of quiz.questions) {
        const scores = question.choices.map((_, i) => support(question, i).toFixed(2)).join(" / ");
        expect(isGrounded(question), `${quiz.slug}/${question.id}: ${scores}`).toBe(true);
      }
    }
  });

  it("an answer-key swap to ANY wrong choice is caught (0 survivors)", () => {
    const survivors: string[] = [];
    let swaps = 0;
    for (const quiz of PODCAST_QUIZZES_R53) {
      for (const question of quiz.questions) {
        question.choices.forEach((_, i) => {
          if (i === question.answerIndex) return;
          swaps++;
          if (isGrounded({ ...question, answerIndex: i }))
            survivors.push(`${quiz.slug}/${question.id}->#${i}`);
        });
      }
    }
    expect(swaps).toBe(238);
    expect(survivors).toEqual([]);
  });

  it("its seed migration is exactly what the generator builds, version-ordered after every other migration", () => {
    const dir = path.join(process.cwd(), "supabase/migrations");
    const file = "20261212100000_podcast_quiz_seed_r53.sql";
    expect(readFileSync(path.join(dir, file), "utf8")).toBe(
      buildPodcastQuizSeedSql(PODCAST_QUIZZES_R53),
    );
    expect(file > "20261211100000_podcast_quiz_seed_r52.sql").toBe(true);
    // The seed must sort after EVERY other migration, so a later landing forces a bump rather than a silent reorder.
    // Later podcast quiz seeds (r54, r55, ...) are allowed behind it: they depend only on the podcast tables, so a
    // later batch must not force an edit here. Any other migration at or after this version still fails the test.
    const others = readdirSync(dir).filter((f) => f.endsWith(".sql") && f !== file);
    expect(others.filter((f) => f >= file && !isLaterQuizSeed(f, 53))).toEqual([]);
  });

  it("does not give any quiz a repeating answer key, or park most answers in one position", () => {
    for (const quiz of PODCAST_QUIZZES_R53) {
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

  it("does not let the longest option be the right one in more than 40% of questions", () => {
    let total = 0;
    let longest = 0;
    for (const quiz of PODCAST_QUIZZES_R53)
      for (const question of quiz.questions) {
        total++;
        const right = question.choices[question.answerIndex]!.length;
        const others = question.choices.filter((_, i) => i !== question.answerIndex);
        if (others.every((x) => x.length <= right)) longest++;
      }
    expect(total).toBe(119);
    expect(
      longest / total,
      `${longest} of ${total} right answers are the longest option`,
    ).toBeLessThanOrEqual(0.4);
  });

  it("never makes the right answer stand out by being 30% or more longer than every wrong one", () => {
    const tells: string[] = [];
    for (const quiz of PODCAST_QUIZZES_R53)
      for (const question of quiz.questions) {
        const right = question.choices[question.answerIndex]!.length;
        const others = question.choices.filter((_, i) => i !== question.answerIndex);
        if (others.every((x) => right >= 1.3 * x.length)) tells.push(`${quiz.slug}/${question.id}`);
      }
    expect(tells).toEqual([]);
  });

  it("does not swing the tell the other way: the right answer is the shortest option in at most 40% of questions, and never 30% or more shorter than every wrong one", () => {
    let total = 0;
    let shortest = 0;
    const tells: string[] = [];
    for (const quiz of PODCAST_QUIZZES_R53)
      for (const question of quiz.questions) {
        total++;
        const right = question.choices[question.answerIndex]!.length;
        const others = question.choices.filter((_, i) => i !== question.answerIndex);
        if (others.every((x) => x.length >= right)) shortest++;
        if (others.every((x) => x.length >= 1.3 * right)) tells.push(`${quiz.slug}/${question.id}`);
      }
    expect(
      shortest / total,
      `${shortest} of ${total} right answers are the shortest option`,
    ).toBeLessThanOrEqual(0.4);
    expect(tells).toEqual([]);
  });

  it("only waves through quiz seeds of a LATER round, never other migrations", () => {
    expect(isLaterQuizSeed("20261213100000_podcast_quiz_seed_r54.sql", 53)).toBe(true);
    expect(isLaterQuizSeed("20261212100000_podcast_quiz_seed_r53.sql", 53)).toBe(false);
    expect(isLaterQuizSeed("20261211100000_podcast_quiz_seed_r52.sql", 53)).toBe(false);
    expect(isLaterQuizSeed("20261213100000_something_else.sql", 53)).toBe(false);
  });

  it("spreads the right answers roughly evenly over the three positions", () => {
    const counts = [0, 0, 0];
    for (const quiz of PODCAST_QUIZZES_R53)
      for (const question of quiz.questions) counts[question.answerIndex]!++;
    for (const n of counts) expect(n, counts.join("/")).toBeGreaterThanOrEqual(30);
    for (const n of counts) expect(n, counts.join("/")).toBeLessThanOrEqual(50);
  });

  it("never ships a transcript excerpt in the seed", () => {
    const sql = buildPodcastQuizSeedSql(PODCAST_QUIZZES_R53);
    for (const quiz of PODCAST_QUIZZES_R53)
      for (const question of quiz.questions) expect(sql).not.toContain(question.evidence);
  });
});
