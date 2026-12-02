// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AVATAR_PREFERENCE_KEY } from "@/lib/avatar/layers";
import type { LocalizedScenario } from "@/data/scenarios";

const postChat = vi.fn();
vi.mock("@/lib/chat-request", () => ({ postChat: (...a: unknown[]) => postChat(...a) }));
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
  useReplyVoice: () => ({
    skip: vi.fn(),
    say: vi.fn(),
    speaking: false,
    awaitingTap: false,
  }),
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
vi.mock("@/lib/use-call-recap", () => ({ useCallRecap: () => ({ status: "off" }) }));
vi.mock("@/lib/voice-prefs", () => ({ voiceFor: async () => "v" }));
vi.mock("@/lib/sfx", () => ({ waitForCallCue: async () => {} }));
vi.mock("@/lib/opener-speech-cache", () => ({
  cachedOpenerSpeech: async () => null,
  openerSpeechKey: () => "k",
}));
vi.mock("@/components/AppShell", () => ({
  LessonFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
const callViewRenders = vi.hoisted(() => vi.fn());
vi.mock("@/components/PracticeCall", () => ({
  PracticeCall: () => {
    callViewRenders();
    return null;
  },
}));
vi.mock("@/components/AiMessageReport", () => ({ AiMessageReport: () => null }));
vi.mock("@/components/ExplainInMyLanguage", () => ({ ExplainInMyLanguage: () => null }));
vi.mock("@/components/HectorInvite", () => ({ HectorInvite: () => null }));
vi.mock("@/components/SaveWord", () => ({ SaveWordHint: () => null }));
vi.mock("@/components/TappableText", () => ({
  TappableText: ({ text }: { text: string }) => <span>{text}</span>,
}));

import { ConverseChatPage } from "./ConverseCall";
import { useAvatarPreference } from "@/lib/avatar/preference";

const scenario = {
  id: "coffee",
  title: "Coffee",
  blurb: "",
  emoji: "x",
  opener: "Hello!",
  systemPrompt: "p",
} as unknown as LocalizedScenario;

beforeEach(() => {
  callViewRenders.mockReset();
  localStorage.clear();
  Element.prototype.scrollTo = vi.fn();
});
afterEach(cleanup);

describe("the call screen's first frame follows the stored avatar switch", () => {
  it("never shows the call view when the switch is stored off, even if the store still holds on", () => {
    localStorage.setItem(AVATAR_PREFERENCE_KEY, "false");
    useAvatarPreference.setState({ enabled: true });
    render(
      <ConverseChatPage scenario={scenario} course="en" mode={undefined} onRetry={() => {}} />,
    );
    expect(callViewRenders).not.toHaveBeenCalled();
  });

  it("shows the call view when the switch is stored on", () => {
    localStorage.setItem(AVATAR_PREFERENCE_KEY, "true");
    useAvatarPreference.setState({ enabled: false });
    render(
      <ConverseChatPage scenario={scenario} course="en" mode={undefined} onRetry={() => {}} />,
    );
    expect(callViewRenders).toHaveBeenCalled();
  });
});
