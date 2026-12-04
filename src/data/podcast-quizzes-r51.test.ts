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
} from "./podcast-quizzes";

/** True for a podcast quiz seed migration of a round after `round`. */
const isLaterQuizSeed = (f: string, round: number) => {
  const m = /_podcast_quiz_seed_r(\d+)\.sql$/.exec(f);
  return m !== null && Number(m[1]) > round;
};

const EPISODES = [
  ["en", "tired-all-the-time", "why-sleep-debt-feels-invisible-v2"],
  ["en", "tired-all-the-time", "why-we-scroll-at-1am-v2"],
  ["en", "tired-all-the-time", "why-sunday-evenings-feel-heavy-v2"],
  ["en", "tired-all-the-time", "why-rest-doesnt-feel-restful-v2"],
  ["en", "tired-all-the-time", "why-caffeine-stops-working-v2"],
  ["en", "tired-all-the-time", "why-we-cant-start-good-habits-or-quit-bad-ones-v2"],
  ["en", "tired-all-the-time", "why-the-afternoon-slump-hits-v2"],
  ["en", "tired-all-the-time", "why-we-feel-guilty-when-we-rest-v2"],
  ["en", "tired-all-the-time", "why-burnout-creeps-up-v2"],
  ["en", "tired-all-the-time", "what-real-recovery-looks-like-v2"],
  ["en", "friendships-fade", "why-adult-friendships-get-harder-v2"],
  ["en", "friendships-fade", "why-we-stop-replying-to-friends-v2"],
  ["en", "friendships-fade", "why-we-should-catch-up-never-happens-v2"],
  ["en", "friendships-fade", "why-a-group-chat-can-feel-lonely-v2"],
  ["en", "friendships-fade", "why-we-feel-closer-to-people-online-v2"],
  ["en", "friendships-fade", "why-we-ghost-people-we-like-v2"],
  ["en", "friendships-fade", "why-old-friends-feel-like-strangers-v2"],
  ["en", "friendships-fade", "why-asking-for-help-feels-risky-v2"],
  ["en", "friendships-fade", "why-a-good-friend-can-still-drift-away-v2"],
  ["en", "friendships-fade", "the-small-effort-that-keeps-friendships-alive-v2"],
  ["en", "talk-past-each-other", "why-im-fine-never-means-fine-v2"],
  ["en", "talk-past-each-other", "why-texts-get-misread-v2"],
  ["en", "talk-past-each-other", "why-we-assume-were-understood-v2"],
  ["en", "talk-past-each-other", "why-interrupting-isnt-rude-v2"],
  ["en", "talk-past-each-other", "why-small-talk-feels-awkward-v2"],
  ["en", "talk-past-each-other", "why-feedback-is-hard-to-get-right-v2"],
  ["en", "talk-past-each-other", "why-we-talk-more-than-listen-v2"],
  ["en", "talk-past-each-other", "why-questions-beat-answers-v2"],
  ["en", "bad-with-money", "why-we-feel-richer-after-payday-v2"],
  ["en", "bad-with-money", "why-a-discount-makes-us-spend-more-v2"],
  ["en", "bad-with-money", "why-its-hard-to-cancel-a-subscription-v2"],
  ["en", "bad-with-money", "why-losing-hurts-more-than-gaining-feels-good-v2"],
  ["en", "bad-with-money", "why-we-splurge-right-after-we-save-v2"],
  ["en", "bad-with-money", "why-debt-feels-different-on-paper-v2"],
  ["en", "bad-with-money", "why-money-feels-taboo-to-talk-about-v2"],
  ["en", "bad-with-money", "why-more-money-doesnt-always-feel-like-more-v2"],
] as const;

