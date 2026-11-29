import { vi } from "vitest";
import { LEVEL_SAMPLE_MS } from "../hands-free-loop";

/**
 * A fake AudioContext whose analyser reports a level the test sets, so a hands-free call can be driven in jsdom
 * (which has no Web Audio). `rms` is the amplitude the room reads as: 0.001 is -60 dBFS (quiet), 0.1 is -20 dBFS.
 */
export const room = {
  rms: 0.001,
  /** Level samples taken so far (one per hands-free tick). */
  reads: 0,
  /** The `reads` value of the last sample that read as speech. */
  lastLoudRead: 0,
};
export const QUIET = 0.001;
export const SPEECH = 0.1;

/** The hook's level sample interval, taken from the hands-free loop module (which the hook uses) so the two cannot diverge. */
export const SAMPLE_MS = LEVEL_SAMPLE_MS;
const HANDS_FREE_FFT_SIZE = 2048;

let clockSpy: { mockRestore: () => void } | null = null;

/** Puts `performance.now` back after `installFakeAudioContext({ sampleClock: true })`. */
export function restoreSampleClock(): void {
  clockSpy?.mockRestore();
  clockSpy = null;
}

class FakeAnalyser {
  fftSize = 2048;
  getFloatTimeDomainData(out: Float32Array) {
    // Only the hands-free hook's analyser (fftSize 2048, read once per tick) counts. The level bars read a 512 one on
    // every animation frame, which is not the turn's clock.
    if (this.fftSize === HANDS_FREE_FFT_SIZE) {
      room.reads += 1;
      if (room.rms >= SPEECH) room.lastLoudRead = room.reads;
    }
    out.fill(room.rms);
  }
}

class FakeAudioContext {
  resume = async () => {};
  close = async () => {};
  createMediaStreamSource() {
    return { connect() {}, disconnect() {} };
  }
  createAnalyser() {
    return new FakeAnalyser();
  }
}

/**
 * Installs the fake and starts the room quiet. Call `vi.unstubAllGlobals()` (the tests already do) to remove it.
 *
 * `sampleClock: true` also makes the hook's clock the analyser's: `performance.now` stands still and moves on by
 * SAMPLE_MS at every level sample. The hook times a turn from `performance.now` at each sample, so a test that
 * drives a hands-free turn with real `setTimeout`s depends on how many samples a loaded machine managed to take
 * in that wall-clock window (a stalled event loop takes one tick, not seven). With this clock a turn lasts a
 * fixed number of samples whatever the load, and a test waits for sample counts (`room.reads`), not for time.
 * Pair it with `restoreSampleClock()` in an afterEach.
 */
export function installFakeAudioContext({
  sampleClock = false,
}: { sampleClock?: boolean } = {}): void {
  room.rms = QUIET;
  room.reads = 0;
  room.lastLoudRead = 0;
  restoreSampleClock();
  if (sampleClock) {
    const base = performance.now();
    clockSpy = vi.spyOn(performance, "now").mockImplementation(() => base + room.reads * SAMPLE_MS);
  }
  vi.stubGlobal("AudioContext", FakeAudioContext);
}
