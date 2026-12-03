import { describe, expect, it } from "vitest";
import { turnGapMp3 } from "./podcast-turn-gap";

// Deepgram's mp3 output, read from a real episode: FF F3 64 C4 = MPEG-2 Layer III, no CRC,
// 48 kbps, 24000 Hz, mono. The gap must be frame-for-frame the same encoding or the byte-joined
// episode decodes wrongly (or not at all) after the first turn.
const DEEPGRAM_FRAME_HEADER = [0xff, 0xf3, 0x64, 0xc4];
const FRAME_BYTES = 144;

describe("turnGapMp3", () => {
  const gap = turnGapMp3();

  it("is whole 144-byte frames, each with Deepgram's exact header", () => {
    expect(gap.length).toBeGreaterThan(0);
    expect(gap.length % FRAME_BYTES).toBe(0);
    for (let at = 0; at < gap.length; at += FRAME_BYTES) {
      expect([...gap.slice(at, at + 4)]).toEqual(DEEPGRAM_FRAME_HEADER);
    }
  });

  it("is a pause of about half a second to a second (24 ms a frame)", () => {
    const seconds = (gap.length / FRAME_BYTES) * 0.024;
    expect(seconds).toBeGreaterThanOrEqual(0.4);
    expect(seconds).toBeLessThanOrEqual(1);
  });

  it("carries no ID3 or Xing header that would sit mid-episode once joined", () => {
    expect(String.fromCharCode(...gap.slice(0, 3))).not.toBe("ID3");
    expect(new TextDecoder("latin1").decode(gap)).not.toMatch(/Xing|Info/);
  });

  it("starts without a bit-reservoir back-pointer, so it decodes after any frame", () => {
    expect(gap[4]).toBe(0);
  });
});
