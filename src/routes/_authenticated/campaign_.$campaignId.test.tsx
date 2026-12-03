// @vitest-environment jsdom
import { MIC_MESSAGES } from "@/lib/mic-errors";
import { __resetVoicePlaybackForTests } from "@/lib/voice-playback";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearOpenerSpeechCache } from "@/lib/opener-speech-cache";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fakeConsentApi, withAiConsent } from "@/lib/__testutils__/ai-consent";
import { installFakeAudioContext } from "@/lib/__testutils__/fake-audio-context";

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

const reportAiResponse = vi.hoisted(() => vi.fn());
vi.mock("@/lib/social-safety.functions", () => ({ reportAiResponse }));

const fetchProgress = vi.fn();
vi.mock("../../lib/sync.functions", () => ({ fetchProgress }));

const { Route } = await import("./campaign_.$campaignId");
const { getCampaign, localizeCampaign, campaignScenePrompt } = await import("../../data/campaigns");
const { useProgress } = await import("../../lib/progress");

const rawCampaign = getCampaign("city-day")!;
// Existing assertions read the flat English view; the loader returns the raw record.
const campaign = localizeCampaign(rawCampaign, "en");
// @ts-expect-error -- same override pattern as converse_.$scenarioId.test.tsx.
Route.useLoaderData = () => ({ campaign: rawCampaign });
// The search params the pre-call sheet passes (?mode, ?scene); none by default, as for a link from elsewhere.
const search: { current: Record<string, unknown> } = { current: {} };
// @ts-expect-error -- same as useLoaderData above: no RouterProvider here.
Route.useSearch = () => search.current;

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

/** Types and sends `text`, then waits for `reply` to appear as an assistant bubble. */
async function sendAndAwaitReply(
  user: ReturnType<typeof userEvent.setup>,
  text: string,
  reply: string,
) {
  await user.type(screen.getByPlaceholderText("Type or tap the mic"), text);
  await user.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(screen.getByRole("log")).toHaveTextContent(reply));
}

/** Makes /api/practice score the call (the other routes keep their mocks). */
function servePractice(body: unknown) {
  const base = global.fetch;
  global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).includes("/api/practice")
      ? new Response(JSON.stringify(body), { status: 200 })
      : base(input, init),
  ) as typeof fetch;
}
const scored = (stars: number, over: Record<string, unknown> = {}) => ({
  kind: "scene",
  itemKey: "city-day/coffee-stop",
  stars,
  bestBefore: 0,
  bestAfter: stars,
  replies: 3,
  rightReplies: 3,
  shortReplies: 0,
  englishReplies: 0,
  finishMinReplies: 3,
  ...over,
});
/** Ends the scene from the chat header, then takes the result's forward button. */
async function finishAndGoOn(user: ReturnType<typeof userEvent.setup>, label = "Next scene") {
  await user.click(await screen.findByRole("button", { name: "See my result" }));
  await user.click(await screen.findByRole("button", { name: label }));
}

beforeEach(() => {
  clearOpenerSpeechCache();
  // These tests cover the classic screen; the call screen has its own describe below.
  localStorage.setItem("showAlphonsoWhilePractising", "false");
  reportAiResponse.mockReset();
  reportAiResponse.mockResolvedValue({ ok: true });
  useProgress.setState({ course: "en" });
  Element.prototype.scrollTo = vi.fn();
  getSession.mockReset();
  getSession.mockResolvedValue({ data: { session: null } });
  fetchProgress.mockReset();
  fetchProgress.mockResolvedValue({ cefrLevel: "B1" });
  vi.stubGlobal(
    "Audio",
    class {
      src: string;
      constructor(src = "") {
        this.src = src;
      }
      play = vi.fn().mockResolvedValue(undefined);
      pause = vi.fn();
      onended: (() => void) | null = null;
    },
  );
  __resetVoicePlaybackForTests();
  Object.defineProperty(global.URL, "createObjectURL", {
    value: vi.fn(() => "blob:mock-url"),
    configurable: true,
  });
  Object.defineProperty(global.URL, "revokeObjectURL", {
    value: vi.fn(),
    configurable: true,
  });
  let n = 0;
  global.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/tts")) return new Response(new Blob(["audio"]), { status: 200 });
    if (url.includes("/api/chat")) {
      n += 1;
      return jsonResponse({ content: `Reply ${n}` });
    }
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
});

// A voice clip, not the tap-unlock's silent data: clip or a sound effect.
const isVoiceClip = (src: string) => !src.startsWith("data:") && !src.startsWith("/sfx/");

