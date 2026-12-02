// @vitest-environment jsdom
import { MIC_MESSAGES } from "@/lib/mic-errors";
import { __resetVoicePlaybackForTests } from "@/lib/voice-playback";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearOpenerSpeechCache } from "@/lib/opener-speech-cache";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fakeConsentApi, withAiConsent } from "@/lib/__testutils__/ai-consent";
import {
  installFakeAudioContext,
  room,
  QUIET,
  SAMPLE_MS,
  SPEECH,
  restoreSampleClock,
} from "@/lib/__testutils__/fake-audio-context";

const navigate = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => navigate,
    Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

const getSession = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession } },
}));

// V3 package 3a: adaptive difficulty fetches the user's CEFR level on
// mount, same mocking pattern learn.test.tsx already established.
const fetchProgress = vi.fn();
vi.mock("../../lib/sync.functions", () => ({ fetchProgress }));

const invite = vi.hoisted(() => ({ mounts: 0 }));
vi.mock("@/components/HectorInvite", async () => {
  const { useEffect } = await import("react");
  return {
    HectorInvite: ({ source }: { source: string }) => {
      useEffect(() => {
        invite.mounts += 1;
      }, []);
      return <div data-testid="hector-invite" data-source={source} />;
    },
  };
});
const { Route } = await import("./converse_.$scenarioId");
const { getScenario, localizeScenario, scenarioPrompt } = await import("../../data/scenarios");
const { useProgress } = await import("../../lib/progress");

const rawScenario = getScenario("coffee")!;
// Existing assertions read the flat English view; the loader returns the raw record.
const scenario = localizeScenario(rawScenario, "en");
// @ts-expect-error -- overriding the router-bound hook with a plain
// function; the real one needs a <RouterProvider>, which this test
// doesn't set up (nothing else here depends on router context).
Route.useLoaderData = () => ({ scenario: rawScenario });
// The search params the pre-call sheet passes (?mode, ?scene); none by default, as for a link from elsewhere.
const search: { current: Record<string, unknown> } = { current: {} };
// @ts-expect-error -- same as useLoaderData above: no RouterProvider here.
Route.useSearch = () => search.current;

class FakeMediaRecorder {
  static isTypeSupported = vi.fn((mime: string) => mime === "audio/webm");
  state: "inactive" | "recording" = "inactive";
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(
    public stream: MediaStream,
    opts?: { mimeType?: string },
  ) {
    this.mimeType = opts?.mimeType ?? "";
  }
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    stoppedAtRead.push(room.reads);
    this.onstop?.();
  }
}

/** The level-sample count (`room.reads`) at each recorder stop. */
const stoppedAtRead: number[] = [];
let lastRecorder: FakeMediaRecorder | null = null;
const RecorderSpy = vi.fn(function (this: unknown, ...args: [MediaStream, { mimeType?: string }?]) {
  const rec = new FakeMediaRecorder(...args);
  lastRecorder = rec;
  return rec;
}) as unknown as typeof MediaRecorder & {
  isTypeSupported: typeof FakeMediaRecorder.isTypeSupported;
};
RecorderSpy.isTypeSupported = FakeMediaRecorder.isTypeSupported;

const getUserMedia = vi.fn();
const fakeTrack = { stop: vi.fn() };
const fakeStream = { getTracks: () => [fakeTrack] } as unknown as MediaStream;

const audioInstances: {
  play: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}[] = [];
// The app plays every clip on ONE persistent element (src swapped), so a "clip played" is a play() of a real source,
// not a construction. The tap-unlock's silent clip is a data: URI and is not counted.
// A voice clip, not the tap-unlock's silent data: clip or a sound effect.
const isVoiceClip = (src: string) => !src.startsWith("data:") && !src.startsWith("/sfx/");

