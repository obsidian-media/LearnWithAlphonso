import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  JOURNEY_DATE_MAX_DAYS,
  JOURNEY_MAX_STEPS,
  JOURNEY_SHARE_LAPSE_DAYS,
  canStartJourneyStep,
  deriveStepStatus,
  isStartableStep,
  validAnchorDate,
} from "./journey-rules";

describe("canStartJourneyStep", () => {
  it("unavailable is a retry for every start, free marker or not, step 1 or later", () => {
    expect(canStartJourneyStep("unavailable", false, 1)).toEqual({ decision: "retry" });
    expect(canStartJourneyStep("unavailable", true, 3)).toEqual({ decision: "retry" });
    expect(canStartJourneyStep("unavailable", false, 3)).toEqual({ decision: "retry" });
    expect(canStartJourneyStep("unavailable", true, 1)).toEqual({ decision: "retry" });
  });

  it("an unrecognised pro state is a retry, never free and never Pro", () => {
    expect(canStartJourneyStep(null as never, false, 1)).toEqual({ decision: "retry" });
    expect(canStartJourneyStep(undefined as never, false, 1)).toEqual({ decision: "retry" });
    expect(canStartJourneyStep("loading" as never, false, 2)).toEqual({ decision: "retry" });
  });

  it("Pro starts any step and never consults the free marker", () => {
    expect(canStartJourneyStep("pro", false, 1)).toEqual({ decision: "ok_pro" });
    expect(canStartJourneyStep("pro", true, 4)).toEqual({ decision: "ok_pro" });
    expect(canStartJourneyStep("pro", true, 1)).toEqual({ decision: "ok_pro" });
  });

  it("a free learner gets step 1 once, then the free-used paywall", () => {
    expect(canStartJourneyStep("free", false, 1)).toEqual({ decision: "ok_free" });
    expect(canStartJourneyStep("free", true, 1)).toEqual({
      decision: "paywall",
      reason: "journey_free_used",
    });
  });

  it("a free learner meets the Pro paywall on every later step", () => {
    for (const used of [false, true]) {
      for (const position of [2, 3, 8]) {
        expect(canStartJourneyStep("free", used, position)).toEqual({
          decision: "paywall",
          reason: "journey_pro",
        });
      }
    }
  });

  it("a nonsense position is never the free step", () => {
    for (const position of [0, -1, 1.5, Number.NaN]) {
      expect(canStartJourneyStep("free", false, position).decision).toBe("paywall");
    }
  });
});

describe("isStartableStep (the order rule)", () => {
  const s = (key: string, progress: "done" | "skipped" | "open", retired?: true) => ({
    key,
    progress,
    ...(retired ? { retired } : {}),
  });

  it("only the first step that is neither done nor skipped can be started", () => {
    const steps = [s("a", "done"), s("b", "skipped"), s("c", "open"), s("d", "open")];
    expect(steps.filter((x) => isStartableStep(steps, x.key)).map((x) => x.key)).toEqual(["c"]);
  });

  it("order does not depend on which of done and skipped came first", () => {
    const steps = [s("a", "skipped"), s("b", "done"), s("c", "open"), s("d", "open")];
    expect(steps.filter((x) => isStartableStep(steps, x.key)).map((x) => x.key)).toEqual(["c"]);
  });

  it("retired steps are ignored", () => {
    const steps = [s("a", "done"), s("old", "open", true), s("c", "open")];
    expect(isStartableStep(steps, "old")).toBe(false);
    expect(isStartableStep(steps, "c")).toBe(true);
  });

  it("nothing is startable when every step is done or skipped, or the key is unknown", () => {
    const steps = [s("a", "done"), s("b", "skipped")];
    expect(isStartableStep(steps, "a")).toBe(false);
    expect(isStartableStep(steps, "b")).toBe(false);
    expect(isStartableStep(steps, "zzz")).toBe(false);
    expect(isStartableStep([], "a")).toBe(false);
  });

  it("a skipped step is not startable even when it comes first", () => {
    const steps = [s("a", "skipped"), s("b", "open")];
    expect(isStartableStep(steps, "a")).toBe(false);
  });
});

