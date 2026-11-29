// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
vi.mock("@/lib/avatar/preference", () => ({
  useAvatarPreference: (sel: (s: { enabled: boolean; hydrate: () => () => void }) => unknown) =>
    sel({ enabled: false, hydrate: () => () => {} }),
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
  id: "coffee",
  title: "Coffee",
  blurb: "",
  emoji: "x",
  opener: "Hello!",
  systemPrompt: "p",
} as unknown as LocalizedScenario;

const learnerBubbles = () => document.querySelectorAll(".bg-ds-ink.rounded-br-md");

function setup() {
  render(<ConverseChatPage scenario={scenario} course="en" mode="chat" onRetry={() => {}} />);
  const box = screen.getByPlaceholderText("Type or tap the mic") as HTMLTextAreaElement;
  const send = async (text: string) => {
    fireEvent.change(box, { target: { value: text } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    });
  };
  return { box, send };
}

beforeEach(() => {
  postChat.mockReset();
  Element.prototype.scrollTo = vi.fn();
});
afterEach(cleanup);

describe("a chat reply that fails to send", () => {
  it("leaves the transcript and returns to the box when the server refused it before recording (502)", async () => {
    postChat.mockResolvedValue(
      new Response(JSON.stringify({ error: "empty-reply" }), { status: 502 }),
    );
    const { box, send } = setup();
    await send("I would like a coffee");
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(learnerBubbles()).toHaveLength(0);
    expect(box.value).toBe("I would like a coffee");
  });

  it("keeps it when the connection drops (the server may have recorded it)", async () => {
    postChat.mockRejectedValue(new TypeError("network"));
    const { box, send } = setup();
    await send("I would like a coffee");
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(learnerBubbles()).toHaveLength(1);
    expect(box.value).toBe("");
  });

  it("keeps it when the server answered 200 but the body cannot be read (it recorded the reply)", async () => {
    postChat.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => Promise.reject(new Error("bad json")),
    });
    const { box, send } = setup();
    await send("I would like a coffee");
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(learnerBubbles()).toHaveLength(1);
    expect(box.value).toBe("");
  });
});
