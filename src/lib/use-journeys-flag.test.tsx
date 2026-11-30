// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

const account = vi.hoisted(() => ({ id: "u1" }));
vi.mock("@/lib/auth-headers", () => ({
  authHeaders: async () => ({ Authorization: "Bearer t" }),
  currentUserId: async () => account.id,
}));

const { useJourneysFlag, resetJourneysFlagCache } = await import("./use-journeys-flag");

beforeEach(() => {
  account.id = "u1";
  resetJourneysFlagCache();
});
afterEach(() => vi.unstubAllGlobals());
const answer = (fn: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(fn));

describe("useJourneysFlag", () => {
  it("is null while the read is pending", () => {
    answer(() => new Promise(() => {}));
    const { result } = renderHook(() => useJourneysFlag());
    expect(result.current).toEqual({ on: null, userId: null });
  });

  it("settles true when the server says so for this account", async () => {
    answer(async () => Response.json({ features: { journeys: true } }));
    const { result } = renderHook(() => useJourneysFlag());
    await waitFor(() => expect(result.current).toEqual({ on: true, userId: "u1" }));
  });

  it("settled: false (not null) once the read completed and journeys are off", async () => {
    answer(async () => Response.json({ features: { journeys: false } }));
    const { result } = renderHook(() => useJourneysFlag({ settle: true }));
    await waitFor(() => expect(result.current.on).toBe(false));
  });

  it("not settled (Learn): off never changes state, so Learn does not re-render for it", async () => {
    const f = vi.fn(async () => Response.json({ features: { journeys: false } }));
    vi.stubGlobal("fetch", f);
    let renders = 0;
    const { result } = renderHook(() => {
      renders++;
      return useJourneysFlag();
    });
    await waitFor(() => expect(f).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 30));
    expect(result.current).toEqual({ on: null, userId: null });
    expect(renders).toBe(1);
  });

  it("settles false when the read fails or answers something that is not true", async () => {
    for (const f of [
      async () => {
        throw new Error("offline");
      },
      async () => new Response("{}", { status: 500 }),
      async () => Response.json({ features: { journeys: "true" } }),
    ]) {
      answer(f);
      const { result, unmount } = renderHook(() => useJourneysFlag({ settle: true }));
      await waitFor(() => expect(result.current.on).toBe(false));
      unmount();
    }
  });

  it("two mounts of the same account make ONE app-config read (the answer is shared for the session)", async () => {
    const f = vi.fn(async () => Response.json({ features: { journeys: true } }));
    vi.stubGlobal("fetch", f);
    const a = renderHook(() => useJourneysFlag({ settle: true }));
    const b = renderHook(() => useJourneysFlag({ settle: true }));
    await waitFor(() => expect(a.result.current.on).toBe(true));
    await waitFor(() => expect(b.result.current.on).toBe(true));
    const c = renderHook(() => useJourneysFlag({ settle: true }));
    await waitFor(() => expect(c.result.current.on).toBe(true));
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("a different account asks again (the answer is per account)", async () => {
    const f = vi.fn(async () => Response.json({ features: { journeys: true } }));
    vi.stubGlobal("fetch", f);
    const a = renderHook(() => useJourneysFlag({ settle: true }));
    await waitFor(() => expect(a.result.current.on).toBe(true));
    account.id = "u2";
    const b = renderHook(() => useJourneysFlag({ settle: true }));
    await waitFor(() => expect(b.result.current).toEqual({ on: true, userId: "u2" }));
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("a failed read is remembered only briefly: it reads as off now and is asked again later", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const f = vi.fn(async () => new Response("{}", { status: 500 }));
      vi.stubGlobal("fetch", f);
      const a = renderHook(() => useJourneysFlag({ settle: true }));
      await waitFor(() => expect(a.result.current.on).toBe(false));
      const b = renderHook(() => useJourneysFlag({ settle: true }));
      await waitFor(() => expect(b.result.current.on).toBe(false));
      expect(f).toHaveBeenCalledTimes(1);
      vi.setSystemTime(Date.now() + 60_000);
      const c = renderHook(() => useJourneysFlag({ settle: true }));
      await waitFor(() => expect(c.result.current.on).toBe(false));
      expect(f).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
