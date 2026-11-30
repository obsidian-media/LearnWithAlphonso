// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

vi.mock("@/lib/auth-headers", () => ({
  authHeaders: async () => ({ Authorization: "Bearer t" }),
  currentUserId: async () => "u1",
}));

const { useJourneysFlag } = await import("./use-journeys-flag");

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
});
