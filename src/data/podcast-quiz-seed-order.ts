import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/** True for a podcast quiz seed migration of a round after `round`. */
export const isLaterQuizSeed = (file: string, round: number) => {
  const m = /_podcast_quiz_seed_r(\d+)\.sql$/.exec(file);
  return m !== null && Number(m[1]) > round;
};

/**
 * True when a migration's SQL mentions a podcast quiz table (the seeds write public.podcast_quiz_questions; the
 * prefix also covers any podcast_quiz_* table added later). Comments count too, so the check errs towards blocking.
 */
export const touchesQuizTables = (sql: string) => /\bpodcast_quiz_[a-z0-9_]*/i.test(sql);

/**
 * True when `otherFile` would break the ordering guarantee of the quiz seed `seedFile` (round `round`): it sorts at
 * or after the seed, is not a later round's seed, and touches the tables the seed writes. A later migration that
 * leaves the quiz tables alone cannot change what the seed did, so it is allowed.
 */
export const blocksQuizSeed = (
  seedFile: string,
  round: number,
  otherFile: string,
  otherSql: string,
) =>
  otherFile !== seedFile &&
  otherFile.endsWith(".sql") &&
  otherFile >= seedFile &&
  !isLaterQuizSeed(otherFile, round) &&
  touchesQuizTables(otherSql);

/** Every migration in `dir` that breaks the ordering guarantee of the quiz seed `seedFile`. */
export const migrationsBlockingQuizSeed = (dir: string, seedFile: string, round: number) =>
  readdirSync(dir).filter((f) =>
    blocksQuizSeed(
      seedFile,
      round,
      f,
      f.endsWith(".sql") ? readFileSync(path.join(dir, f), "utf8") : "",
    ),
  );
