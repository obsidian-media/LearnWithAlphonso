// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import fixture from "../../tests/fixtures/journey-api.json";
import { journeyProKnown, showChips, startAllowedLocally, stepLocked } from "./journey-access";
import { parseJourneyState, type JourneyState } from "./journey-api";
import { useJourney } from "./use-journey";

vi.mock("./auth-headers", () => ({ authHeaders: async () => ({}) }));

const st = (k: keyof typeof fixture): JourneyState => {
  const s = parseJourneyState(fixture[k]);
  if (!s) throw new Error(`fixture ${String(k)} does not decode`);
  return s;
};

describe("pro_null: unknown is never free", () => {
  const s = st("pro_null");
  it("shows no chips and locks no step", () => {
    expect(journeyProKnown(s)).toBe(false);
    expect(showChips(s)).toBe(false);
    for (const step of s.journey!.steps) {
      expect(stepLocked(s, step)).toBe(false);
      expect(startAllowedLocally(s, step)).toBe(true);
    }
  });
});

describe("free_pro_false", () => {
  const s = st("free_pro_false");
  it("locks the steps after the first and shows chips", () => {
    expect(showChips(s)).toBe(true);
    const locked = s.journey!.steps.map((x) => stepLocked(s, x));
    expect(locked).toEqual([false, true, true, true, true, true]);
  });
  it("never blocks a Start on its own read", () => {
    for (const step of s.journey!.steps) expect(startAllowedLocally(s, step)).toBe(true);
  });
  it("justPaid with pro:false is unknown: no lock, no chip", () => {
    expect(journeyProKnown(s, true)).toBe(false);
    expect(showChips(s, true)).toBe(false);
    expect(s.journey!.steps.some((x) => stepLocked(s, x, true))).toBe(false);
  });
});

describe("pro true and lapsed", () => {
  it("Pro learners see no chips", () => {
    expect(showChips(st("active_dated"))).toBe(false);
  });
  it("a lapsed learner keeps their started step open and locks only unstarted ones", () => {
    const s = st("lapsed_step3_started");
    expect(s.journey!.steps.map((x) => stepLocked(s, x))).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
  });
  it("pro null with a Pro-marked step never locks (access alone is not enough)", () => {
    const s = st("pro_null");
    const step = { ...s.journey!.steps[1], access: "pro" as const };
    expect(stepLocked(s, step)).toBe(false);
    expect(showChips({ ...s, journey: { ...s.journey!, steps: [step] } })).toBe(false);
  });
  it("no journey, no chips", () => {
    expect(showChips(st("none_available_only"))).toBe(false);
  });
});

describe("useJourney", () => {
  afterEach(() => vi.unstubAllGlobals());
  const ok = () => new Response(JSON.stringify(fixture.active_dated), { status: 200 });

  it("refetches on window focus and on becoming visible", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    const { result } = renderHook(() => useJourney("fr"));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(f).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2));
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(f).toHaveBeenCalledTimes(3));
  });

  it("a failed read is status error, never a state with no journey", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 503 })),
    );
    const { result } = renderHook(() => useJourney("fr"));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.state).toBeNull();
  });

  it("drops a stale response that resolves after a newer one", async () => {
    let first!: (r: Response) => void;
    const f = vi
      .fn()
      .mockImplementationOnce(() => new Promise<Response>((res) => (first = res)))
      .mockImplementation(async () => ok());
    vi.stubGlobal("fetch", f);
    const { result } = renderHook(() => useJourney("fr"));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.state?.pro).toBe(true);
    await act(async () => {
      first(new Response(JSON.stringify(fixture.free_pro_false), { status: 200 }));
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(result.current.state?.pro).toBe(true);
  });

  it("a stale failure does not replace a newer good state", async () => {
    let first!: (r: Response) => void;
    const f = vi
      .fn()
      .mockImplementationOnce(() => new Promise<Response>((res) => (first = res)))
      .mockImplementation(async () => ok());
    vi.stubGlobal("fetch", f);
    const { result } = renderHook(() => useJourney("fr"));
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(async () => {
      first(new Response("{}", { status: 503 }));
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(result.current.status).toBe("ready");
  });

  it("a response after unmount is ignored without error", async () => {
    let first!: (r: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((res) => (first = res))),
    );
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = renderHook(() => useJourney("fr"));
    await waitFor(() => expect(first).toBeTypeOf("function"));
    unmount();
    await act(async () => {
      first(ok());
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });

  it("removes its listeners on unmount", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    const { result, unmount } = renderHook(() => useJourney("fr"));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    unmount();
    f.mockClear();
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    await new Promise((r) => setTimeout(r, 10));
    expect(f).not.toHaveBeenCalled();
  });

  it("a hidden tab does not refetch", async () => {
    const f = vi.fn(async () => ok());
    vi.stubGlobal("fetch", f);
    const { result } = renderHook(() => useJourney("fr"));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    f.mockClear();
    const spy = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    await new Promise((r) => setTimeout(r, 10));
    expect(f).not.toHaveBeenCalled();
    spy.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    spy.mockRestore();
  });

  it("starts loading", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    const { result } = renderHook(() => useJourney("fr"));
    expect(result.current.status).toBe("loading");
  });
});
