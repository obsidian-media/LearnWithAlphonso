import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchRehearsals } from "./rehearsal-api";

vi.mock("./auth-headers", () => ({ authHeaders: async () => ({}) }));

afterEach(() => vi.unstubAllGlobals());
const answer = (status: number, body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );

/**
 * A 409 limit_reached with limit 1 happens when a FREE learner double-taps and loses the race for their one
 * rehearsal. Pro-cap wording ("You have 3 going") there would be false, so only a cap above one means limit_reached.
 */
describe("a 409 limit_reached is Pro's cap only when the cap is more than one", () => {
  const body = (limit?: number) => ({
    error: "limit_reached",
    ...(limit === undefined ? {} : { limit, active: limit }),
  });
  it("limit 3 (Pro at its cap) is limit_reached", async () => {
    answer(409, body(3));
    expect(await fetchRehearsals("en")).toEqual({ ok: false, error: "limit_reached" });
  });
  it("limit 1 (a free learner who lost the race for their one) is active_exists, never the Pro cap", async () => {
    answer(409, body(1));
    expect(await fetchRehearsals("en")).toEqual({ ok: false, error: "active_exists" });
  });
  it("no limit at all reads as active_exists (the safe wording)", async () => {
    answer(409, body());
    expect(await fetchRehearsals("en")).toEqual({ ok: false, error: "active_exists" });
  });
  it("a 409 closed is still closed, and a bare 409 is still active_exists", async () => {
    answer(409, { error: "closed" });
    expect(await fetchRehearsals("en")).toEqual({ ok: false, error: "closed" });
    answer(409, { error: "active_exists" });
    expect(await fetchRehearsals("en")).toEqual({ ok: false, error: "active_exists" });
  });
});
