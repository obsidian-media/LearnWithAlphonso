// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixture from "../../../tests/fixtures/rehearsal-api.json";
import journeyFixtures from "../../../tests/fixtures/journey-api.json";
import copy from "../../../tests/fixtures/journey-copy.json";
import { parseJourneyState } from "../../lib/journey-api";

/**
 * "Your rehearsal" and "Your journey" in the Practice hub: everything Rehearsals and Journeys showed on Learn (the
 * event-day warm-up, the entry chip, the pinned rows, the first-run line, the situations strip and the journey card),
 * under the conditions they had there. The Learn side of this is pinned in learn.test.tsx ("removed modules").
 */
const api = vi.hoisted(() => ({ fetchRehearsals: vi.fn() }));
vi.mock("@/lib/rehearsal-api", () => api);
vi.mock("@/lib/use-pro-status", () => ({ useProStatus: () => ({ state: "free" }) }));
vi.mock("@/components/WebPaywall", () => ({ WebPaywallSheet: () => <p>paywall</p> }));
vi.mock("@/lib/auth-headers", () => ({
  authHeaders: async () => ({}),
  currentUserId: async () => "u1",
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({
      to,
      search,
      children,
      ...rest
    }: {
      to: string;
      search?: Record<string, string>;
      children: React.ReactNode;
    }) => (
      <a href={search ? `${to}?${new URLSearchParams(search)}` : to} {...rest}>
        {children}
      </a>
    ),
  };
});
const pathState = vi.hoisted(() => ({ current: { kind: "none" } as Record<string, unknown> }));
vi.mock("@/lib/learning-path-client", () => ({
  usePath: () => ({ state: pathState.current, reload: vi.fn() }),
}));
const goal = vi.hoisted(() => ({ current: "work" as string | null }));
vi.mock("@/lib/use-learner-goal", () => ({ useLearnerGoal: () => goal.current }));
const journeyHook = vi.hoisted(() => ({
  current: { status: "loading", state: null, refetch: async () => {} } as {
    status: "loading" | "ready" | "error";
    state: unknown;
    refetch: () => Promise<void>;
  },
  asked: [] as (boolean | undefined)[],
}));
vi.mock("@/lib/use-journey", () => ({
  useJourney: (_course: string, opts?: { enabled?: boolean }) => {
    journeyHook.asked.push(opts?.enabled);
    return journeyHook.current;
  },
}));

const { PracticeFocus } = await import("./PracticeFocus");
const { _resetAppConfigCache } = await import("@/lib/use-rehearsal-entry");
const { resetJourneysFlagCache } = await import("@/lib/use-journeys-flag");

const flags = (f: { rehearsals: boolean; journeys: boolean | "unknown" }) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      if (f.journeys === "unknown") return new Promise<Response>(() => {});
      return Response.json({ features: { rehearsals: f.rehearsals, journeys: f.journeys } });
    }),
  );
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });
const fx = journeyFixtures as Record<string, unknown>;
const stateOf = (key: string) => parseJourneyState(fx[key])!;
const readyJourney = (state: unknown) => {
  journeyHook.current = { status: "ready", state, refetch: async () => {} };
};

const ID = "11111111-1111-4111-8111-111111111111";
const warm = {
  kind: "warmup_today",
  rehearsalId: ID,
  eventKind: "interview",
  stage: "warmup",
  title: "2-minute warm-up before your interview",
  subtitle: "The key phrases, one more time",
  minutes: 2,
  hero: true,
};
const followup = {
  kind: "followup",
  rehearsalId: ID,
  eventKind: "interview",
  stage: null,
  title: "How did it go?",
  subtitle: "Your interview",
  minutes: 0,
  hero: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  _resetAppConfigCache();
  resetJourneysFlagCache();
  localStorage.clear();
  pathState.current = { kind: "none" };
  goal.current = "work";
  journeyHook.current = { status: "loading", state: null, refetch: async () => {} };
  journeyHook.asked = [];
  api.fetchRehearsals.mockResolvedValue({ ok: true, value: fixture.state });
});
afterEach(() => vi.unstubAllGlobals());