describe("round 51 podcast quizzes (36 published English C1 dialogue episodes)", () => {
  it("covers exactly the 36 episodes, in their own course, seven questions each, and none already quizzed", () => {
    expect(PODCAST_QUIZZES_R51.map((x) => `${x.course}/${x.slug}`).sort()).toEqual(
      EPISODES.map(([c, , s]) => `${c}/${s}`).sort(),
    );
    for (const quiz of PODCAST_QUIZZES_R51) expect(quiz.questions.length, quiz.slug).toBe(7);
    const taken = new Set(
      [
        ...PODCAST_QUIZZES,
        ...PODCAST_QUIZZES_R47,
        ...PODCAST_QUIZZES_R48,
        ...PODCAST_QUIZZES_R49,
        ...PODCAST_QUIZZES_R50,
      ].map((x) => `${x.course}/${x.slug}`),
    );
    for (const quiz of PODCAST_QUIZZES_R51)
      expect(taken.has(`${quiz.course}/${quiz.slug}`), quiz.slug).toBe(false);
  });

  // The seed matches episodes by (course, folder slug, episode slug): a wrong folder silently seeds zero questions.
  // These episodes live in their series folders, never in the level folder "c1".
  it("keys every quiz to the series folder the episode is published in", () => {
    expect(PODCAST_QUIZZES_R51.map((x) => `${x.course}/${x.folder}/${x.slug}`).sort()).toEqual(
      EPISODES.map(([c, f, s]) => `${c}/${f}/${s}`).sort(),
    );
    const sql = buildPodcastQuizSeedSql(PODCAST_QUIZZES_R51);
    expect(sql).not.toContain("f.slug = 'c1'");
  });

  it.each(PODCAST_QUIZZES_R51.map((x) => [x.slug, x] as const))(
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
    for (const quiz of PODCAST_QUIZZES_R51) {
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
    for (const quiz of PODCAST_QUIZZES_R51) {
      for (const question of quiz.questions) {
        const scores = question.choices.map((_, i) => support(question, i).toFixed(2)).join(" / ");
        expect(isGrounded(question), `${quiz.slug}/${question.id}: ${scores}`).toBe(true);
      }
    }
  });

  it("an answer-key swap to ANY wrong choice is caught (0 survivors)", () => {
    const survivors: string[] = [];
    let swaps = 0;
    for (const quiz of PODCAST_QUIZZES_R51) {
      for (const question of quiz.questions) {
        question.choices.forEach((_, i) => {
          if (i === question.answerIndex) return;
          swaps++;
          if (isGrounded({ ...question, answerIndex: i }))
            survivors.push(`${quiz.slug}/${question.id}->#${i}`);
        });
      }
    }
    expect(swaps).toBe(504);
    expect(survivors).toEqual([]);
  });

  it("its seed migration is exactly what the generator builds, version-ordered after every other migration", () => {
    const dir = path.join(process.cwd(), "supabase/migrations");
    const file = "20261210100000_podcast_quiz_seed_r51.sql";
    expect(readFileSync(path.join(dir, file), "utf8")).toBe(
      buildPodcastQuizSeedSql(PODCAST_QUIZZES_R51),
    );
    expect(file > "20261112140000_podcast_quiz_review.sql").toBe(true);
    // The seed must sort after EVERY other migration, so a later landing forces a bump rather than a silent reorder.
    // Later podcast quiz seeds (r52, r53, ...) are allowed behind it: they depend only on the podcast tables, so a
    // later batch must not force an edit here. Any other migration at or after this version still fails the test.
    const others = readdirSync(dir).filter((f) => f.endsWith(".sql") && f !== file);
    expect(others.filter((f) => f >= file && !isLaterQuizSeed(f, 50))).toEqual([]);
  });

  it("does not give any quiz a repeating answer key, or park most answers in one position", () => {
    for (const quiz of PODCAST_QUIZZES_R51) {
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
    for (const quiz of PODCAST_QUIZZES_R51)
      for (const question of quiz.questions) {
        total++;
        const right = question.choices[question.answerIndex]!.length;
        const others = question.choices.filter((_, i) => i !== question.answerIndex);
        if (others.every((x) => x.length <= right)) longest++;
      }
    expect(total).toBe(252);
    expect(
      longest / total,
      `${longest} of ${total} right answers are the longest option`,
    ).toBeLessThanOrEqual(0.4);
  });

  it("never makes the right answer stand out by being 30% or more longer than every wrong one", () => {
    const tells: string[] = [];
    for (const quiz of PODCAST_QUIZZES_R51)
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
    for (const quiz of PODCAST_QUIZZES_R51)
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
    expect(isLaterQuizSeed("20261211100000_podcast_quiz_seed_r52.sql", 51)).toBe(true);
    expect(isLaterQuizSeed("20261210100000_podcast_quiz_seed_r51.sql", 51)).toBe(false);
    expect(isLaterQuizSeed("20261209100000_podcast_quiz_seed_r50.sql", 51)).toBe(false);
    expect(isLaterQuizSeed("20261211100000_something_else.sql", 51)).toBe(false);
  });

  it("spreads the right answers roughly evenly over the three positions", () => {
    const counts = [0, 0, 0];
    for (const quiz of PODCAST_QUIZZES_R51)
      for (const question of quiz.questions) counts[question.answerIndex]!++;
    for (const n of counts) expect(n, counts.join("/")).toBeGreaterThanOrEqual(66);
    for (const n of counts) expect(n, counts.join("/")).toBeLessThanOrEqual(102);
  });

  it("never ships a transcript excerpt in the seed", () => {
    const sql = buildPodcastQuizSeedSql(PODCAST_QUIZZES_R51);
    for (const quiz of PODCAST_QUIZZES_R51)
      for (const question of quiz.questions) expect(sql).not.toContain(question.evidence);
  });
});
