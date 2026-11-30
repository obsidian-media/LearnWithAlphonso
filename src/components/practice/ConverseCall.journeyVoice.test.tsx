// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalizedScenario } from "@/data/scenarios";
import { DEFAULT_VOICES, VOICE_PREFS_METADATA_KEY } from "@/lib/voice-catalog";

/**
 * The call screen's voice for a journey step. The real voice-prefs and the real journeyVoice run (only the stored
 * account metadata and the network are faked), so this proves the CALL PATH picks the voice, not just the function.
 */
const session = vi.hoisted(() => ({ prefs: undefined as unknown }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({
        data: {
          session: {
            user: {
              user_metadata:
                session.prefs === undefined ? {} : { [VOICE_PREFS_METADATA_KEY]: session.prefs },
            },
          },
        },
      }),
    },
  },
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
  useNavigate: () => vi.fn(),
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/auth-headers", () => ({ authHeaders: async () => ({}) }));
vi.mock("@/lib/sync.functions", () => ({ fetchProgress: async () => ({ cefrLevel: null }) }));
vi.mock("@/lib/ai-consent-context", () => ({
  useAiConsent: () => ({ markWithdrawn: vi.fn() }),
  isAiConsentRequired: async () => false,
}));
vi.mock("@/lib/use-reply-voice", () => ({
  useReplyVoice: () => ({ skip: vi.fn(), say: vi.fn(), speaking: false, awaitingTap: false }),
}));
vi.mock("@/lib/use-hands-free", () => ({
  useHandsFreeCapture: () => ({
    state: "idle",
    error: null,
    start: vi.fn(),
    stop: vi.fn(),
    getStream: vi.fn(),
    handsFreeCall: undefined,
  }),
}));
vi.mock("@/lib/avatar/preference", () => ({
  useAvatarPreference: (sel: (s: { enabled: boolean; hydrate: () => () => void }) => unknown) =>
    sel({ enabled: false, hydrate: () => () => {} }),
}));
vi.mock("@/lib/use-call-recap", () => ({ useCallRecap: () => ({ status: "off" }) }));
vi.mock("@/lib/sfx", () => ({ waitForCallCue: async () => {} }));
vi.mock("@/lib/opener-speech-cache", () => ({
  cachedOpenerSpeech: async (_k: string, fetchBlob: () => Promise<Blob | null>) => fetchBlob(),
  openerSpeechKey: () => "k",
}));
vi.mock("@/components/AppShell", () => ({
  LessonFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/PracticeCall", () => ({ PracticeCall: () => null }));
vi.mock("@/components/AiMessageReport", () => ({ AiMessageReport: () => null }));
vi.mock("@/components/ExplainInMyLanguage", () => ({ ExplainInMyLanguage: () => null }));
vi.mock("@/components/HectorInvite", () => ({ HectorInvite: () => null }));
vi.mock("@/components/SaveWord", () => ({ SaveWordHint: () => null }));
vi.mock("@/components/TappableText", () => ({
  TappableText: ({ text }: { text: string }) => <span>{text}</span>,
}));

import { ConverseChatPage } from "./ConverseCall";

const scenario = {
  id: "rehearsal",
  title: "Hola",
  blurb: "",
  emoji: "x",
  opener: "Hola.",
  systemPrompt: "",
} as unknown as LocalizedScenario;

const SPAIN = "aura-2-alvaro-es";
const OTHER = "aura-2-javier-es";

/** The `voice` of the first /api/tts request the call makes (its opener). */
let ttsBodies: { voice?: string; character?: string }[] = [];

function call(over: { defaultVoice?: string | null; persona?: "hector" } = {}) {
  return render(
    <ConverseChatPage
      scenario={scenario}
      course="es"
      mode="chat"
      onRetry={() => {}}
      source={{
        kind: "rehearsal",
        id: "r",
        stage: "warmup",
        ...(over.persona ? { persona: over.persona } : {}),
      }}
      backTo="/rehearse"
      {...(over.defaultVoice !== undefined ? { defaultVoice: over.defaultVoice } : {})}
    />,
  );
}

beforeEach(() => {
  session.prefs = undefined;
  ttsBodies = [];
  Element.prototype.scrollTo = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url) === "/api/tts") {
        ttsBodies.push(JSON.parse(String(init?.body)));
        return new Response(new Blob(["a"]), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the voice of a journey step's call", () => {
  it("no choice of the learner's: the journey's default voice speaks the opener", async () => {
    call({ defaultVoice: SPAIN });
    await waitFor(() => expect(ttsBodies.length).toBeGreaterThan(0), { timeout: 3000 });
    expect(ttsBodies[0].voice).toBe(SPAIN);
  });

  it("the learner's own allowed choice wins over the journey's default", async () => {
    session.prefs = { alphonso: { es: OTHER } };
    call({ defaultVoice: SPAIN });
    await waitFor(() => expect(ttsBodies.length).toBeGreaterThan(0), { timeout: 3000 });
    expect(ttsBodies[0].voice).toBe(OTHER);
  });

  it("an ordinary call (no default voice) keeps the character's own voice", async () => {
    call({ defaultVoice: null });
    await waitFor(() => expect(ttsBodies.length).toBeGreaterThan(0), { timeout: 3000 });
    expect(ttsBodies[0].voice).not.toBe(SPAIN);
  });

  it("Hector never takes the journey's voice", async () => {
    // Hector's own Spanish default is alvaro, so the journey's default here is a different Spain voice.
    const AGUSTINA = "aura-2-agustina-es";
    call({ defaultVoice: AGUSTINA, persona: "hector" });
    await waitFor(() => expect(ttsBodies.length).toBeGreaterThan(0), { timeout: 3000 });
    expect(ttsBodies[0].character).toBe("hector");
    expect(ttsBodies[0].voice).toBe(DEFAULT_VOICES.hector.es);
  });
});
