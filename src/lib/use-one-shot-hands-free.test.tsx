// @vitest-environment jsdom
import { act, render, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OneShotHandsFree } from "@/components/OneShotHandsFree";
import { AUTO_ADVANCE_MS, nextLoopRow, useAutoAdvance } from "./use-one-shot-hands-free";
import { oneShotStatusLine, oneShotSubtitle } from "./one-shot-hands-free-copy";

/**
 * Owner answers 2026-12-02 on hands-free for the one-shot exercises: "the next word come by itself after 2 seconds";
 * the phrasebook "loop back to the start and it should be mentioned that it did loop back"; the switch only where the
 * browser can do hands-free, "exactly like calls".
 */
afterEach(() => {
  vi.useRealTimers();
});

describe("the next word comes by itself after 2 seconds", () => {
  it("advances once after AUTO_ADVANCE_MS and counts 2 then 1", () => {
    vi.useFakeTimers();
    const onAdvance = vi.fn();
    const { result } = renderHook(() =>
      useAutoAdvance({ active: true, reduceMotion: false, onAdvance }),
    );
    expect(AUTO_ADVANCE_MS).toBe(2000);
    expect(result.current).toBe(2);
    act(() => void vi.advanceTimersByTime(1000));
    expect(result.current).toBe(1);
    expect(onAdvance).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1100));
    expect(onAdvance).toHaveBeenCalledTimes(1);
  });

  it("waits for the learner's Next with Reduce Motion, and when not active", () => {
    vi.useFakeTimers();
    const onAdvance = vi.fn();
    const calm = renderHook(() => useAutoAdvance({ active: true, reduceMotion: true, onAdvance }));
    const idle = renderHook(() =>
      useAutoAdvance({ active: false, reduceMotion: false, onAdvance }),
    );
    act(() => void vi.advanceTimersByTime(5000));
    expect(onAdvance).not.toHaveBeenCalled();
    expect(calm.result.current).toBeNull();
    expect(idle.result.current).toBeNull();
  });

  it("does not advance if the learner moved on first (the screen goes inactive)", () => {
    vi.useFakeTimers();
    const onAdvance = vi.fn();
    const { rerender } = renderHook(
      ({ active }) => useAutoAdvance({ active, reduceMotion: false, onAdvance }),
      { initialProps: { active: true } },
    );
    act(() => void vi.advanceTimersByTime(1000));
    rerender({ active: false });
    act(() => void vi.advanceTimersByTime(3000));
    expect(onAdvance).not.toHaveBeenCalled();
  });
});

describe("a hidden tab does not bring the next word", () => {
  it("waits instead of advancing while the tab is hidden", () => {
    vi.useFakeTimers();
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    const onAdvance = vi.fn();
    renderHook(() => useAutoAdvance({ active: true, reduceMotion: false, onAdvance }));
    act(() => void vi.advanceTimersByTime(3000));
    expect(onAdvance).not.toHaveBeenCalled();
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
  });

  it("shows no countdown while hidden, and starts the two seconds afresh when the tab comes back", () => {
    vi.useFakeTimers();
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    const onAdvance = vi.fn();
    const { result } = renderHook(() =>
      useAutoAdvance({ active: true, reduceMotion: false, onAdvance }),
    );
    expect(result.current).toBeNull();
    act(() => void vi.advanceTimersByTime(5000));
    expect(onAdvance).not.toHaveBeenCalled();
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(result.current).toBe(2);
    act(() => void vi.advanceTimersByTime(2100));
    expect(onAdvance).toHaveBeenCalledTimes(1);
  });
});

describe("the phrasebook loop", () => {
  it("goes on row by row, loops back to the first after the last, and says so", () => {
    expect(nextLoopRow(0, 4)).toEqual({ row: 1, loopedBack: false });
    expect(nextLoopRow(2, 4)).toEqual({ row: 3, loopedBack: false });
    expect(nextLoopRow(3, 4)).toEqual({ row: 0, loopedBack: true });
  });
  it("with one phrase there is nothing to loop back to", () => {
    expect(nextLoopRow(0, 1)).toEqual({ row: 0, loopedBack: false });
  });
});

describe("the switch row", () => {
  it("is not shown where the browser cannot do hands-free", () => {
    const { container } = render(<OneShotHandsFree call={undefined} live nextIn={null} />);
    expect(container.firstChild).toBeNull();
  });

  it("uses the shared words for its lines", () => {
    expect(oneShotStatusLine({ kind: "waiting" })).toBe("Your turn in a moment");
    expect(oneShotStatusLine({ kind: "listening" })).toBe("Listening. Just say it.");
    expect(oneShotStatusLine({ kind: "off" })).toBeNull();
    expect(oneShotSubtitle({ kind: "off" })).toBe("Talks back and listens for you");
    expect(oneShotSubtitle({ kind: "listening" })).toBe("On");
    expect(oneShotSubtitle({ kind: "paused", reason: "byLearner" })).toBe("On, paused");
  });
});
