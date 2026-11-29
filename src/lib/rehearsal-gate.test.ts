import { describe, expect, it } from "vitest";
import { addGate, isProLapsed } from "./rehearsal-gate";

const entry = (free: boolean) => ({ rehearsal: { free } }) as never;
const n = (count: number, free = false) => Array.from({ length: count }, () => entry(free));

describe("addGate: what tapping Add does first", () => {
  it.each([
    [0, "open"],
    [1, "open"],
    [2, "open"],
    [3, "limit_reached"],
  ])("Pro with %i going (cap 3) -> %s", (count, outcome) => {
    const g = addGate({ pro: "pro", actives: n(count), freeAvailable: false, max: 3 });
    expect(g.kind === "open" ? "open" : g.reason).toBe(outcome);
  });

  it("Pro's cap is the server's number", () => {
    expect(addGate({ pro: "pro", actives: n(2), freeAvailable: false, max: 2 })).toMatchObject({
      reason: "limit_reached",
    });
    expect(addGate({ pro: "pro", actives: n(3), freeAvailable: false, max: 5 }).kind).toBe("open");
  });

  it("free with the free rehearsal going is 'in use', never the Pro cap", () => {
    expect(addGate({ pro: "free", actives: n(1, true), freeAvailable: false, max: 3 })).toEqual({
      kind: "sheet",
      reason: "free_used",
      inUse: true,
    });
  });

  it("free with a Pro-made rehearsal going is a lapse: pro_needed", () => {
    expect(addGate({ pro: "free", actives: n(3, false), freeAvailable: false, max: 3 })).toEqual({
      kind: "sheet",
      reason: "pro_needed",
      inUse: true,
    });
  });

  it("free with nothing going: the add flow while the free one is unused, the spent sheet after", () => {
    expect(addGate({ pro: "free", actives: [], freeAvailable: true, max: 3 }).kind).toBe("open");
    expect(addGate({ pro: "free", actives: [], freeAvailable: false, max: 3 })).toEqual({
      kind: "sheet",
      reason: "free_used",
      inUse: false,
    });
  });

  it("a free learner never gets the cap sheet, whatever they hold", () => {
    for (const count of [0, 1, 3, 9])
      for (const f of [true, false]) {
        const g = addGate({ pro: "free", actives: n(count, f), freeAvailable: !count, max: 3 });
        expect(g.kind === "sheet" && g.reason === "limit_reached").toBe(false);
      }
  });

  it("a Pro learner never gets a free sheet", () => {
    for (const count of [0, 1, 2, 3, 4]) {
      const g = addGate({
        pro: "pro",
        actives: n(count, count === 1),
        freeAvailable: false,
        max: 3,
      });
      expect(g.kind === "sheet" && g.reason !== "limit_reached").toBe(false);
    }
  });

  it.each(["loading", "error"] as const)("Pro status %s: open it, the server decides", (pro) => {
    expect(addGate({ pro, actives: n(3), freeAvailable: false, max: 3 }).kind).toBe("open");
  });
});

describe("isProLapsed", () => {
  it("is not Pro and a Pro-made rehearsal is still going", () => {
    expect(isProLapsed("free", n(1, false))).toBe(true);
  });
  it("is not true for a free learner's own free rehearsal, for Pro, or for nothing going", () => {
    expect(isProLapsed("free", n(1, true))).toBe(false);
    expect(isProLapsed("pro", n(3, false))).toBe(false);
    expect(isProLapsed("free", [])).toBe(false);
    expect(isProLapsed("loading", n(1, false))).toBe(false);
  });
});