describe("Campaign chat page", () => {
  it("renders the campaign header, first scene's progress label, and opener", async () => {
    await renderPage();
    expect(screen.getByRole("heading", { name: campaign.title })).toBeInTheDocument();
    expect(
      screen.getByText(`Scene 1 of ${campaign.scenes.length} — ${campaign.scenes[0].title}`),
    ).toBeInTheDocument();
    expect(screen.getByRole("log")).toHaveTextContent(campaign.scenes[0].opener);
  });

  it("says the first scene's opener out loud when the campaign starts", async () => {
    await renderPage();
    await waitFor(() =>
      expect(
        (global.fetch as ReturnType<typeof vi.fn>).mock.calls.some(([u]) =>
          String(u).includes("/api/tts"),
        ),
      ).toBe(true),
    );
    const tts = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) =>
      String(u).includes("/api/tts"),
    );
    expect(tts).toHaveLength(1);
    expect(JSON.parse(tts[0][1].body as string).text).toBe(campaign.scenes[0].opener);
  });

  it("sends the composed premise+scene systemPrompt and the full transcript so far", async () => {
    const user = userEvent.setup();
    await renderPage();
    await sendAndAwaitReply(user, "One latte please", "Reply 1");

    const [, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(([u]) =>
      String(u).includes("/api/chat"),
    )!;
    const body = JSON.parse(init.body as string);
    expect(body.systemPrompt).toBe(`${campaign.premise}\n\n${campaign.scenes[0].systemPrompt}`);
    expect(body.messages).toEqual([
      { role: "assistant", content: campaign.scenes[0].opener },
      { role: "user", content: "One latte please" },
    ]);
  });

  it("has no Continue button; See my result ends the scene once the minimum turns are sent, then it advances and carries the transcript forward", async () => {
    const user = userEvent.setup();
    servePractice(scored(1));
    await renderPage();
    const scene = campaign.scenes[0];

    expect(screen.queryByRole("button", { name: /Continue/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "See my result" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Finish" })).not.toBeInTheDocument();

    for (let i = 0; i < scene.minTurns; i++) {
      // One short of the minimum there is no button yet; the last needed reply brings it.
      expect(screen.queryByRole("button", { name: "See my result" })).not.toBeInTheDocument();
      await sendAndAwaitReply(user, `turn ${i}`, `Reply ${i + 1}`);
    }
    expect(screen.queryByRole("button", { name: "Finish" })).not.toBeInTheDocument();

    // The old in-transcript "Continue: <next scene>" is gone; See my result ends the scene and the result
    // screen's Next scene moves on.
    expect(screen.queryByRole("button", { name: /Continue/ })).not.toBeInTheDocument();
    await finishAndGoOn(user);
    // It ended the scene once: one /api/practice finish call, no second one.
    expect(
      (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) =>
        String(u).includes("/api/practice"),
      ),
    ).toHaveLength(1);

    // Now on scene 2: progress label updated, its opener shown.
    expect(
      screen.getByText(`Scene 2 of ${campaign.scenes.length} — ${campaign.scenes[1].title}`),
    ).toBeInTheDocument();
    expect(screen.getByRole("log")).toHaveTextContent(campaign.scenes[1].opener);
    // Scene 1's transcript is still visible/sent -- continuity across scenes.
    expect(screen.getByRole("log")).toHaveTextContent(scene.opener);

    await sendAndAwaitReply(user, "excuse me", `Reply ${scene.minTurns + 1}`);
    const [, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls
      .filter(([u]) => String(u).includes("/api/chat"))
      .pop()!;
    const body = JSON.parse(init.body as string);
    expect(body.systemPrompt).toBe(`${campaign.premise}\n\n${campaign.scenes[1].systemPrompt}`);
    // First message in the sent history is still scene 1's opener.
    expect(body.messages[0]).toEqual({ role: "assistant", content: scene.opener });
  });

  it("restarting the current scene truncates the transcript back to that scene's opener", async () => {
    const user = userEvent.setup();
    await renderPage();
    await sendAndAwaitReply(user, "hello there", "Reply 1");
    expect(screen.getByText("hello there")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Restart this scene" }));

    expect(screen.queryByText("hello there")).not.toBeInTheDocument();
    expect(screen.getByRole("log")).toHaveTextContent(campaign.scenes[0].opener);
  });

  it("restarting the scene says its opener again, from the cache", async () => {
    const user = userEvent.setup();
    const created = URL.createObjectURL as unknown as ReturnType<typeof vi.fn>;
    await renderPage();
    await sendAndAwaitReply(user, "hello there", "Reply 1");
    const ttsBodies = () =>
      (global.fetch as ReturnType<typeof vi.fn>).mock.calls
        .filter(([u]) => String(u).includes("/api/tts"))
        .map(([, init]) => JSON.parse((init as RequestInit).body as string).text);
    await waitFor(() =>
      expect([...ttsBodies()].sort()).toEqual([campaign.scenes[0].opener, "Reply 1"].sort()),
    );
    const before = created.mock.calls.length;

    await user.click(screen.getByRole("button", { name: "Restart this scene" }));

    // Played again (a new clip), without a third /api/tts request.
    await waitFor(() => expect(created.mock.calls.length).toBe(before + 1));
    expect(ttsBodies()).toHaveLength(2);
  });

  it("shows a completion state after finishing the last scene", async () => {
    const user = userEvent.setup();
    servePractice(scored(1));
    await renderPage();

    for (const scene of campaign.scenes) {
      for (let i = 0; i < scene.minTurns; i++) {
        await user.type(screen.getByPlaceholderText("Type or tap the mic"), `msg ${i}`);
        await user.click(screen.getByRole("button", { name: "Send" }));
        await waitFor(() =>
          expect(
            (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) =>
              String(u).includes("/api/chat"),
            ).length,
          ).toBeGreaterThan(0),
        );
      }
      await finishAndGoOn(
        user,
        scene === campaign.scenes[campaign.scenes.length - 1] ? "Finish campaign" : "Next scene",
      );
    }

    expect(await screen.findByText("Nice work — campaign complete!")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Practice" })).toHaveAttribute(
      "href",
      "/converse",
    );
    // The composer is gone once the campaign is finished.
    expect(screen.queryByPlaceholderText("Type or tap the mic")).not.toBeInTheDocument();
  });

  // --- voice + error paths (coverage gap, 2026-09-24) ---
  // These were the bulk of what was untested here (41.5% branch coverage):
  // every one is a user-facing failure message, i.e. exactly the code a
  // user only ever meets when something has already gone wrong.

  /** Installs a controllable MediaRecorder and returns the live instance. */
  function stubMediaRecorder() {
    const instances: FakeRecorder[] = [];
    class FakeRecorder {
      state = "inactive";
      mimeType: string;
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      constructor(_stream: unknown, opts?: { mimeType?: string }) {
        this.mimeType = opts?.mimeType ?? "";
        instances.push(this);
      }
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.onstop?.();
      }
      static isTypeSupported() {
        return true;
      }
    }
    vi.stubGlobal("MediaRecorder", FakeRecorder);
    return instances;
  }

  function stubMicrophone(granted: boolean) {
    const track = { stop: vi.fn() };
    Object.defineProperty(global.navigator, "mediaDevices", {
      value: {
        getUserMedia: granted
          ? vi.fn().mockResolvedValue({ getTracks: () => [track] })
          : vi
              .fn()
              .mockRejectedValue(Object.assign(new Error("denied"), { name: "NotAllowedError" })),
      },
      configurable: true,
    });
  }

  it("explains that the mic is needed when permission is refused", async () => {
    const user = userEvent.setup();
    stubMicrophone(false);
    await renderPage();

    await user.click(await screen.findByRole("button", { name: "Record a voice message" }));

    expect(await screen.findByText(MIC_MESSAGES.denied)).toBeInTheDocument();
    // The button must fall back out of the recording state, or the user is
    // stuck looking at a Stop button that can never stop anything.
    expect(
      await screen.findByRole("button", { name: "Record a voice message" }),
    ).toBeInTheDocument();
  });

  it("rejects a clip too short to be speech instead of sending it", async () => {
    const user = userEvent.setup();
    stubMicrophone(true);
    const recorders = stubMediaRecorder();
    await renderPage();

    await user.click(await screen.findByRole("button", { name: "Record a voice message" }));
    await waitFor(() => expect(recorders.length).toBe(1));
    recorders[0]!.ondataavailable?.({ data: new Blob(["x"]) });
    recorders[0]!.stop();

    expect(await screen.findByText("That was too short — try again.")).toBeInTheDocument();
  });

  it("says it didn't catch anything when transcription comes back empty", async () => {
    const user = userEvent.setup();
    stubMicrophone(true);
    const recorders = stubMediaRecorder();
    const realFetch = global.fetch;
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/api/stt")) return jsonResponse({ text: "   " });
      return realFetch(input, init);
    }) as typeof fetch;
    await renderPage();

    await user.click(await screen.findByRole("button", { name: "Record a voice message" }));
    await waitFor(() => expect(recorders.length).toBe(1));
    recorders[0]!.ondataavailable?.({ data: new Blob(["x".repeat(2000)]) });
    recorders[0]!.stop();

    expect(await screen.findByText("Didn't catch that — try again.")).toBeInTheDocument();
  });

  it("surfaces the server's message when transcription fails outright", async () => {
    const user = userEvent.setup();
    stubMicrophone(true);
    const recorders = stubMediaRecorder();
    const realFetch = global.fetch;
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/api/stt")) {
        return jsonResponse({ error: "Speech service unavailable" }, 503);
      }
      return realFetch(input, init);
    }) as typeof fetch;
    await renderPage();

    await user.click(await screen.findByRole("button", { name: "Record a voice message" }));
    await waitFor(() => expect(recorders.length).toBe(1));
    recorders[0]!.ondataavailable?.({ data: new Blob(["x".repeat(2000)]) });
    recorders[0]!.stop();

    expect(await screen.findByText("Speech service unavailable")).toBeInTheDocument();
  });

  it("stops requesting speech audio once voice is muted", async () => {
    const user = userEvent.setup();
    await renderPage();
    // The opener is spoken on a timer after mount; wait for that first so
    // the assertion below is about the mute, not about timing.
    await waitFor(() =>
      expect(
        (global.fetch as ReturnType<typeof vi.fn>).mock.calls.some((c) =>
          String(c[0]).includes("/api/tts"),
        ),
      ).toBe(true),
    );

    await user.click(screen.getByRole("button", { name: "Mute voice" }));
    (global.fetch as ReturnType<typeof vi.fn>).mockClear();

    await sendAndAwaitReply(user, "hello there", "Reply 1");

    const ttsCalls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter((c) =>
      String(c[0]).includes("/api/tts"),
    );
    expect(ttsCalls).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Unmute voice" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("shows an error when the reply request fails, without losing the transcript", async () => {
    const user = userEvent.setup();
    const realFetch = global.fetch;
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes("/api/chat")) {
        return jsonResponse({ error: "Model is busy" }, 503);
      }
      return realFetch(input, init);
    }) as typeof fetch;
    await renderPage();

    await user.type(await screen.findByPlaceholderText("Type or tap the mic"), "bonjour");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Model is busy")).toBeInTheDocument();
    // The user's own turn stays on screen -- losing it would make the
    // failure look like the message was never sent.
    expect(screen.getByText("bonjour")).toBeInTheDocument();
  });

  it("runs the Spanish story with the Spanish composed prompt when the course is Spanish", async () => {
    useProgress.setState({ course: "es" });
    const es = localizeCampaign(rawCampaign, "es");
    const user = userEvent.setup();
    await renderPage();

    expect(screen.getByRole("heading", { name: es.title })).toBeInTheDocument();
    expect(
      screen.getByText(`Scene 1 of ${es.scenes.length} — ${es.scenes[0].title}`),
    ).toBeInTheDocument();
    expect(screen.getByRole("log")).toHaveTextContent(es.scenes[0].opener);
    await waitFor(() => expect(fetchProgress).toHaveBeenCalledWith({ data: { course: "es" } }));

    await sendAndAwaitReply(user, "Un café de olla, por favor", "Reply 1");
    const [, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(([u]) =>
      String(u).includes("/api/chat"),
    )!;
    const body = JSON.parse(init.body as string);
    expect(body.systemPrompt).toBe(campaignScenePrompt("city-day", "coffee-stop", "es"));
  });

  it("starts a fresh campaign in the new language when the course changes mid-chat", async () => {
    const user = userEvent.setup();
    await renderPage();
    await sendAndAwaitReply(user, "One latte please", "Reply 1");

    act(() => useProgress.setState({ course: "fr" }));

    const log = screen.getByRole("log");
    expect(log).toHaveTextContent(localizeCampaign(rawCampaign, "fr").scenes[0].opener);
    expect(log).not.toHaveTextContent("One latte please");
    expect(
      screen.getByText(`Scene 1 of 3 — ${localizeCampaign(rawCampaign, "fr").scenes[0].title}`),
    ).toBeInTheDocument();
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

  it("a report records the scene the reply was made in, not the scene the learner is on now", async () => {
    const user = userEvent.setup();
    servePractice(scored(1));
    await renderPage();
    const scene = campaign.scenes[0];
    for (let i = 0; i < scene.minTurns; i++) {
      await sendAndAwaitReply(user, `turn ${i}`, `Reply ${i + 1}`);
    }
    await finishAndGoOn(user);
    await sendAndAwaitReply(user, "excuse me", `Reply ${scene.minTurns + 1}`);

    const reportButtons = screen.getAllByRole("button", { name: "Report this response" });
    expect(reportButtons).toHaveLength(scene.minTurns + 1);
    for (const [button, expectedScene] of [
      [reportButtons[0], 0],
      [reportButtons[reportButtons.length - 1], 1],
    ] as const) {
      reportAiResponse.mockClear();
      await user.click(button);
      await user.click(screen.getByRole("button", { name: "Send report" }));
      await waitFor(() => expect(reportAiResponse).toHaveBeenCalledTimes(1));
      const sent = reportAiResponse.mock.calls[0][0].data.context;
      expect(sent.scene_index).toBe(expectedScene);
      expect(sent.campaign_id).toBe("city-day");
      await user.click(await screen.findByRole("button", { name: /close|done/i }));
    }
  });

  it("sends the course to /api/chat and /api/tts", async () => {
    useProgress.setState({ course: "es" });
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat")) return jsonResponse({ content: "Reply 1" });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    await sendAndAwaitReply(user, "Un café de olla, por favor", "Reply 1");

    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const chat = calls.find(([u]) => String(u).includes("/api/chat"))!;
    expect(JSON.parse(chat[1].body as string).course).toBe("es");
    await waitFor(() => expect(calls.some(([u]) => String(u).includes("/api/tts"))).toBe(true));
    for (const [, init] of calls.filter(([u]) => String(u).includes("/api/tts"))) {
      expect(JSON.parse(init.body as string).course).toBe("es");
    }
  });

  it("speaks with Alphonso's chosen voice for the course, never Hector's", async () => {
    getSession.mockResolvedValue({
      data: {
        session: {
          user: {
            user_metadata: {
              voices: {
                alphonso: { es: "aura-2-diana-es" },
                hector: { es: "aura-2-celeste-es" },
              },
            },
          },
        },
      },
    });
    useProgress.setState({ course: "es" });
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/chat")) return jsonResponse({ content: "Reply 1" });
      return new Response(new Blob(["audio"]), { status: 200 });
    }) as typeof fetch;
    const user = userEvent.setup();
    await renderPage();
    await sendAndAwaitReply(user, "Un café de olla, por favor", "Reply 1");

    const calls = (global.fetch as ReturnType<typeof vi.fn>).mock.calls;
    const chat = calls.find(([u]) => String(u).includes("/api/chat"))!;
    expect(JSON.parse(chat[1].body as string).course).toBe("es");
    await waitFor(() => expect(calls.some(([u]) => String(u).includes("/api/tts"))).toBe(true));
    const tts = calls.filter(([u]) => String(u).includes("/api/tts"));
    expect(tts.length).toBeGreaterThan(0);
    for (const [, init] of tts) {
      expect(JSON.parse(init.body as string).voice).toBe("aura-2-diana-es");
    }
  });
});