describe("Practice: Your rehearsal", () => {
  it("with Rehearsals on, one slim row names the nearest event and how many are going", async () => {
    flags({ rehearsals: true, journeys: false });
    render(<PracticeFocus course="en" />);
    const row = await screen.findByRole("link", { name: /^Rehearsal: Job interview/ });
    expect(row.getAttribute("aria-label")).toMatch(/2 going$/);
    expect(screen.getByRole("heading", { name: "Your rehearsal" })).toBeInTheDocument();
  });

  it("on the day of the event the 2-minute warm-up shows, once (not again in the pinned list)", async () => {
    flags({ rehearsals: true, journeys: false });
    pathState.current = { kind: "ready", path: { pinned: [warm], pinnedMore: 0 } };
    render(<PracticeFocus course="en" />);
    const hero = await screen.findByRole("region", { name: "Rehearsal today" });
    expect(hero).toHaveTextContent("Interview today");
    expect(within(hero).getByRole("button", { name: "Start 2 minutes" })).toBeInTheDocument();
    expect(screen.queryAllByText(/2-minute warm-up/)).toHaveLength(1); // the hero's own title
  });

  it("an ordinary day: the pinned item and '+N more' are rows under the entry", async () => {
    flags({ rehearsals: true, journeys: false });
    pathState.current = { kind: "ready", path: { pinned: [followup], pinnedMore: 2 } };
    render(<PracticeFocus course="en" />);
    expect(await screen.findByRole("link", { name: /How did it go/ })).toHaveAttribute(
      "href",
      `/rehearse?id=${ID}`,
    );
    expect(screen.getByRole("link", { name: "+2 more rehearsals" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Rehearsal today" })).toBeNull();
  });

  it("the first-run line shows for a work goal with no rehearsal yet, and not for another goal", async () => {
    flags({ rehearsals: true, journeys: false });
    api.fetchRehearsals.mockResolvedValue({
      ok: true,
      value: { ...fixture.state, actives: [], active: null, freeAvailable: true },
    });
    const first = render(<PracticeFocus course="en" />);
    expect(
      await screen.findByText("Got a real conversation coming up? Rehearse it with Alphonso."),
    ).toBeInTheDocument();
    first.unmount();
    goal.current = "travel";
    render(<PracticeFocus course="en" />);
    await settle();
    expect(screen.queryByText(/Got a real conversation coming up/)).toBeNull();
  });

  it("with Rehearsals off there is no rehearsal group at all, and no pinned row sneaks in", async () => {
    flags({ rehearsals: false, journeys: false });
    const { container } = render(<PracticeFocus course="en" />);
    await settle();
    expect(screen.queryByRole("heading", { name: "Your rehearsal" })).toBeNull();
    expect(screen.queryByRole("link", { name: /Rehears/ })).toBeNull();
    expect(container.querySelector("[data-practice-focus]")!.textContent).toBe("");
  });
});

describe("Practice: Your journey", () => {
  it("switch on with an active journey: the situations strip and the journey card", async () => {
    flags({ rehearsals: false, journeys: true });
    readyJourney(stateOf("active_dated"));
    const { container } = render(<PracticeFocus course="fr" />);
    expect(await screen.findByRole("region", { name: copy.strip_title })).toBeInTheDocument();
    expect(container.querySelector("[data-journey-card='active']")).toBeInTheDocument();
    expect(journeyHook.asked.at(-1)).toBe(true);
  });

  it("preview (on, a journey available, none started): the offer card only", async () => {
    flags({ rehearsals: false, journeys: true });
    readyJourney(stateOf("none_available_only"));
    const { container } = render(<PracticeFocus course="fr" />);
    await waitFor(() =>
      expect(container.querySelector("[data-journey-card='offer']")).toBeInTheDocument(),
    );
    expect(screen.queryByRole("region", { name: copy.strip_title })).toBeNull();
  });

  it("a failed read is a retry, never the offer", async () => {
    flags({ rehearsals: false, journeys: true });
    const refetch = vi.fn(async () => {});
    journeyHook.current = { status: "error", state: null, refetch };
    const { container } = render(<PracticeFocus course="fr" />);
    await waitFor(() =>
      expect(container.querySelector("[data-journey-error]")).toBeInTheDocument(),
    );
    expect(container.querySelector("[data-journey-card='offer']")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("a journey in the other course: only the switch line", async () => {
    flags({ rehearsals: false, journeys: true });
    readyJourney(stateOf("other_course"));
    const { container } = render(<PracticeFocus course="es" />);
    await waitFor(() =>
      expect(container.querySelector("[data-journey-card='other-course']")).toBeInTheDocument(),
    );
    expect(screen.queryByRole("region", { name: copy.strip_title })).toBeNull();
  });

  it.each([
    ["off", false],
    ["unknown", "unknown" as const],
  ])("switch %s: nothing on screen and the journey is never asked for", async (_n, value) => {
    flags({ rehearsals: false, journeys: value });
    journeyHook.current = { status: "error", state: null, refetch: async () => {} };
    const { container } = render(<PracticeFocus course="fr" />);
    await settle();
    expect(container.querySelector("[data-journey-card]")).toBeNull();
    expect(container.querySelector("[data-journey-error]")).toBeNull();
    expect(screen.queryByRole("region", { name: copy.strip_title })).toBeNull();
    expect(journeyHook.asked.every((e) => e === false)).toBe(true);
  });

  it("switch off even when the server still holds a journey for the account", async () => {
    flags({ rehearsals: false, journeys: true });
    const s = JSON.parse(JSON.stringify(stateOf("active_dated")));
    s.enabled = false;
    readyJourney(s);
    const { container } = render(<PracticeFocus course="fr" />);
    await settle();
    expect(container.querySelector("[data-journey-card]")).toBeNull();
    expect(screen.queryByRole("region", { name: copy.strip_title })).toBeNull();
  });
});
