// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixture from "../../../tests/fixtures/rehearsal-api.json";
import type { Rehearsal } from "@/lib/rehearsal-api";
import { VOICE_PREFS_STORAGE_KEY } from "@/lib/voice-prefs";

/** The phrasebook of a journey step says its phrases in the journey's voice (the real voice-prefs run; only the network is faked). */
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) } },
}));
vi.mock("@/lib/auth-headers", () => ({ authHeaders: async () => ({}) }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/voice-playback", () => ({
  voicePlayback: () => ({
    stop: vi.fn(),
    unlock: vi.fn(),
    play: vi.fn(async () => ({ result: "played" })),
  }),
}));

const { Phrasebook } = await import("./Phrasebook");

const SPAIN = "aura-2-alvaro-es";
const OTHER = "aura-2-javier-es";
const base = fixture.state.active as unknown as Rehearsal;
const journeyStep = (defaultVoice: string | null): Rehearsal => ({
  ...base,
  course: "es",
  journey: {
    id: "00000000-0000-4000-8000-0000000000a1",
    stepKey: "firstday",
    position: 5,
    total: 6,
    title: "New job in Spain",
    defaultVoice,
  },
});

let voices: string[] = [];
beforeEach(() => {
  voices = [];
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) => {
      voices.push(JSON.parse(String(init?.body)).voice);
      return new Response(new Blob(["a"]), { status: 200 });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const hearFirst = async (r: Rehearsal) => {
  render(<Phrasebook rehearsal={r} onBack={vi.fn()} />);
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: `Hear: ${r.brief.keyPhrases[0]}` }));
  await waitFor(() => expect(voices.length).toBe(1));
};

describe("the phrasebook of a journey step: the voice", () => {
  it("no choice of the learner's: the journey's default voice", async () => {
    await hearFirst(journeyStep(SPAIN));
    expect(voices[0]).toBe(SPAIN);
  });

  it("the learner's own choice wins", async () => {
    localStorage.setItem(VOICE_PREFS_STORAGE_KEY, JSON.stringify({ alphonso: { es: OTHER } }));
    await hearFirst(journeyStep(SPAIN));
    expect(voices[0]).toBe(OTHER);
  });

  it("an ordinary rehearsal (and a journey with no voice of its own) keeps Alphonso's default", async () => {
    await hearFirst(journeyStep(null));
    expect(voices[0]).toBe("aura-2-javier-es");
  });
});
