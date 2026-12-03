// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSayItRightAudio } from "./use-say-it-right-audio";
import { useOneShotHandsFree, useOneShotHandsFreeSetup } from "./use-one-shot-hands-free";

/**
 * Half-duplex, as behaviour not text: hands-free never opens the microphone while the word is being fetched or spoken
 * (review of #890: "listening allowed" used to key on a clip PLAYING, which is set only after the TTS fetch).
 */
beforeEach(() => {
  // A browser that can do hands-free, and a learner who confirmed the note and switched the one-shot setting on.
  Object.defineProperty(window, "AudioContext", {
    configurable: true,
    value: function AudioContext() {},
  });
  window.localStorage.setItem("handsFree.safetyNoteSeen.v2", "1");
  window.localStorage.setItem("handsFree.oneShot.v1", "1");
});
afterEach(() => {
  window.localStorage.clear();
  vi.useRealTimers();
});

const capture = () => ({
  state: "idle" as const,
  starting: false,
  start: vi.fn(async () => {}),
  stop: vi.fn(),
  cancel: vi.fn(),
  getStream: () => null,
});

describe("the mic never opens under the word", () => {
  it("does not begin a turn while the word is being said, and does when it has finished", async () => {
    const cap = capture();
    const { rerender } = renderHook(
      ({ speaking }) => {
        const setup = useOneShotHandsFreeSetup();
        return useOneShotHandsFree(setup, {
          capture: cap,
          live: true,
          speaking,
          failure: null,
          partner: "Alphonso",
        });
      },
      { initialProps: { speaking: true } },
    );
    await act(async () => {});
    expect(cap.start).not.toHaveBeenCalled();
    rerender({ speaking: false });
    await act(async () => {});
    expect(cap.start).toHaveBeenCalledTimes(1);
  });
});

describe("the word counts as being said from the moment it is asked for", () => {
  const model = () => {
    let resolve!: (b: Blob) => void;
    const fetchModel = vi.fn(() => new Promise<Blob>((r) => (resolve = r)));
    const audio = Object.assign(document.createElement("audio"), { play: vi.fn(async () => {}) });
    return { fetchModel, resolve: (b: Blob) => resolve(b), createAudio: () => audio };
  };

  it("speaking is true while the model is still being fetched, before any clip plays", async () => {
    const m = model();
    const { result } = renderHook(() =>
      useSayItRightAudio({
        course: "en",
        resetKey: "a",
        fetchModel: m.fetchModel,
        createAudio: m.createAudio,
        decode: async () => new Float32Array(0),
      }),
    );
    expect(result.current.speaking).toBe(false);
    await act(async () => {
      void result.current.playModel("rhythm");
    });
    // The fetch has not answered: nothing is playing yet, but the word is being said, so the mic must stay closed.
    expect(result.current.playing).toBeNull();
    expect(result.current.speaking).toBe(true);
    await act(async () => {
      m.resolve(new Blob(["x"]));
    });
    expect(result.current.speaking).toBe(true);
  });

  it("speaking clears when the fetch fails and the device voice has had its time", async () => {
    vi.useFakeTimers();
    const speak = vi.fn();
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: { speak, cancel: vi.fn() },
    });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: function (this: { text: string }, t: string) {
        this.text = t;
      },
    });
    const { result } = renderHook(() =>
      useSayItRightAudio({
        course: "en",
        resetKey: "b",
        fetchModel: vi.fn(async () => Promise.reject(new Error("tts"))),
        createAudio: () => document.createElement("audio"),
        decode: async () => new Float32Array(0),
      }),
    );
    await act(async () => {
      await result.current.playModel("rhythm");
    });
    expect(result.current.speaking).toBe(true);
    await act(async () => void vi.advanceTimersByTime(1900));
    expect(result.current.speaking).toBe(false);
  });

  it("stop() ends it at once (a new word, or leaving)", async () => {
    const m = model();
    const { result } = renderHook(() =>
      useSayItRightAudio({
        course: "en",
        resetKey: "c",
        fetchModel: m.fetchModel,
        createAudio: m.createAudio,
        decode: async () => new Float32Array(0),
      }),
    );
    await act(async () => {
      void result.current.playModel("rhythm");
    });
    expect(result.current.speaking).toBe(true);
    await act(async () => result.current.stop());
    expect(result.current.speaking).toBe(false);
  });
});
