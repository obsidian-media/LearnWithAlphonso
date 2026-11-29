import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getCourse } from "@/data/courses";
import { LEVEL_ORDER, planGoal } from "./learning-goal";
import { lessonsByLevel } from "./learning-goal.server";
import {
  pinnedMoreOf,
  planPath,
  rehearsalPinned,
  type PathInput,
  type PinnedItem,
  type RehearsalPathInput,
} from "./path-plan";

/**
 * The Today and Learn pinned item for the FIRST (nearest) active rehearsal, plus `pinnedMore` (the count of the others),
 * against the shared cases the iOS and Android engines also read.
 */
type Case = {
  name: string;
  input: { today: string; restDay: number | null; rehearsals: RehearsalPathInput[] };
  expected: { pinned: PinnedItem[]; pinnedMore: number };
};
const cases = (
  JSON.parse(
    readFileSync(
      new URL("../../tests/fixtures/rehearsal-path-cases.json", import.meta.url),
      "utf8",
    ),
  ) as { cases: Case[] }
).cases;

const lessons = getCourse("en").curriculum.flatMap((u) => u.lessons);
/** A whole path for a given local day, so the engine's own wiring (first entry, count) is what is tested. */
function pathFor(c: Case["input"]) {
  const now = new Date(`${c.today}T10:00:00Z`);
  const input: PathInput = {
    now,
    course: "en",
    goalPlan: planGoal({
      currentLevel: LEVEL_ORDER[0],
      targetLevel: "A2",
      targetDate: "2027-06-01",
      lessonsByLevel: lessonsByLevel("en"),
      completedAt: {},
      goalCreatedAt: "2026-10-01T00:00:00.000Z",
      now,
    })!,
    goalLabel: "A2 by 1 June",
    profile: { interests: [], dailyMinutes: 10, restDay: c.restDay },
    prefs: { off: [], trimUntil: null },
    skillPct: {},
    candidates: {
      lesson: lessons.slice(0, 20).map((l) => ({
        id: l.id,
        type: "lesson" as const,
        title: l.title,
        subtitle: "",
        minutes: 5,
        level: "A1" as const,
        goals: [],
        interests: [],
        skills: [],
        ref: { kind: "lesson" as const, id: l.id },
      })),
      podcast: [],
      talk: [],
      campaign: [],
      video: [],
    },
    events: [],
    rehearsals: c.rehearsals,
  };
  return planPath(input);
}

describe("the shared pinned-item cases", () => {
  it("has the cases every platform reads", () => {
    expect(cases.length).toBeGreaterThanOrEqual(12);
  });

  it.each(cases.map((c) => [c.name, c] as const))("%s (the pure functions)", (_n, c) => {
    expect(rehearsalPinned(c.input.rehearsals[0], c.input.today, c.input.restDay)).toEqual(
      c.expected.pinned,
    );
    expect(pinnedMoreOf(c.input.rehearsals).pinnedMore ?? 0).toBe(c.expected.pinnedMore);
  });

  it.each(cases.map((c) => [c.name, c] as const))("%s (through the whole path)", (_n, c) => {
    const path = pathFor(c.input);
    expect(path.pinned).toEqual(c.expected.pinned);
    expect(path.pinnedMore ?? 0).toBe(c.expected.pinnedMore);
  });

  it("pinnedMore is ABSENT, not 0, when there is nothing more (a path with at most one rehearsal is what it was)", () => {
    for (const c of cases.filter((x) => x.input.rehearsals.length <= 1))
      expect("pinnedMore" in pathFor(c.input)).toBe(false);
  });

  it("the cases cover every kind of pinned item and a count above 1 (so an engine that ignores either fails)", () => {
    const kinds = new Set(cases.flatMap((c) => c.expected.pinned.map((p) => p.kind)));
    expect([...kinds].sort()).toEqual(["followup", "stage", "warmup_today"]);
    expect(Math.max(...cases.map((c) => c.expected.pinnedMore))).toBeGreaterThanOrEqual(2);
    expect(cases.some((c) => c.expected.pinned.length === 0 && c.expected.pinnedMore > 0)).toBe(
      true,
    );
  });
});
