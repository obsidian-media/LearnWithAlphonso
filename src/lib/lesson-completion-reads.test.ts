import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * PostgREST cuts a response at 1000 rows WITHOUT an error, so a bare read of lesson_completions is only safe when
 * something bounds it. lesson_completions is UNIQUE(user_id, lesson_id) and a course has about 610 lessons, so a read
 * scoped to one course (or one lesson, one week, a count/head query, a single row, a write) cannot reach the cap. A read
 * across all of a learner's courses can, and must go through readAllRows (src/lib/paged-read.ts).
 *
 * This guard reads the source of every place that reads the table and fails when a new read has none of those bounds, so
 * the next "all of a user's completions" read cannot slip in unpaged (BACKLOG 102 (b)).
 */
const ROOT = path.resolve(import.meta.dirname, "../..");
const DIRS = ["src", "supabase/functions"];
const READ_CAP = 1000;

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

const BOUNDS: [name: string, test: RegExp][] = [
  ["paged", /\.range\(/],
  ["count or head", /head:\s*true/],
  ["one course", /\.eq\(\s*"language"/],
  ["one lesson", /\.(eq|in)\(\s*"lesson_id"/],
  ["a time window", /\.gte\(\s*"completed_at"/],
  ["one row", /\.limit\(1\)|\.maybeSingle\(|\.single\(/],
  ["a write", /\.(insert|upsert|update|delete)\(/],
];

type Read = { where: string; bounds: string[] };

function reads(): Read[] {
  const found: Read[] = [];
  for (const dir of DIRS) {
    for (const file of sourceFiles(path.join(ROOT, dir))) {
      const lines = fs.readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        if (!line.includes('.from("lesson_completions")')) return;
        // The statement: this line to the start of the next query (or 8 lines), so a neighbour's bound is not borrowed.
        let end = i + 1;
        while (end < lines.length && end < i + 8 && !lines[end].includes(".from(")) end++;
        const text = lines.slice(i, end).join("\n");
        found.push({
          where: `${path.relative(ROOT, file).replaceAll("\\", "/")}:${i + 1}`,
          bounds: BOUNDS.filter(([, re]) => re.test(text)).map(([name]) => name),
        });
      });
    }
  }
  return found;
}

describe("reads of lesson_completions", () => {
  it("finds the reads (the scan cannot go silent)", () => {
    expect(reads().length).toBeGreaterThanOrEqual(12);
  });

  it("every read is paged or bounded by a course, a lesson, a window, a count, a row or a write", () => {
    const unbounded = reads().filter((r) => r.bounds.length === 0);
    expect(unbounded.map((r) => r.where)).toEqual([]);
  });

  it("the reads across all courses are paged", () => {
    const paged = reads()
      .filter((r) => r.bounds.includes("paged"))
      .map((r) => r.where.split(":")[0]);
    expect(new Set(paged)).toEqual(
      new Set([
        "src/lib/profile.functions.ts",
        "src/lib/sync.functions.ts",
        "supabase/functions/complete-lesson/handler.ts",
      ]),
    );
  });

  it("a course stays well under the API row cap, so a one-course read needs no paging", () => {
    const content = path.join(ROOT, "android/LearnWithAlphonso/app/src/main/assets/content");
    for (const course of ["en", "es", "fr"]) {
      const curriculum = JSON.parse(
        fs.readFileSync(path.join(content, `curriculum-${course}.json`), "utf8"),
      );
      let lessons = 0;
      const walk = (node: unknown): void => {
        if (Array.isArray(node)) node.forEach(walk);
        else if (node && typeof node === "object") {
          const o = node as Record<string, unknown>;
          if (Array.isArray(o.lessons)) lessons += o.lessons.length;
          Object.values(o).forEach(walk);
        }
      };
      walk(curriculum);
      expect(lessons).toBeGreaterThan(500);
      expect(lessons).toBeLessThan(READ_CAP * 0.9);
    }
  });
});