describe("Campaign call screen (setting on, the default)", () => {
  beforeEach(() => {
    localStorage.removeItem("showAlphonsoWhilePractising");
  });

  async function renderCall() {
    const Page = Route.options.component!;
    const result = render(withAiConsent(<Page />, fakeConsentApi()));
    await screen.findByTestId("call-caption");
    return result;
  }

  it("is the full-screen call in the default study room, with the scene in the call bar", async () => {
    await renderCall();
    expect(screen.getByTestId("alphonso-stage")).toHaveAttribute("aria-hidden", "true");
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: `Call: ${campaign.title}: scene 1 of ${campaign.scenes.length}`,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hold to talk" })).toBeInTheDocument();
    // Hanging up scores the call first (Practice stars); with no reply yet it goes straight back to Practice.
    fireEvent.click(screen.getByRole("button", { name: "End the call" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/converse" }));
    expect(
      screen.getByText(`${campaign.title}: scene 1 of ${campaign.scenes.length}`),
    ).toBeInTheDocument();
    expect(screen.getByTestId("call-caption")).toHaveTextContent(campaign.scenes[0].opener);
    // A campaign keeps today's lesson room (room-light), never the call's own room.
    const bg = screen.getByTestId("call-caption").parentElement!.style.backgroundImage;
    expect(bg).toContain("/avatar/scenes/room-light.webp");
    expect(bg).not.toContain("call-room");
  });

  it("keeps scene progress reachable: no Continue on the call; End the call opens the result, Next scene moves on", async () => {
    const user = userEvent.setup();
    const scene = campaign.scenes[0];
    const base = global.fetch;
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).includes("/api/practice")
        ? new Response(
            JSON.stringify({
              kind: "scene",
              itemKey: "city-day/coffee-stop",
              stars: 2,
              bestBefore: 0,
              bestAfter: 2,
              replies: scene.minTurns,
              rightReplies: scene.minTurns - 1,
              shortReplies: 0,
              englishReplies: 0,
              finishMinReplies: scene.minTurns,
            }),
            { status: 200 },
          )
        : base(input, init),
    ) as typeof fetch;
    await renderCall();
    expect(screen.queryByRole("button", { name: /Continue/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "See my result" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show the conversation" }));
    const sheet = await screen.findByRole("dialog", { name: "Conversation" });
    for (let i = 0; i < scene.minTurns; i++) {
      await user.type(within(sheet).getByPlaceholderText("Type or tap the mic"), `turn ${i}`);
      await user.click(within(sheet).getByRole("button", { name: "Send" }));
      await waitFor(() =>
        expect(within(sheet).getByRole("log")).toHaveTextContent(`Reply ${i + 1}`),
      );
    }
    expect(within(sheet).getByRole("button", { name: "Restart this scene" })).toBeInTheDocument();
    // Neither the sheet's transcript nor the call carries a Continue button any more.
    expect(screen.queryByRole("button", { name: /Continue/ })).not.toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: "Back to call" }));
    expect(screen.queryByRole("button", { name: /Continue/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "End the call" }));
    expect(
      await screen.findByRole("heading", { name: `Two stars. Well done.` }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next scene" }));
    expect(
      screen.getByText(`${campaign.title}: scene 2 of ${campaign.scenes.length}`),
    ).toBeInTheDocument();
    expect(screen.getByTestId("call-caption")).toHaveTextContent(campaign.scenes[1].opener);
  });

  it("holding the talk button records, and releasing it stops", async () => {
    await renderCall();
    const talk = screen.getByRole("button", { name: "Hold to talk" });
    // A real hold (not a tap, which latches the recording on): the clock moves 600 ms between press and release.
    let now = 1_000_000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
    fireEvent.pointerDown(talk);
    await waitFor(() => expect(talk).toHaveAttribute("aria-pressed", "true"));
    now += 600;
    fireEvent.pointerUp(talk);
    clock.mockRestore();
    await waitFor(() => expect(talk).toHaveAttribute("aria-pressed", "false"));
  });

  it("with the setting off it is the classic screen", async () => {
    localStorage.setItem("showAlphonsoWhilePractising", "false");
    await renderPage();
    expect(screen.queryByTestId("alphonso-stage")).toBeNull();
    expect(screen.getByRole("heading", { name: campaign.title })).toBeInTheDocument();
  });
});

describe("Practice stars on a campaign", () => {
  const chatIds = () =>
    (global.fetch as ReturnType<typeof vi.fn>).mock.calls
      .filter(([u]) => String(u).includes("/api/chat"))
      .map(([, init]) => JSON.parse(init.body as string).callId as string);

  it("?scene=N (Continue) starts the campaign at that scene, with its opener and its own prompt", async () => {
    search.current = { scene: 1 };
    try {
      const user = userEvent.setup();
      await renderPage();
      expect(
        screen.getByText(`Scene 2 of ${campaign.scenes.length} — ${campaign.scenes[1].title}`),
      ).toBeInTheDocument();
      expect(screen.getByRole("log")).toHaveTextContent(campaign.scenes[1].opener);
      await sendAndAwaitReply(user, "where is the museum", "Reply 1");
      const [, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.find(([u]) =>
        String(u).includes("/api/chat"),
      )!;
      expect(JSON.parse(init.body as string).systemPrompt).toBe(
        `${campaign.premise}\n\n${campaign.scenes[1].systemPrompt}`,
      );
    } finally {
      search.current = {};
    }
  });

  it("finishing a scene shows its stars; Next scene moves on with a new call id", async () => {
    servePractice({
      kind: "scene",
      itemKey: "city-day/coffee-stop",
      stars: 1,
      bestBefore: 0,
      bestAfter: 1,
      replies: campaign.scenes[0].minTurns,
      rightReplies: 0,
      shortReplies: 1,
      englishReplies: 0,
      finishMinReplies: campaign.scenes[0].minTurns,
    });
    const user = userEvent.setup();
    await renderPage();
    for (let i = 0; i < campaign.scenes[0].minTurns; i++) {
      await sendAndAwaitReply(user, `turn ${i}`, `Reply ${i + 1}`);
    }
    await user.click(await screen.findByRole("button", { name: "See my result" }));
    expect(
      await screen.findByRole("heading", { name: "One star. You finished." }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next scene" }));
    expect(
      screen.getByText(`Scene 2 of ${campaign.scenes.length} — ${campaign.scenes[1].title}`),
    ).toBeInTheDocument();
    await sendAndAwaitReply(user, "excuse me", `Reply ${campaign.scenes[0].minTurns + 1}`);
    const ids = chatIds();
    expect(new Set(ids.slice(0, -1)).size).toBe(1);
    expect(ids.at(-1)).not.toBe(ids[0]);
  });

  it("a scene with no stars has no Next scene: Try again and Done, and Done leaves for Practice", async () => {
    servePractice(scored(0, { replies: 1, rightReplies: 1 }));
    const user = userEvent.setup();
    navigate.mockClear();
    await renderPage();
    for (let i = 0; i < campaign.scenes[0].minTurns; i++)
      await sendAndAwaitReply(user, `hello ${i}`, `Reply ${i + 1}`);
    await user.click(await screen.findByRole("button", { name: "See my result" }));
    expect(await screen.findByRole("heading", { name: "No stars this time" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next scene" })).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(navigate).toHaveBeenCalledWith({ to: "/converse" });
  });

  it("a scene with three stars offers only the forward button", async () => {
    servePractice(scored(3));
    const user = userEvent.setup();
    await renderPage();
    for (let i = 0; i < campaign.scenes[0].minTurns; i++)
      await sendAndAwaitReply(user, `hello ${i}`, `Reply ${i + 1}`);
    await user.click(await screen.findByRole("button", { name: "See my result" }));
    await screen.findByRole("heading", { name: /Three stars/ });
    expect(screen.getByRole("button", { name: "Next scene" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Try for|Play again|Try again/ })).toBeNull();
  });

  it("with no scored result (offline) it stays on the scene: notice, Try again, no navigation, earlier scenes kept", async () => {
    const user = userEvent.setup();
    servePractice(scored(1));
    await renderPage();
    for (let i = 0; i < campaign.scenes[0].minTurns; i++) {
      await sendAndAwaitReply(user, `turn ${i}`, `Reply ${i + 1}`);
    }
    await finishAndGoOn(user);
    // Now on scene 2; the next call comes back unscored.
    global.fetch = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("/api/practice")
        ? new Response("{}", { status: 503 })
        : String(input).includes("/api/chat")
          ? jsonResponse({ content: "Reply x" })
          : new Response(new Blob(["audio"]), { status: 200 }),
    ) as typeof fetch;
    navigate.mockClear();
    for (let i = 0; i < campaign.scenes[1].minTurns; i++)
      await sendAndAwaitReply(user, `excuse me ${i}`, "Reply x");
    await user.click(await screen.findByRole("button", { name: "See my result" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You're offline, so this talk wasn't scored. Try again when you're back online.",
    );
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Next scene" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    // Back on scene 2, with scene 1's transcript still there.
    expect(
      await screen.findByText(`Scene 2 of ${campaign.scenes.length} — ${campaign.scenes[1].title}`),
    ).toBeInTheDocument();
    expect(screen.getByRole("log")).toHaveTextContent(campaign.scenes[0].opener);
  });

  it("restarting a scene starts a new call", async () => {
    const user = userEvent.setup();
    await renderPage();
    await sendAndAwaitReply(user, "hello there", "Reply 1");
    await user.click(screen.getByRole("button", { name: "Restart this scene" }));
    await sendAndAwaitReply(user, "hello again", "Reply 2");
    const ids = chatIds();
    expect(ids[1]).not.toBe(ids[0]);
  });
});

describe("Hands-free across a campaign's scenes", () => {
  const NOTE_KEY = "handsFree.safetyNoteSeen.v2";
  const audios: { src: string; onended: (() => void) | null }[] = [];
  const getUserMedia = vi.fn();

  beforeEach(() => {
    localStorage.removeItem("showAlphonsoWhilePractising");
    localStorage.removeItem("handsFree.preferred.v1");
    // The first-use note is covered with the single scenarios; here it has been read.
    localStorage.setItem(NOTE_KEY, "1");
    installFakeAudioContext();
    audios.length = 0;
    vi.stubGlobal(
      "Audio",
      class {
        src: string;
        constructor(src = "") {
          this.src = src;
        }
        play = vi.fn(() => {
          if (isVoiceClip(this.src)) audios.push(this);
          return Promise.resolve();
        });
        pause = vi.fn();
        onended: (() => void) | null = null;
      },
    );
    __resetVoicePlaybackForTests();
    getUserMedia.mockReset();
    getUserMedia.mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] });
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia },
      configurable: true,
    });
    vi.stubGlobal(
      "MediaRecorder",
      class {
        static isTypeSupported = () => true;
        state = "inactive";
        mimeType = "audio/webm";
        ondataavailable: ((e: { data: Blob }) => void) | null = null;
        onstop: (() => void) | null = null;
        start() {
          this.state = "recording";
        }
        stop() {
          this.state = "inactive";
          this.onstop?.();
        }
      },
    );
  });

  /** Alphonso's voice (a blob, not a sound effect) finishes playing. Waits until it has started. */
  const openerEnds = async (nth = 1) => {
    const voices = () => audios.filter((a) => a.src.startsWith("blob:"));
    await waitFor(() => expect(voices().length).toBeGreaterThanOrEqual(nth));
    await act(async () => {
      voices()[voices().length - 1].onended?.();
    });
  };

  it("is off to start; once on it is carried to the next scene, the mic closed while the result is up", async () => {
    const scored = {
      kind: "scene",
      itemKey: "city-day/coffee-stop",
      stars: 1,
      bestBefore: 0,
      bestAfter: 1,
      replies: campaign.scenes[0].minTurns,
      rightReplies: 0,
      shortReplies: 1,
      englishReplies: 0,
      finishMinReplies: campaign.scenes[0].minTurns,
    };
    const base = global.fetch;
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).includes("/api/practice")
        ? new Response(JSON.stringify(scored), { status: 200 })
        : base(input, init),
    ) as typeof fetch;
    const user = userEvent.setup();
    const Page = Route.options.component!;
    render(withAiConsent(<Page />, fakeConsentApi()));
    await screen.findByTestId("call-caption");

    // Off at the start of the run.
    expect(screen.getByRole("button", { name: "Hold to talk" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show the conversation" }));
    await user.click(await screen.findByRole("switch", { name: "Hands-free" }));
    await user.click(screen.getByRole("button", { name: "Back to call" }));

    // Half-duplex: nothing opens while the scene's opener plays.
    await act(() => new Promise<void>((r) => setTimeout(r, 500)));
    expect(getUserMedia).not.toHaveBeenCalled();
    await openerEnds();
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId("hands-free-status")).toHaveTextContent(
      "Listening. Just talk.",
    );

    // Pause, finish the scene by typing, and take the result.
    await user.click(screen.getByRole("button", { name: "Pause" }));
    await user.click(screen.getByRole("button", { name: "Show the conversation" }));
    const sheet = await screen.findByRole("dialog", { name: "Conversation" });
    for (let i = 0; i < campaign.scenes[0].minTurns; i++) {
      await user.type(within(sheet).getByPlaceholderText("Type or tap the mic"), `turn ${i}`);
      await user.click(within(sheet).getByRole("button", { name: "Send" }));
      await waitFor(() =>
        expect(within(sheet).getByRole("log")).toHaveTextContent(`Reply ${i + 1}`),
      );
    }
    await user.click(within(sheet).getByRole("button", { name: "Back to call" }));
    await user.click(screen.getByRole("button", { name: "End the call" }));
    expect(
      await screen.findByRole("heading", { name: "One star. You finished." }),
    ).toBeInTheDocument();
    // The result is on screen: the mic is not open, and nothing opened it.
    await act(() => new Promise<void>((r) => setTimeout(r, 300)));
    expect(getUserMedia).toHaveBeenCalledTimes(1);

    // Next scene: the switch is still on (re-armed), waiting for the new opener to finish.
    const voicesBefore = audios.filter((a) => a.src.startsWith("blob:")).length;
    await user.click(screen.getByRole("button", { name: "Next scene" }));
    expect(
      screen.getByText(`${campaign.title}: scene 2 of ${campaign.scenes.length}`),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hold to talk" })).toBeNull();
    await act(() => new Promise<void>((r) => setTimeout(r, 300)));
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    await openerEnds(voicesBefore + 1);
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("hands-free-status")).toHaveTextContent("Listening. Just talk.");
  }, 20_000);
});