class FakeAudio {
  src: string;
  constructor(src = "") {
    this.src = src;
  }
  play = vi.fn(() => {
    if (isVoiceClip(this.src)) audioInstances.push(this);
    return Promise.resolve();
  });
  pause = vi.fn();
  onended: (() => void) | null = null;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

/**
 * Renders the page inside the consent provider. A consenting learner (the default) gets the chat; the helper waits
 * for the consent read so every test starts from an open page. Pass fakeConsentApi(null) for the gate instead.
 */
async function renderPage(consentApi = fakeConsentApi(), { waitForChat = true } = {}) {
  const Page = Route.options.component!;
  const result = render(withAiConsent(<Page />, consentApi));
  if (waitForChat) await screen.findByRole("log");
  return result;
}

beforeEach(() => {
  clearOpenerSpeechCache();
  useProgress.setState({ course: "en" });
  // These tests cover the classic screen; the call screen has its own describe below.
  localStorage.setItem("showAlphonsoWhilePractising", "false");
  // jsdom doesn't implement scrollTo on elements.
  Element.prototype.scrollTo = vi.fn();
  getSession.mockReset();
  getSession.mockResolvedValue({ data: { session: null } });
  fetchProgress.mockReset();
  fetchProgress.mockResolvedValue({ cefrLevel: "B1" });
  getUserMedia.mockReset();
  getUserMedia.mockResolvedValue(fakeStream);
  fakeTrack.stop.mockClear();
  audioInstances.length = 0;
  __resetVoicePlaybackForTests();
  Object.defineProperty(navigator, "mediaDevices", {
    value: { getUserMedia },
    configurable: true,
  });
  vi.stubGlobal("MediaRecorder", RecorderSpy);
  vi.stubGlobal("Audio", FakeAudio);
  Object.defineProperty(global.URL, "createObjectURL", {
    value: vi.fn(() => "blob:mock-url"),
    configurable: true,
  });
  Object.defineProperty(global.URL, "revokeObjectURL", {
    value: vi.fn(),
    configurable: true,
  });
  global.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/tts")) return new Response(new Blob(["audio"]), { status: 200 });
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
});

describe("Converse chat page", () => {
  it("offers 'Continue with Hector' only after the learner has sent 3 messages", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat")) return jsonResponse({ content: "Nice." });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    for (const [i, text] of ["one", "two", "three"].entries()) {
      expect(screen.queryByTestId("hector-invite")).toBeNull();
      await user.type(screen.getByPlaceholderText("Type or tap the mic"), text);
      await user.click(screen.getByRole("button", { name: "Send" }));
      await waitFor(() => {
        const chats = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) =>
          String(u).includes("/api/chat"),
        );
        expect(chats).toHaveLength(i + 1);
        expect(screen.getByPlaceholderText("Type or tap the mic")).toBeEnabled();
      });
    }
    expect(screen.getByTestId("hector-invite")).toHaveAttribute(
      "data-source",
      "practice_end_prompt",
    );
  });

  it("keeps the 'Continue with Hector' prompt mounted across later turns (no Pro re-check, an open paywall stays open)", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat")) return jsonResponse({ content: "Nice." });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    invite.mounts = 0;
    const user = userEvent.setup();
    await renderPage();
    for (const [i, text] of ["one", "two", "three", "four", "five"].entries()) {
      await user.type(screen.getByPlaceholderText("Type or tap the mic"), text);
      await user.click(screen.getByRole("button", { name: "Send" }));
      await waitFor(() => {
        const chats = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) =>
          String(u).includes("/api/chat"),
        );
        expect(chats).toHaveLength(i + 1);
        expect(screen.getByPlaceholderText("Type or tap the mic")).toBeEnabled();
      });
    }
    expect(screen.getByTestId("hector-invite")).toBeInTheDocument();
    expect(invite.mounts).toBe(1);
  });

  it("renders the scenario header and opener message", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { name: scenario.title })).toBeInTheDocument();
    expect(screen.getByText(scenario.blurb)).toBeInTheDocument();
    expect(screen.getByRole("log")).toHaveTextContent(scenario.opener);
  });

  it("lets the learner tap the tutor's words to save them, but not their own", async () => {
    const user = userEvent.setup();
    await renderPage();
    const firstWord = scenario.opener.match(/\p{L}+/u)![0];
    await user.click(screen.getAllByRole("button", { name: firstWord })[0]);
    expect(screen.getByRole("dialog", { name: /save this word/i })).toHaveTextContent(firstWord);
  });

  it("leaves the learner's own message as plain text", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.type(screen.getByPlaceholderText("Type or tap the mic"), "A latte please");
    await user.click(screen.getByRole("button", { name: "Send" }));
    const mine = await screen.findByText("A latte please");
    expect(mine.querySelector("button")).toBeNull();
  });

  it("sends a typed message and appends the assistant's reply", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat")) return jsonResponse({ content: "Sure, what size?" });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();

    await user.type(screen.getByPlaceholderText("Type or tap the mic"), "A latte please");
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("Sure, what size?"));
    const [, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(([u]) =>
      String(u).includes("/api/chat"),
    )!;
    const body = JSON.parse(init.body as string);
    expect(body.systemPrompt).toBe(scenario.systemPrompt);
    expect(body.cefrLevel).toBe("B1");
    expect(body.messages).toEqual([
      { role: "assistant", content: scenario.opener },
      { role: "user", content: "A latte please" },
    ]);
  });

  it("sends on Enter without Shift", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/chat")) return jsonResponse({ content: "Got it." });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    const textarea = screen.getByPlaceholderText("Type or tap the mic");
    await user.type(textarea, "Hello{Enter}");
    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("Got it."));
  });

  it("maps a 429 response to a daily-limit message", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/chat")) return new Response("", { status: 429 });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    await user.type(screen.getByPlaceholderText("Type or tap the mic"), "hi{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Daily limit reached — try again tomorrow.",
    );
  });

  it("a 403 ai-consent-required (withdrawn on another device) returns the page to the gate", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/chat")) {
        return new Response(JSON.stringify({ error: "ai-consent-required" }), { status: 403 });
      }
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    await user.type(screen.getByPlaceholderText("Type or tap the mic"), "hi{Enter}");
    expect(await screen.findByRole("button", { name: "Review and allow" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("maps a 402 response to an AI-credits message", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/chat")) return new Response("", { status: 402 });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    await user.type(screen.getByPlaceholderText("Type or tap the mic"), "hi{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "AI credits exhausted. Add credits to keep chatting.",
    );
  });

  it("surfaces the server's own error message for other failures", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/chat")) {
        return new Response(JSON.stringify({ error: "Model unavailable" }), { status: 500 });
      }
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    await user.type(screen.getByPlaceholderText("Type or tap the mic"), "hi{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Model unavailable");
  });

  it("toggles the mute button", async () => {
    const user = userEvent.setup();
    await renderPage();
    const muteButton = screen.getByRole("button", { name: "Mute voice" });
    expect(muteButton).toHaveAttribute("aria-pressed", "true");
    await user.click(muteButton);
    expect(screen.getByRole("button", { name: "Unmute voice" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("records, transcribes, and sends the resulting text", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/stt")) return jsonResponse({ text: "I'd like a latte" });
      if (url.includes("/api/chat")) return jsonResponse({ content: "One latte coming up." });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole("button", { name: "Record a voice message" }));
    await waitFor(() =>
      expect(getUserMedia).toHaveBeenCalledWith({ audio: { echoCancellation: true } }),
    );
    expect(screen.getByRole("button", { name: "Stop recording and send" })).toBeInTheDocument();

    lastRecorder!.ondataavailable?.({ data: new Blob(["x".repeat(2000)]) });
    await user.click(screen.getByRole("button", { name: "Stop recording and send" }));

    expect(await screen.findByText("I'd like a latte")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("One latte coming up."));
    expect(fakeTrack.stop).toHaveBeenCalled();
  });

  it("shows a pronunciation-clarity badge on a voice-transcribed message", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/stt")) return jsonResponse({ text: "good morning", confidence: 0.4 });
      if (url.includes("/api/chat")) return jsonResponse({ content: "Hi there!" });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();

    await user.click(screen.getByRole("button", { name: "Record a voice message" }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    lastRecorder!.ondataavailable?.({ data: new Blob(["x".repeat(2000)]) });
    await user.click(screen.getByRole("button", { name: "Stop recording and send" }));

    expect(await screen.findByText("good morning")).toBeInTheDocument();
    expect(await screen.findByText("Unclear pronunciation")).toBeInTheDocument();
  });

  it("rejects a recording that's too short without calling the STT endpoint", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Record a voice message" }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());

    lastRecorder!.ondataavailable?.({ data: new Blob(["short"]) });
    await user.click(screen.getByRole("button", { name: "Stop recording and send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("That was too short");
    expect(
      (global.fetch as ReturnType<typeof vi.fn>).mock.calls.some(([u]) =>
        String(u).includes("/api/stt"),
      ),
    ).toBe(false);
  });

  it("shows an empty-transcript message when STT returns no text", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/stt")) return jsonResponse({ text: "" });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Record a voice message" }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    lastRecorder!.ondataavailable?.({ data: new Blob(["x".repeat(2000)]) });
    await user.click(screen.getByRole("button", { name: "Stop recording and send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Didn't catch that");
  });

  it("shows a transcription-failed message when STT errors", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("/api/stt")) return new Response("", { status: 500 });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Record a voice message" }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    lastRecorder!.ondataavailable?.({ data: new Blob(["x".repeat(2000)]) });
    await user.click(screen.getByRole("button", { name: "Stop recording and send" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Transcription failed");
  });

  it("shows a permission message when the microphone is denied", async () => {
    getUserMedia.mockRejectedValue(
      Object.assign(new Error("Permission denied"), { name: "NotAllowedError" }),
    );
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Record a voice message" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(MIC_MESSAGES.denied);
    expect(screen.getByRole("button", { name: "Record a voice message" })).toBeInTheDocument();
  });

  it("shows the French variant and sends the French prompt when the course is French", async () => {
    useProgress.setState({ course: "fr" });
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat")) return jsonResponse({ content: "Très bien, et avec ceci ?" });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const fr = localizeScenario(rawScenario, "fr");
    const user = userEvent.setup();
    await renderPage();

    expect(screen.getByRole("heading", { name: "Au café" })).toBeInTheDocument();
    expect(screen.getByRole("log")).toHaveTextContent(fr.opener);
    await waitFor(() => expect(fetchProgress).toHaveBeenCalledWith({ data: { course: "fr" } }));

    await user.type(
      screen.getByPlaceholderText("Type or tap the mic"),
      "Un crème, s'il vous plaît",
    );
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() =>
      expect(screen.getByRole("log")).toHaveTextContent("Très bien, et avec ceci ?"),
    );
    const [, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(([u]) =>
      String(u).includes("/api/chat"),
    )!;
    const body = JSON.parse(init.body as string);
    expect(body.systemPrompt).toBe(scenarioPrompt("coffee", "fr"));
    expect(body.messages[0]).toEqual({ role: "assistant", content: fr.opener });
  });

  it("starts a fresh conversation in the new language when the course changes mid-chat", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat")) return jsonResponse({ content: "Sure, what size?" });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    await user.type(screen.getByPlaceholderText("Type or tap the mic"), "A latte please");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("Sure, what size?"));

    act(() => useProgress.setState({ course: "es" }));

    const log = screen.getByRole("log");
    expect(log).toHaveTextContent(localizeScenario(rawScenario, "es").opener);
    expect(log).not.toHaveTextContent("A latte please");
    expect(log).not.toHaveTextContent(scenario.opener);
  });

  it("shows the AI gate instead of the chat without consent, and sends nothing", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await renderPage(fakeConsentApi(null), { waitForChat: false });
    expect(await screen.findByRole("button", { name: "Review and allow" })).toBeInTheDocument();
    expect(screen.queryByRole("log")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("withdrawing mid-chat and allowing again keeps the transcript and the unsent text", async () => {
    let chatCalls = 0;
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat")) {
        chatCalls += 1;
        if (chatCalls === 1) return jsonResponse({ content: "First reply" });
        return new Response(JSON.stringify({ error: "ai-consent-required" }), { status: 403 });
      }
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    await user.type(screen.getByPlaceholderText("Type or tap the mic"), "hello there");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("First reply"));

    await user.type(screen.getByPlaceholderText("Type or tap the mic"), "second line{Enter}");
    await user.click(await screen.findByRole("button", { name: "Review and allow" }));
    await user.click(await screen.findByRole("button", { name: "Allow" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("log")).toHaveTextContent("hello there");
    expect(screen.getByRole("log")).toHaveTextContent("First reply");
    expect(screen.getByPlaceholderText("Type or tap the mic")).toHaveValue("second line");
  });

  it("has no Report button on the fixed opening line, but has one on a model reply", async () => {
    const user = userEvent.setup();
    await renderPage();
    expect(screen.queryByRole("button", { name: "Report this response" })).toBeNull();
    await user.type(screen.getByPlaceholderText("Type or tap the mic"), "hi");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "Report this response" })).toHaveLength(1),
    );
  });

  it("asks /api/tts for the course's voice and sends the course to /api/chat", async () => {
    useProgress.setState({ course: "fr" });
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat")) return jsonResponse({ content: "Très bien." });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();

    await user.type(
      screen.getByPlaceholderText("Type or tap the mic"),
      "Un crème, s'il vous plaît",
    );
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("Très bien."));

    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const chat = calls.find(([u]) => String(u).includes("/api/chat"))!;
    expect(JSON.parse(chat[1].body as string).course).toBe("fr");
    await waitFor(() => expect(calls.some(([u]) => String(u).includes("/api/tts"))).toBe(true));
    for (const [, init] of calls.filter(([u]) => String(u).includes("/api/tts"))) {
      expect(JSON.parse(init.body as string).course).toBe("fr");
    }
  });

  it("speaks with Alphonso's chosen voice for the course, never Hector's", async () => {
    getSession.mockResolvedValue({
      data: {
        session: {
          user: {
            user_metadata: {
              voices: {
                alphonso: { fr: "aura-2-agathe-fr" },
                hector: { fr: "aura-2-hector-fr" },
              },
            },
          },
        },
      },
    });
    useProgress.setState({ course: "fr" });
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat")) return jsonResponse({ content: "Très bien." });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();

    await user.type(
      screen.getByPlaceholderText("Type or tap the mic"),
      "Un crème, s'il vous plaît",
    );
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent("Très bien."));

    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const chat = calls.find(([u]) => String(u).includes("/api/chat"))!;
    expect(JSON.parse(chat[1].body as string).course).toBe("fr");
    await waitFor(() => expect(calls.some(([u]) => String(u).includes("/api/tts"))).toBe(true));
    const tts = calls.filter(([u]) => String(u).includes("/api/tts"));
    expect(tts.length).toBeGreaterThan(0);
    for (const [, init] of tts) {
      expect(JSON.parse(init.body as string).voice).toBe("aura-2-agathe-fr");
    }
  });
});

