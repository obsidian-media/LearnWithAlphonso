import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { planJourney, type PlanInput } from "./journey-plan";

type Case = {
  name: string;
  input: PlanInput;
  expected: ReturnType<typeof planJourney>;
};
const cases = (
  JSON.parse(
    readFileSync(new URL("../../tests/fixtures/journey-plan-cases.json", import.meta.url), "utf8"),
  ) as { cases: Case[] }
).cases;

const deepFreeze = <T>(v: T): T => {
  if (v && typeof v === "object") {
    Object.freeze(v);
    for (const x of Object.values(v)) deepFreeze(x);
  }
  return v;
};

describe("the journey plan against the shared, hand-written cases", () => {
  it("has the cases every platform reads", () => {
    expect(cases.length).toBeGreaterThanOrEqual(16);
  });

  it.each(cases.map((c) => [c.name, c] as const))("plan: %s", (_name, c) => {
    expect(planJourney(c.input)).toEqual(c.expected);
  });

  it("planJourney is pure: frozen input, the same output twice", () => {
    for (const c of cases) {
      const input = deepFreeze(structuredClone(c.input));
      const a = planJourney(input);
      const b = planJourney(input);
      expect(a).toEqual(b);
      expect(input).toEqual(c.input);
    }
  });

  it("never emits an event date before today, and never a date for a lesson step", () => {
    for (const c of cases) {
      const kinds = new Map(c.input.steps.map((s) => [s.key, s.kind ?? "rehearsal"]));
      for (const s of planJourney(c.input).steps) {
        if (s.eventDate !== null) expect(s.eventDate >= c.input.today).toBe(true);
        if (kinds.get(s.key) === "lesson") expect(s.eventDate).toBeNull();
      }
    }
  });

  it("keeps the steps in order: from never goes backwards", () => {
    for (const c of cases) {
      const froms = planJourney(c.input)
        .steps.map((s) => s.from)
        .filter((f): f is string => f !== null);
      expect(froms).toEqual([...froms].sort());
    }
  });

  it("an undated journey is unknown dates, never 'late': every step is due and none compressed", () => {
    const c = cases.find((x) => x.input.anchor === null)!;
    const plan = planJourney(c.input);
    expect(plan.compressed).toBe(false);
    for (const s of plan.steps) {
      expect(s).toMatchObject({ around: null, from: null, eventDate: null, due: true });
    }
  });

  it("done and skipped steps do not count in the compress counter", () => {
    const base = cases.find((x) => x.name.startsWith("date is today"))!;
    const open = planJourney(base.input).steps.map((s) => s.from);
    const skipped = planJourney({
      ...base.input,
      steps: base.input.steps.map((s) =>
        s.key === "bank" ? { ...s, progress: "skipped" as const } : s,
      ),
    }).steps.map((s) => s.from);
    // counter was the third compressed step (today + 4); without bank in the count it is the second (today + 2)
    expect(open[2]).toBe("2026-12-05");
    expect(skipped[2]).toBe("2026-12-03");
  });

  it("refuses a malformed day instead of planning from NaN", () => {
    const c = cases[0].input;
    expect(() => planJourney({ ...c, today: "2026-13-40" })).toThrow();
    expect(() => planJourney({ ...c, anchor: "soon" })).toThrow();
    expect(() => planJourney({ ...c, today: "" })).toThrow();
  });
});
