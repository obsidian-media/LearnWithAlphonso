// @vitest-environment jsdom
import { __resetVoicePlaybackForTests } from "@/lib/voice-playback";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearOpenerSpeechCache } from "@/lib/opener-speech-cache";
import { render, screen, waitFor } from "@testing-library/react";
import { fakeConsentApi, withAiConsent } from "@/lib/__testutils__/ai-consent";
import { fallbackBrief } from "@/lib/rehearsal-brief";
import { VOICE_PREFS_STORAGE_KEY } from "@/lib/voice-prefs";
import { resetJourneysFlagCache } from "@/lib/use-journeys-flag";

/**
 * The call screen of a journey step: the plain rehearsal read never holds a journey step, so the screen asks for the
 * journey-aware read ONLY when the switch is on and the plain read missed. The step's own default voice reaches the
 * request the opener makes.
 */
const ID = "00000000-0000-4000-8000-0000000000d2";
const SPAIN = "aura-2-alvaro-es";
const OTHER = "aura-2-javier-es";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) } },
}));
vi.mock("../../lib/sync.functions", () => ({
  fetchProgress: vi.fn().mockResolvedValue({ cefrLevel: "B1" }),
}));
vi.mock("@/components/HectorInvite", () => ({ HectorInvite: () => null }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
const rehearsalApi = vi.hoisted(() => ({ fetchRehearsals: vi.fn() }));
vi.mock("@/lib/rehearsal-api", () => rehearsalApi);
const journeyApi = vi.hoisted(() => ({ fetchRehearsalsWithJourneys: vi.fn() }));
vi.mock("@/lib/journey-api", () => journeyApi);

const { Route } = await import("./rehearse_.$id.$stage");
const { useProgress } = await import("../../lib/progress");

// @ts-expect-error -- no RouterProvider here; the same override the other call test uses.
Route.useParams = () => ({ id: ID, stage: "warmup" });
// @ts-expect-error -- same as useParams above.
Route.useSearch = () => ({});

const step = (defaultVoice: string | null) => ({
  id: ID,
  course: "es",
  eventKind: "first_day",
  eventDate: null,
  counterpart: "your new manager",
  worries: null,
  brief: fallbackBrief("first_day", "es"),
  status: "active",
  free: false,
  outcome: null,
  createdAt: "2026-11-26T10:00:00Z",
  closedAt: null,
  journey: {
    id: "00000000-0000-4000-8000-0000000000a1",
    stepKey: "firstday",
    position: 5,
    total: 6,
    title: "New job in Spain",
    defaultVoice,
  },
});
const stateWith = (rows: object[]) => ({
  actives: rows.map((rehearsal) => ({ rehearsal })),
  active: rows[0] ?? null,
  history: [],
  freeAvailable: false,
});

let ttsBodies: { voice?: string }[] = [];
const appConfig = (journeys: boolean) => ({ features: { rehearsals: true, journeys } });

function serve(journeysOn: boolean | "hang") {
  global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/api/app-config")) {
      if (journeysOn === "hang") return new Promise<Response>(() => {});
      return new Response(JSON.stringify(appConfig(journeysOn)));
    }
    if (url.includes("/api/tts")) {
      ttsBodies.push(JSON.parse(String(init?.body)));
      return new Response(new Blob(["audio"]), { status: 200 });
    }
    return new Response(JSON.stringify({ content: "Hola.", verdict: "none" }));
  }) as typeof fetch;
}

async function renderPage() {
  const Page = Route.options.component!;
  render(withAiConsent(<Page />, fakeConsentApi()));
}

beforeEach(() => {
  resetJourneysFlagCache();
  clearOpenerSpeechCache();
  __resetVoicePlaybackForTests();
  useProgress.setState({ course: "es" });
  localStorage.clear();
  localStorage.setItem("showAlphonsoWhilePractising", "false");
  Element.prototype.scrollTo = vi.fn();
  ttsBodies = [];
  rehearsalApi.fetchRehearsals.mockReset();
  journeyApi.fetchRehearsalsWithJourneys.mockReset();
  rehearsalApi.fetchRehearsals.mockResolvedValue({ ok: true, value: stateWith([]) });
  vi.stubGlobal(
    "Audio",
    class {
      play = vi.fn(() => Promise.resolve());
      pause = vi.fn();
    },
  );
});

describe("a journey step as a call", () => {
  it("switch on: the plain read misses, the journey-aware read finds the step, and its default voice speaks", async () => {
    serve(true);
    journeyApi.fetchRehearsalsWithJourneys.mockResolvedValue({
      ok: true,
      value: stateWith([step(SPAIN)]),
    });
    await renderPage();
    await screen.findByRole("log", {}, { timeout: 4000 });
    await waitFor(() => expect(ttsBodies.length).toBeGreaterThan(0), { timeout: 4000 });
    expect(journeyApi.fetchRehearsalsWithJourneys).toHaveBeenCalledWith("es");
    expect(ttsBodies[0].voice).toBe(SPAIN);
  });

  it("the learner's own voice choice wins over the step's default", async () => {
    localStorage.setItem(VOICE_PREFS_STORAGE_KEY, JSON.stringify({ alphonso: { es: OTHER } }));
    serve(true);
    journeyApi.fetchRehearsalsWithJourneys.mockResolvedValue({
      ok: true,
      value: stateWith([step(SPAIN)]),
    });
    await renderPage();
    await waitFor(() => expect(ttsBodies.length).toBeGreaterThan(0), { timeout: 4000 });
    expect(ttsBodies[0].voice).toBe(OTHER);
  });

  it("switch off: the missing plan stays missing and no journey read is made", async () => {
    serve(false);
    await renderPage();
    expect(await screen.findByText("We could not find that rehearsal.")).toBeVisible();
    expect(journeyApi.fetchRehearsalsWithJourneys).not.toHaveBeenCalled();
  });

  it("switch on but the step really is gone: not found, never another rehearsal's plan", async () => {
    serve(true);
    journeyApi.fetchRehearsalsWithJourneys.mockResolvedValue({
      ok: true,
      value: stateWith([{ ...step(SPAIN), id: "00000000-0000-4000-8000-0000000000e9" }]),
    });
    await renderPage();
    expect(await screen.findByText("We could not find that rehearsal.")).toBeVisible();
    expect(ttsBodies).toHaveLength(0);
  });

  it("an ordinary rehearsal found by the plain read makes no journey read, switch on or off", async () => {
    serve(true);
    rehearsalApi.fetchRehearsals.mockResolvedValue({
      ok: true,
      value: stateWith([{ ...step(null), journey: undefined }]),
    });
    await renderPage();
    await screen.findByRole("log", {}, { timeout: 4000 });
    expect(journeyApi.fetchRehearsalsWithJourneys).not.toHaveBeenCalled();
  });

  it("an ordinary missing plan does not wait on the switch: with app-config hanging it is 'not found' after a short wait, and no journey read is made", async () => {
    serve("hang");
    await renderPage();
    expect(
      await screen.findByText("We could not find that rehearsal.", {}, { timeout: 4000 }),
    ).toBeVisible();
    expect(journeyApi.fetchRehearsalsWithJourneys).not.toHaveBeenCalled();
  });
});
