import { describe, expect, it } from "vitest";
import {
  MAX_ACTIVE_FREE,
  MAX_ACTIVE_PRO,
  canCreateRehearsal,
  maxActiveFor,
  sortActives,
} from "./rehearsal-rules";

/**
 * Rehearsals v3: several at once. The cap and its decision, and THE order of the active list (the one ordering the
 * list, the pinned item and the reminder share).
 */
describe("the cap", () => {
  it("is 3 for Pro and 1 for everyone else (the numbers the owner picked)", () => {
    expect(MAX_ACTIVE_PRO).toBe(3);
    expect(MAX_ACTIVE_FREE).toBe(1);
  });

  it.each([
    [0, "ok_pro"],
    [1, "ok_pro"],
    [2, "ok_pro"],
    [3, "limit_reached"],
    [4, "limit_reached"],
  ] as const)("Pro with %i going -> %s", (active, expected) => {
    expect(canCreateRehearsal("pro", false, active)).toBe(expected);
    // The free marker is irrelevant to Pro.
    expect(canCreateRehearsal("pro", true, active)).toBe(expected);
  });

  it.each([
    // [pro, freeUsed, active, expected]
    ["free", false, 0, "ok_free"],
    ["free", true, 0, "paywall"],
    ["free", false, 1, "pro_needed"],
    ["free", true, 1, "paywall"],
    ["free", false, 3, "pro_needed"],
    ["free", true, 3, "paywall"],
  ] as const)("%s, free used %s, %i going -> %s", (pro, used, active, expected) => {
    expect(canCreateRehearsal(pro, used, active)).toBe(expected);
  });

  it("the Pro state being unreadable is retry whatever else is true (never uses the free one, never lets Pro past)", () => {
    for (const used of [true, false])
      for (const active of [0, 1, 3])
        expect(canCreateRehearsal("unavailable", used, active)).toBe("retry");
  });

  it("the cap the database is asked for follows the decision", () => {
    expect(maxActiveFor("ok_pro")).toBe(3);
    expect(maxActiveFor("ok_free")).toBe(1);
  });
});

describe("sortActives: event date, undated last, then created, then id", () => {
  const r = (id: string, eventDate: string | null, createdAt: string) => ({
    id,
    eventDate,
    createdAt,
  });
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

  it("puts the nearest date first and undated last, whatever the input order", () => {
    const a = r("a", "2026-12-09", "2026-11-20T10:00:00Z");
    const b = r("b", "2026-12-02", "2026-11-26T10:00:00Z");
    const c = r("c", null, "2026-11-01T10:00:00Z"); // oldest of all, still last
    for (const input of [
      [a, b, c],
      [c, b, a],
      [b, c, a],
      [a, c, b],
    ])
      expect(ids(sortActives(input))).toEqual(["b", "a", "c"]);
  });

  it("breaks a same-date tie by the earlier creation", () => {
    const late = r("a", "2026-12-02", "2026-11-26T10:00:00Z");
    const early = r("z", "2026-12-02", "2026-11-25T10:00:00Z");
    expect(ids(sortActives([late, early]))).toEqual(["z", "a"]);
    expect(ids(sortActives([early, late]))).toEqual(["z", "a"]);
  });

  it("breaks a full tie by id, and sorts undated ones among themselves by creation then id", () => {
    const same = "2026-11-25T10:00:00Z";
    expect(ids(sortActives([r("b", "2026-12-02", same), r("a", "2026-12-02", same)]))).toEqual([
      "a",
      "b",
    ]);
    expect(
      ids(
        sortActives([r("n2", null, "2026-11-26T10:00:00Z"), r("n1", null, "2026-11-25T10:00:00Z")]),
      ),
    ).toEqual(["n1", "n2"]);
  });

  it("compares creation as an instant, not as text (a different offset or precision)", () => {
    const earlier = r("e", null, "2026-11-25T12:00:00+02:00"); // 10:00Z
    const later = r("l", null, "2026-11-25T10:30:00.5Z");
    expect(ids(sortActives([later, earlier]))).toEqual(["e", "l"]);
  });

  it("returns a new array and leaves its input alone", () => {
    const input = [
      r("b", "2026-12-09", "2026-11-20T10:00:00Z"),
      r("a", "2026-12-02", "2026-11-20T10:00:00Z"),
    ];
    const out = sortActives(input);
    expect(out).not.toBe(input);
    expect(ids(input)).toEqual(["b", "a"]);
  });
});