describe("deriveStepStatus", () => {
  type Row = Parameters<typeof deriveStepStatus>[0][number];
  const row = (status: Row["status"], outcomeChoice: string | null, stagesDone: number): Row => ({
    status,
    outcomeChoice,
    stagesDone,
  });

  it("a closed row with a real outcome is done", () => {
    expect(deriveStepStatus([row("done", "well", 3)])).toBe("done");
    for (const choice of ["well", "ok", "hard"]) {
      expect(deriveStepStatus([row("done", choice, 1)])).toBe("done");
    }
  });

  it("three stages done survive a cancel (deleting is the only way to undo)", () => {
    expect(deriveStepStatus([row("cancelled", null, 3)])).toBe("done");
  });

  it("a cancelled row with fewer than three stages is not done and not in progress", () => {
    expect(deriveStepStatus([row("cancelled", null, 1)])).toBe("notStarted");
    expect(deriveStepStatus([row("cancelled", null, 2)])).toBe("notStarted");
  });

  it("a cancelled row never counts through its outcome", () => {
    expect(deriveStepStatus([row("cancelled", "well", 1)])).toBe("notStarted");
  });

  it("an active row with a stage done is in progress", () => {
    expect(deriveStepStatus([row("active", null, 2)])).toBe("inProgress");
    expect(deriveStepStatus([row("active", null, 1)])).toBe("inProgress");
  });

  it("an active row with no stage done is not started (a row alone is not progress)", () => {
    expect(deriveStepStatus([row("active", null, 0)])).toBe("notStarted");
  });

  it("an auto-closed row (outcome none) is done only through its stages", () => {
    expect(deriveStepStatus([row("done", "none", 3)])).toBe("done");
    expect(deriveStepStatus([row("done", "none", 1)])).toBe("notStarted");
    expect(deriveStepStatus([row("done", null, 0)])).toBe("notStarted");
  });

  it("'moved' is not the real thing having happened", () => {
    expect(deriveStepStatus([row("done", "moved", 1)])).toBe("notStarted");
  });

  it("no rows is not started", () => {
    expect(deriveStepStatus([])).toBe("notStarted");
  });

  it("done wins over in progress, and the answer does not depend on the order of the rows", () => {
    const rows = [row("cancelled", null, 1), row("active", null, 2), row("done", "ok", 3)];
    const perms = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ];
    for (const p of perms) expect(deriveStepStatus(p.map((i) => rows[i]))).toBe("done");
    const mixed = [row("cancelled", null, 3), row("active", null, 1)];
    expect(deriveStepStatus(mixed)).toBe("done");
    expect(deriveStepStatus([...mixed].reverse())).toBe("done");
    const prog = [row("cancelled", null, 1), row("active", null, 1)];
    expect(deriveStepStatus(prog)).toBe("inProgress");
    expect(deriveStepStatus([...prog].reverse())).toBe("inProgress");
  });

  it("deleting the rehearsal of a finished step un-does the step (nothing is stored)", () => {
    expect(deriveStepStatus([row("done", "well", 3)])).toBe("done");
    expect(deriveStepStatus([])).toBe("notStarted");
  });
});

describe("validAnchorDate", () => {
  const today = "2026-12-01";
  it("accepts today up to 540 days ahead", () => {
    expect(validAnchorDate(today, "2026-12-01")).toBe(true);
    expect(validAnchorDate(today, "2028-05-24")).toBe(true);
  });
  it("refuses yesterday and 541 days ahead", () => {
    expect(validAnchorDate(today, "2026-11-30")).toBe(false);
    expect(validAnchorDate(today, "2028-05-25")).toBe(false);
  });
  it("refuses impossible days and bad shapes", () => {
    expect(validAnchorDate(today, "2026-02-30")).toBe(false);
    expect(validAnchorDate(today, "2027-02-29")).toBe(false);
    expect(validAnchorDate(today, "2026-12-1")).toBe(false);
    expect(validAnchorDate(today, "2026-12-01T00:00:00Z")).toBe(false);
    expect(validAnchorDate(today, " 2026-12-02")).toBe(false);
    expect(validAnchorDate(today, "")).toBe(false);
  });
  it("refuses anything that is not a string, null included (not sure yet is its own case)", () => {
    for (const v of [null, undefined, 20261201, {}, [], true]) {
      expect(validAnchorDate(today, v)).toBe(false);
    }
  });
  it("refuses a malformed today instead of accepting everything", () => {
    expect(validAnchorDate("not a day", "2026-12-02")).toBe(false);
  });
});

describe("limits", () => {
  it("are the spec's numbers", () => {
    expect(JOURNEY_MAX_STEPS).toBe(8);
    expect(JOURNEY_SHARE_LAPSE_DAYS).toBe(30);
    expect(JOURNEY_DATE_MAX_DAYS).toBe(540);
  });
});

describe("deriveStepStatus against the shared cases", () => {
  type StepCase = {
    name: string;
    rows: Parameters<typeof deriveStepStatus>[0];
    expected: ReturnType<typeof deriveStepStatus>;
  };
  const cases = (
    JSON.parse(
      readFileSync(
        new URL("../../tests/fixtures/journey-step-cases.json", import.meta.url),
        "utf8",
      ),
    ) as { cases: StepCase[] }
  ).cases;

  it("has the cases every platform reads", () => {
    expect(cases.length).toBeGreaterThanOrEqual(12);
  });

  it.each(cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    expect(deriveStepStatus(c.rows)).toBe(c.expected);
    expect(deriveStepStatus([...c.rows].reverse())).toBe(c.expected);
  });
});