describe("Converse call screen (setting on, the default)", () => {
  beforeEach(() => {
    localStorage.removeItem("showAlphonsoWhilePractising");
  });

  async function renderCall() {
    const Page = Route.options.component!;
    const result = render(withAiConsent(<Page />, fakeConsentApi()));
    await screen.findByTestId("call-caption");
    return result;
  }

  it("is a full-screen call: Alphonso hidden from assistive technology, the three controls labelled", async () => {
    await renderCall();
    expect(screen.getByTestId("alphonso-stage")).toHaveAttribute("aria-hidden", "true");
    // The call is the whole page, so it has one heading: the scenario, as a call.
    expect(
      screen.getByRole("heading", { level: 1, name: `Call: ${scenario.title}` }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hold to talk" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show the conversation" })).toBeInTheDocument();
    // Hanging up scores the call first (Practice stars); with no reply yet it goes straight back to Practice.
    fireEvent.click(screen.getByRole("button", { name: "End the call" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/converse" }));
    expect(screen.getByText(scenario.title)).toBeInTheDocument();
    expect(screen.getByTestId("call-timer")).toHaveTextContent("0:00");
    // The caption is a polite live region showing the current utterance only.
    const caption = screen.getByTestId("call-caption");
    expect(caption).toHaveAttribute("aria-live", "polite");
    expect(caption).toHaveTextContent(scenario.opener);
  });

  it("keeps the conversation reachable as text while the sheet is closed, and opens it as a dialog", async () => {
    const user = userEvent.setup();
    await renderCall();
    expect(screen.getByRole("list", { name: "Conversation so far" })).toHaveTextContent(
      scenario.opener,
    );
    expect(screen.queryByRole("dialog", { name: "Conversation" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show the conversation" }));
    const sheet = await screen.findByRole("dialog", { name: "Conversation" });
    expect(sheet).toBeVisible();
    expect(within(sheet).getByRole("log", { name: "Conversation" })).toBeInTheDocument();
    expect(within(sheet).getByPlaceholderText("Type or tap the mic")).toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: "Back to call" }));
    expect(screen.queryByRole("dialog", { name: "Conversation" })).toBeNull();
  });

  it("a typed message from the sheet reaches the caption in the learner's green tint, then the reply replaces it", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat"))
        return jsonResponse({ content: "One latte.", verdict: "correct" });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderCall();
    await user.click(screen.getByRole("button", { name: "Show the conversation" }));
    const sheet = await screen.findByRole("dialog", { name: "Conversation" });
    await user.type(within(sheet).getByPlaceholderText("Type or tap the mic"), "A latte please");
    await user.click(within(sheet).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(screen.getByTestId("call-caption")).toHaveTextContent("One latte."));
    expect(screen.getByTestId("call-caption")).toHaveAttribute("data-mine", "false");
  });

  it("puts the voice mute control in the call bar", async () => {
    const user = userEvent.setup();
    await renderCall();
    await user.click(screen.getByRole("button", { name: "Mute voice" }));
    expect(screen.getByRole("button", { name: "Unmute voice" })).toBeInTheDocument();
  });

  it("holding the talk button records, and releasing it stops", async () => {
    await renderCall();
    const talk = screen.getByRole("button", { name: "Hold to talk" });
    // A real hold (not a tap, which latches the recording on): the clock moves 600 ms between press and release.
    let now = 1_000_000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
    fireEvent.pointerDown(talk);
    await waitFor(() => expect(lastRecorder?.state).toBe("recording"));
    await waitFor(() =>
      expect(screen.getByTestId("call-state")).toHaveTextContent(/listening to you/i),
    );
    expect(screen.getByTestId("you-tile")).toHaveAttribute("data-live", "true");
    now += 600;
    fireEvent.pointerUp(talk);
    clock.mockRestore();
    expect(lastRecorder?.state).toBe("inactive");
  });

  it("says the scenario's opener out loud when the call starts, in Alphonso's voice", async () => {
    getSession.mockResolvedValue({
      data: {
        session: { user: { user_metadata: { voices: { alphonso: { en: "aura-2-thalia-en" } } } } },
      },
    });
    await renderCall();
    await waitFor(() => expect(audioInstances.length).toBeGreaterThan(0));
    const tts = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) =>
      String(u).includes("/api/tts"),
    );
    expect(tts).toHaveLength(1);
    expect(JSON.parse(tts[0][1].body as string)).toMatchObject({
      text: scenario.opener,
      course: "en",
      voice: "aura-2-thalia-en",
    });
    expect(audioInstances[0].play).toHaveBeenCalled();
  });

  it("fetches the opener's voice once: a second call replays it", async () => {
    const first = await renderCall();
    await waitFor(() => expect(audioInstances.length).toBe(1));
    first.unmount();
    await renderCall();
    await waitFor(() => expect(audioInstances.length).toBe(2));
    const tts = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) =>
      String(u).includes("/api/tts"),
    );
    expect(tts).toHaveLength(1);
  });

  it("a voice changed in Settings fetches the opener again, in the new voice", async () => {
    const withVoice = (id: string) =>
      getSession.mockResolvedValue({
        data: { session: { user: { user_metadata: { voices: { alphonso: { en: id } } } } } },
      });
    withVoice("aura-2-thalia-en");
    const first = await renderCall();
    await waitFor(() => expect(audioInstances.length).toBe(1));
    first.unmount();
    withVoice("aura-2-apollo-en");
    await renderCall();
    await waitFor(() => expect(audioInstances.length).toBe(2));
    const voices = (global.fetch as ReturnType<typeof vi.fn>).mock.calls
      .filter(([u]) => String(u).includes("/api/tts"))
      .map(([, init]) => JSON.parse((init as RequestInit).body as string).voice);
    expect(voices).toEqual(["aura-2-thalia-en", "aura-2-apollo-en"]);
  });

  it("talking over Alphonso cuts his voice off, so it is not recorded", async () => {
    await renderCall();
    await waitFor(() => expect(audioInstances.length).toBeGreaterThan(0));
    const opener = audioInstances[audioInstances.length - 1];
    expect(opener.pause).not.toHaveBeenCalled();
    fireEvent.pointerDown(screen.getByRole("button", { name: "Hold to talk" }));
    expect(opener.pause).toHaveBeenCalled();
  });

  it("a voice that finishes loading after the learner hung up is never played", async () => {
    let release: (r: Response) => void = () => {};
    global.fetch = vi.fn((input: RequestInfo | URL) => {
      if (String(input).includes("/api/tts")) return new Promise<Response>((r) => (release = r));
      return Promise.resolve(new Response("{}", { status: 200 }));
    }) as typeof fetch;
    const { unmount } = await renderCall();
    await waitFor(() =>
      expect(
        (global.fetch as ReturnType<typeof vi.fn>).mock.calls.some(([u]) =>
          String(u).includes("/api/tts"),
        ),
      ).toBe(true),
    );
    unmount();
    await act(async () => {
      release(new Response(new Blob(["audio"]), { status: 200 }));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(audioInstances).toHaveLength(0);
  });

  it("a keyboard or screen-reader activation (a click with no pointer) toggles recording", async () => {
    await renderCall();
    const talk = screen.getByRole("button", { name: "Hold to talk" });
    fireEvent.click(talk, { detail: 0 });
    await waitFor(() => expect(lastRecorder?.state).toBe("recording"));
    fireEvent.click(talk, { detail: 0 });
    expect(lastRecorder?.state).toBe("inactive");
  });

  it("with the setting off it is the classic screen: the header, no stage", async () => {
    localStorage.setItem("showAlphonsoWhilePractising", "false");
    await renderPage();
    expect(screen.queryByTestId("alphonso-stage")).toBeNull();
    expect(screen.getByRole("heading", { name: scenario.title })).toBeInTheDocument();
  });
});

