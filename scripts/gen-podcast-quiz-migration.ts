// Regenerates the podcast quiz seed migrations from src/data/podcast-quizzes.ts.
//   bun scripts/gen-podcast-quiz-migration.ts
import { writeFileSync } from "node:fs";
import path from "node:path";
import {
  PODCAST_QUIZZES,
  PODCAST_QUIZZES_R47,
  PODCAST_QUIZZES_R48,
  PODCAST_QUIZZES_R49,
  PODCAST_QUIZZES_R50,
  PODCAST_QUIZZES_R51,
  PODCAST_QUIZZES_R52,
  PODCAST_QUIZZES_R53,
} from "../src/data/podcast-quizzes";
import { buildPodcastQuizSeedSql } from "../src/lib/podcast-quiz-seed";

const dir = path.join(import.meta.dirname, "../supabase/migrations");
const targets: [string, Parameters<typeof buildPodcastQuizSeedSql>[0]][] = [
  ["20261104100300_podcast_quiz_seed.sql", PODCAST_QUIZZES],
  ["20261121110000_podcast_quiz_seed_r47.sql", PODCAST_QUIZZES_R47],
  ["20261207100000_podcast_quiz_seed_r48.sql", PODCAST_QUIZZES_R48],
  ["20261208100000_podcast_quiz_seed_r49.sql", PODCAST_QUIZZES_R49],
  ["20261209100000_podcast_quiz_seed_r50.sql", PODCAST_QUIZZES_R50],
  ["20261210100000_podcast_quiz_seed_r51.sql", PODCAST_QUIZZES_R51],
  ["20261211100000_podcast_quiz_seed_r52.sql", PODCAST_QUIZZES_R52],
  ["20261212100000_podcast_quiz_seed_r53.sql", PODCAST_QUIZZES_R53],
];
for (const [file, quizzes] of targets) {
  writeFileSync(path.join(dir, file), buildPodcastQuizSeedSql(quizzes));
  console.log(`wrote ${file}`);
}