describe("Practice stars on a scenario call", () => {
  const scored = {
    kind: "scenario",
    itemKey: "coffee",
    stars: 2,
    bestBefore: 1,
    bestAfter: 2,
    replies: 2,
    rightReplies: 1,
    shortReplies: 0,
    englishReplies: 0,
    finishMinReplies: 3,
  };
  function serve(practice: unknown) {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat"))
        return jsonResponse({ content: "Ah, I see.", verdict: "corrected" });
      if (url.includes("/api/practice")) return jsonResponse(practice);
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
  }
  const calls = (part: string) =>
    (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) => String(u).includes(part));
  async function say(user: ReturnType<typeof userEvent.setup>, text: string, n: number) {
    await user.type(screen.getByPlaceholderText("Type or tap the mic"), text);
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(calls("/api/chat")).toHaveLength(n));
    await waitFor(() => expect(screen.getByPlaceholderText("Type or tap the mic")).toBeEnabled());
  }

  it("every reply carries one call id; finishing sends only that id and shows the server's stars", async () => {
    serve(scored);
    const user = userEvent.setup();
    await renderPage();
    await say(user, "I want coffee", 1);
    await say(user, "Big one", 2);
    const ids = calls("/api/chat").map(([, init]) => JSON.parse(init.body as string).callId);
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids[1]).toBe(ids[0]);

    await user.click(screen.getByRole("button", { name: "Finish" }));
    const result = await screen.findByRole("heading", { name: "Two stars. Well done." });
    expect(JSON.parse(calls("/api/practice")[0][1].body as string)).toEqual({ callId: ids[0] });
    const screenEl = result.closest("[data-practice-result]")!;
    expect(screenEl).toHaveAttribute("data-practice-result", "2");
    expect(screenEl).toHaveTextContent("replies right1/2");
    // The slip is the learner's first corrected reply, with Alphonso's answer.
    expect(screenEl.querySelector("[data-slip]")).toHaveTextContent("I want coffee");
  });

  it("Try again starts a new call with a new id", async () => {
    serve(scored);
    const user = userEvent.setup();
    await renderPage();
    await say(user, "I want coffee", 1);
    const first = JSON.parse(calls("/api/chat")[0][1].body as string).callId;
    await user.click(screen.getByRole("button", { name: "Finish" }));
    await user.click(await screen.findByRole("button", { name: "Try for 3" }));
    await say(user, "A latte, please, to go", 2);
    const second = JSON.parse(calls("/api/chat")[1][1].body as string).callId;
    expect(second).not.toBe(first);
  });

  it("with no reply there is no Finish and nothing to score", async () => {
    serve(scored);
    await renderPage();
    expect(screen.queryByRole("button", { name: "Finish" })).toBeNull();
  });

  it("an unscored call (offline or no judged reply) stays on the screen with the notice and Try again", async () => {
    serve({ error: "no-call" });
    const user = userEvent.setup();
    navigate.mockClear();
    await renderPage();
    await say(user, "Hello", 1);
    await user.click(screen.getByRole("button", { name: "Finish" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You're offline, so this talk wasn't scored. Try again when you're back online.",
    );
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(document.querySelector("[data-practice-result]")).toBeNull();
  });

  it("?mode=call from the pre-call sheet opens the call even when the setting says chat", async () => {
    search.current = { mode: "call" };
    try {
      serve(scored);
      const Page = Route.options.component!;
      render(withAiConsent(<Page />, fakeConsentApi()));
      expect(await screen.findByTestId("call-caption")).toBeInTheDocument();
    } finally {
      search.current = {};
    }
  });
});

describe("Hands-free on a Practice call", () => {
  beforeEach(() => {
    localStorage.removeItem("showAlphonsoWhilePractising");
    localStorage.removeItem("handsFree.preferred.v1");
    localStorage.removeItem("handsFree.safetyNoteSeen.v2");
    installFakeAudioContext();
  });
  afterEach(restoreSampleClock);

  async function renderCall() {
    const Page = Route.options.component!;
    const result = render(withAiConsent(<Page />, fakeConsentApi()));
    await screen.findByTestId("call-caption");
    return result;
  }

  async function openSwitch(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole("button", { name: "Show the conversation" }));
    return await screen.findByRole("switch", { name: "Hands-free" });
  }

  async function turnOn(user: ReturnType<typeof userEvent.setup>) {
    const sw = await openSwitch(user);
    await user.click(sw);
    const note = await screen.findByRole("dialog", { name: "Talk without holding the button" });
    await user.click(within(note).getByRole("button", { name: "Turn on hands-free" }));
    await user.click(screen.getByRole("button", { name: "Back to call" }));
  }

  /** Alphonso's opener finishes playing, so the mic may open. */
  async function openerEnds() {
    await waitFor(() => expect(audioInstances.length).toBeGreaterThan(0));
    await act(async () => {
      audioInstances[audioInstances.length - 1].onended?.();
    });
  }

  const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

  it("is off at the start of every call: the hold-to-talk button, a switch that is off, nothing listening", async () => {
    const user = userEvent.setup();
    await renderCall();
    expect(screen.getByRole("button", { name: "Hold to talk" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
    const sw = await openSwitch(user);
    expect(sw).toHaveAttribute("aria-checked", "false");
    await wait(300);
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it("is free: the switch is on the call with no Pro check at all", async () => {
    const user = userEvent.setup();
    await renderCall();
    expect(await openSwitch(user)).toBeEnabled();
    const fetched = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.map(([u]) => String(u));
    expect(fetched.some((u) => u.includes("pro-status"))).toBe(false);
  });

  it("the first time, a note names Alphonso and says what works best; Cancel leaves it off", async () => {
    const user = userEvent.setup();
    await renderCall();
    await user.click(await openSwitch(user));
    const note = await screen.findByRole("dialog", { name: "Talk without holding the button" });
    expect(note).toHaveTextContent(/Alphonso listens after each reply/);
    expect(note).toHaveTextContent("Don't use it while driving");
    expect(note).toHaveTextContent("Best with earbuds or a quiet room.");
    await user.click(within(note).getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("switch", { name: "Hands-free" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(localStorage.getItem("handsFree.safetyNoteSeen.v2")).toBeNull();
  });

  it("confirming swaps the talk button for Pause, and the note is not shown again on this device", async () => {
    const user = userEvent.setup();
    const first = await renderCall();
    await turnOn(user);
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hold to talk" })).toBeNull();
    expect(localStorage.getItem("handsFree.safetyNoteSeen.v2")).toBe("1");
    first.unmount();

    // A new call starts as the learner left it (on), without the note returning.
    await renderCall();
    expect(await screen.findByRole("button", { name: "Pause" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hold to talk" })).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Talk without holding the button" })).toBeNull();
    const sw = await openSwitch(user);
    expect(sw).toHaveAttribute("aria-checked", "true");
    // Switching it off is remembered too: the next call is hold-to-talk again.
    await user.click(sw);
    // Switched off is remembered as an explicit off, so a Hector call (on by default) respects it.
    expect(localStorage.getItem("handsFree.preferred.v1")).toBe("0");
  });

  it("half-duplex: the mic stays shut while Alphonso speaks and opens only after his voice ends", async () => {
    const user = userEvent.setup();
    await renderCall();
    await turnOn(user);
    await wait(400);
    expect(getUserMedia).not.toHaveBeenCalled();
    await openerEnds();
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(1));
    expect(getUserMedia).toHaveBeenCalledWith({ audio: { echoCancellation: true } });
    await waitFor(() => expect(lastRecorder?.state).toBe("recording"));
    expect(screen.getByTestId("hands-free-status")).toHaveTextContent("Listening. Just talk.");
  });

  it("Practice waits 2.5 s of quiet after the last word before it sends the turn", async () => {
    // Timed by level samples, not by the wall clock: see installFakeAudioContext.
    installFakeAudioContext({ sampleClock: true });
    stoppedAtRead.length = 0;
    const user = userEvent.setup();
    await renderCall();
    await turnOn(user);
    await openerEnds();
    await waitFor(() => expect(lastRecorder?.state).toBe("recording"));
    // Quiet through the 0.3 s calibration, then speech until the call hears it.
    const calibrated = room.reads + 5;
    await waitFor(() => expect(room.reads).toBeGreaterThanOrEqual(calibrated), { timeout: 10_000 });
    room.rms = SPEECH;
    await waitFor(
      () => expect(screen.getByTestId("hands-free-status")).toHaveTextContent("Hearing you..."),
      { timeout: 10_000 },
    );
    room.rms = QUIET;
    await waitFor(() => expect(lastRecorder?.state).toBe("inactive"), { timeout: 15_000 });
    // 2.5 s after the last loud sample: 25 samples, or 26 when the sum of the 0.1 s steps lands a hair short.
    // Hector's 1.2 s would have ended it in 12.
    const quiet = (stoppedAtRead[0]! - room.lastLoudRead) * SAMPLE_MS;
    expect(quiet).toBeGreaterThanOrEqual(2500);
    expect(quiet).toBeLessThanOrEqual(2600);
    expect(stoppedAtRead).toHaveLength(1);
  }, 30_000);

  it("nobody speaking for 8 s pauses with a plain line, and Resume opens a new turn", async () => {
    const user = userEvent.setup();
    await renderCall();
    await turnOn(user);
    await openerEnds();
    await waitFor(() => expect(lastRecorder?.state).toBe("recording"));
    await waitFor(
      () =>
        expect(screen.getByTestId("hands-free-status")).toHaveTextContent(
          "Paused because nobody spoke. Tap Resume to keep talking.",
        ),
      { timeout: 10_000 },
    );
    expect(lastRecorder?.state).toBe("inactive");
    expect(screen.getByRole("button", { name: "Resume" })).toBeInTheDocument();
    const spy = RecorderSpy as unknown as ReturnType<typeof vi.fn>;
    const recorders = spy.mock.calls.length;
    await user.click(screen.getByRole("button", { name: "Resume" }));
    await waitFor(() => expect(spy.mock.calls.length).toBe(recorders + 1));
  }, 20_000);

  it("Pause stops listening; the switch off brings the hold button back and closes the mic", async () => {
    const user = userEvent.setup();
    await renderCall();
    await turnOn(user);
    await openerEnds();
    await waitFor(() => expect(lastRecorder?.state).toBe("recording"));
    await user.click(screen.getByRole("button", { name: "Pause" }));
    expect(lastRecorder?.state).toBe("inactive");
    expect(screen.getByTestId("hands-free-status")).toHaveTextContent("Hands-free is paused.");
    await user.click(await screen.findByRole("button", { name: "Show the conversation" }));
    await user.click(screen.getByRole("switch", { name: "Hands-free" }));
    await user.click(screen.getByRole("button", { name: "Back to call" }));
    expect(screen.getByRole("button", { name: "Hold to talk" })).toBeInTheDocument();
    expect(screen.queryByTestId("hands-free-status")).toBeNull();
  });
});
