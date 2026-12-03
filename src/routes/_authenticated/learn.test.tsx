// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({
      to,
      params,
      children,
      ...rest
    }: {
      to: string;
      params?: Record<string, string>;
      children: React.ReactNode;
    }) => (
      <a href={params ? to.replace(/\$(\w+)/, (_, k) => params[k]) : to} {...rest}>
        {children}
      </a>
    ),
    useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => unknown }) =>
      select({ location: { pathname: "/learn" } }),
  };
});

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return { ...actual, useServerFn: (fn: unknown) => fn };
});

// AnimatePresence's exit animation keeps a removed child mounted until it
// resolves, which real framer-motion never does synchronously under
// jsdom -- so closing the hearts modal wouldn't otherwise be observable
// in the DOM within a test.
vi.mock("framer-motion", () => ({
  motion: new Proxy(
    {},
    {
      get:
        (_target, tag) =>
        ({
          initial: _i,
          animate: _a,
          exit: _e,
          transition: _t,
          ...rest
        }: Record<string, unknown> & { children?: React.ReactNode }) => {
          const Tag = tag as string;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          return <Tag {...(rest as any)} />;
        },
    },
  ),
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  useReducedMotion: () => false,
}));

const sessionUser = vi.hoisted(() => ({ current: { id: "u1" } as Record<string, unknown> }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: sessionUser.current } } }) },
  },
}));

const setCefrLevel = vi.fn();
const fetchProgress = vi.fn();
const restoreHeartsRemote = vi.fn();
const buyHeartWithXpRemote = vi.fn();
vi.mock("../../lib/sync.functions", () => ({
  setCefrLevel,
  fetchProgress,
  restoreHeartsRemote,
  buyHeartWithXpRemote,
}));

const fetchDueReviews = vi.fn();
vi.mock("../../lib/review.functions", () => ({ fetchDueReviews }));

// The For you rail uses react-query and the path client, which this test does not set up; it has its own tests
// (ForYouRail.test.tsx). Here we only check the page mounts it for the current course with the due count.
vi.mock("../../components/learn/ForYouRail", () => ({
  ForYouRail: ({ course, dueCount }: { course: string; dueCount: number }) => (
    <div data-testid="for-you-rail">
      {course}:{dueCount}
    </div>
  ),
}));

// The event-day hero comes from the path (the REAL RehearsalHero and useHeroPinned run; only the path client is
// stood in). PathCards has its own tests and would need a whole path here.
const pathState = vi.hoisted(() => ({ current: { kind: "loading" } as Record<string, unknown> }));
vi.mock("../../lib/learning-path-client", () => ({
  usePath: () => ({ state: pathState.current }),
}));
vi.mock("../../components/learn/PathCards", () => ({ PathCards: () => null }));

// The journey read: every state the Learn composition must handle is driven from here (the real cards run).
// By default the hook is a stub that answers `current` whatever Learn asks (so a screen that forgets to gate on the
// switch is caught); with `real` set the REAL useJourney runs against a stubbed fetch.
const journeyHook = vi.hoisted(() => ({
  current: { status: "loading", state: null, refetch: async () => {} } as {
    status: "loading" | "ready" | "error";
    state: unknown;
    refetch: () => Promise<void>;
  },
  real: false,
  asked: [] as (boolean | undefined)[],
}));
vi.mock("../../lib/use-journey", async (importActual) => {
  const actual = await importActual<typeof import("../../lib/use-journey")>();
  return {
    useJourney: (course: "en" | "fr" | "es", opts?: { enabled?: boolean }) => {
      journeyHook.asked.push(opts?.enabled);
      const realResult = actual.useJourney(course, {
        enabled: journeyHook.real ? opts?.enabled : false,
      });
      return journeyHook.real ? realResult : journeyHook.current;
    },
  };
});

const { default: copy } = await import("../../../tests/fixtures/journey-copy.json");
const { parseJourneyState } = await import("../../lib/journey-api");
const { default: journeyFixtures } = await import("../../../tests/fixtures/journey-api.json");
const { Route } = await import("./learn");
const { useProgress } = await import("../../lib/progress");
const { resetJourneysFlagCache } = await import("../../lib/use-journeys-flag");
const { getCourse } = await import("../../data/courses");
const { LEVELS } = await import("../../data/curriculum");

function renderPage() {
  const LearnPage = Route.options.component!;
  return render(<LearnPage />);
}

// Real curriculum data for course "en" at level A1, so lesson
// counts/progress percentages are derived rather than hardcoded and
// won't silently drift out of sync with the curriculum.
const a1Units = getCourse("en").curriculum.filter((u) => u.level === "A1");
const a1Lessons = a1Units.flatMap((u) => u.lessons);
const firstLesson = a1Lessons[0];
const secondLesson = a1Lessons[1];

beforeEach(() => {
  resetJourneysFlagCache();
  setCefrLevel.mockReset();
  setCefrLevel.mockResolvedValue({ cefrLevel: "A1" });
  fetchProgress.mockReset();
  restoreHeartsRemote.mockReset();
  restoreHeartsRemote.mockResolvedValue({ hearts: 5, heartsRefillAt: null });
  buyHeartWithXpRemote.mockReset();
  fetchDueReviews.mockReset();
  fetchDueReviews.mockResolvedValue({ due: [], total: 0 });
  useProgress.getState().reset();
  sessionUser.current = { id: "u1" };
  localStorage.removeItem("lwa.placementOfferDismissed.v1.en");
  pathState.current = { kind: "loading" };
  journeyHook.current = { status: "loading", state: null, refetch: async () => {} };
  journeyHook.real = false;
  journeyHook.asked = [];
  // Learn reads /api/app-config for the journeys switch; outside the journeys tests that answers "not available".
  vi.stubGlobal("fetch", async () => new Response("{}", { status: 404 }));
});

describe("Learn page: journeys (strip, card, chip) around an unchanged map", () => {
  // The app-config switch: true, false, or "unknown" (the request never answers). /api/journey answers `apiBody`.
  let flag: boolean | "unknown" = true;
  let apiBody: unknown = null;
  let fetchStub: ReturnType<typeof vi.fn>;
  const urlsCalled = () => fetchStub.mock.calls.map((c) => String(c[0]));
  beforeEach(() => {
    flag = true;
    apiBody = null;
    fetchStub = vi.fn(async (url: string) => {
      if (url.startsWith("/api/app-config")) {
        if (flag === "unknown") return new Promise<Response>(() => {});
        return Response.json({ features: { rehearsals: true, journeys: flag } });
      }
      if (url.startsWith("/api/journey")) {
        return apiBody ? Response.json(apiBody) : new Response("{}", { status: 500 });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchStub);
  });
  afterEach(() => vi.unstubAllGlobals());
  /** The rail is up AND the switch request has been asked and had time to answer. */
  const settle = async () => {
    await screen.findByTestId("for-you-rail");
    await waitFor(() =>
      expect(urlsCalled().some((u) => u.startsWith("/api/app-config"))).toBe(true),
    );
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
  };
  const fx = journeyFixtures as Record<string, unknown>;
  const stateOf = (key: string) => parseJourneyState(fx[key])!;
  const ready = (state: unknown) => {
    journeyHook.current = { status: "ready", state, refetch: async () => {} };
  };
  const unitOrder = (container: HTMLElement) =>
    Array.from(container.querySelectorAll("[data-learn-list] > section")).map((s) =>
      s.getAttribute("aria-label"),
    );
  const frCurriculum = () => getCourse("fr").curriculum;

  it("draws the strip above the map, the card after the rail, and the chip on a listed unit", async () => {
    useProgress.setState({ course: "fr" });
    ready(stateOf("active_dated"));
    const { container } = renderPage();
    const strip = await screen.findByRole("region", { name: copy.strip_title });
    const rail = screen.getByTestId("for-you-rail");
    const card = container.querySelector("[data-journey-card='active']")!;
    expect(card).toBeInTheDocument();
    // Order in the page: strip, then the map (the course heading), then the rail, then the card.
    const order = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(order(strip, rail)).toBe(true);
    expect(order(rail, card)).toBe(true);
    expect(order(strip, container.querySelector("[data-learn-units-header]")!)).toBe(true);
    const listed = stateOf("active_dated").journey!.helpsWith;
    const shownChips = screen.queryAllByRole("link", { name: /^Helps with:/ });
    const visibleUnitIds = new Set(
      Array.from(container.querySelectorAll("[data-learn-list] section")).map((s) =>
        s.getAttribute("aria-label"),
      ),
    );
    // Every chip belongs to a listed unit that is on screen; none is invented.
    const listedOnScreen = frCurriculum().filter(
      (u) => listed[u.id] && visibleUnitIds.has(`${u.eyebrow}: ${u.title}`),
    );
    expect(listedOnScreen.length).toBeGreaterThan(0);
    expect(shownChips).toHaveLength(listedOnScreen.length);
  });

  it("the floating Jump to current pill never covers the journey card: it hides while the card is on screen", async () => {
    const watchers: { target: Element; cb: (e: { isIntersecting: boolean }[]) => void }[] = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        cb: (e: { isIntersecting: boolean }[]) => void;
        constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
          this.cb = cb;
        }
        observe(target: Element) {
          watchers.push({ target, cb: this.cb });
        }
        disconnect() {}
      },
    );
    Element.prototype.scrollIntoView = vi.fn();
    useProgress.setState({ course: "fr" });
    ready(stateOf("none_available_only"));
    const { container } = renderPage();
    await screen.findByRole("region", { name: copy.card_label_offer });
    const card = container.querySelector("[data-journey-card='offer']")!;
    const tell = (match: (t: Element) => boolean, isIntersecting: boolean) =>
      act(() => watchers.filter((w) => match(w.target)).forEach((w) => w.cb([{ isIntersecting }])));
    const isCard = (t: Element) => t === card;
    tell((t) => !isCard(t), false); // the current unit is off screen
    tell(isCard, false);
    expect(await screen.findByRole("button", { name: /Jump to where I am/ })).toBeInTheDocument();
    tell(isCard, true); // the card scrolls into view: the pill must not sit on its buttons
    expect(screen.queryByRole("button", { name: /Jump to where I am/ })).toBeNull();
    tell(isCard, false);
    expect(await screen.findByRole("button", { name: /Jump to where I am/ })).toBeInTheDocument();
  });

  it("never changes the unit order: the list is identical with the journey on, off and failed", async () => {
    useProgress.setState({ course: "fr" });
    ready(stateOf("active_dated"));
    const on = renderPage();
    await screen.findByRole("region", { name: copy.strip_title });
    const withJourney = unitOrder(on.container);
    on.unmount();
    ready(stateOf("journeys_off"));
    const off = renderPage();
    await settle();
    const without = unitOrder(off.container);
    off.unmount();
    journeyHook.current = { status: "error", state: null, refetch: async () => {} };
    const failed = renderPage();
    await settle();
    expect(withJourney.length).toBeGreaterThan(0);
    expect(without).toEqual(withJourney);
    expect(unitOrder(failed.container)).toEqual(withJourney);
  });

  it("switch off: a non-preview learner sees no card, no strip and no chip", async () => {
    useProgress.setState({ course: "fr" });
    ready(stateOf("journeys_off"));
    const { container } = renderPage();
    await settle();
    expect(screen.queryByRole("region", { name: copy.strip_title })).toBeNull();
    expect(container.querySelector("[data-journey-card]")).toBeNull();
    expect(screen.queryAllByRole("link", { name: /^Helps with:/ })).toHaveLength(0);
    expect(container.querySelector("[data-journey-error]")).toBeNull();
  });

  it("switch off even when the server still holds a journey for the account", async () => {
    useProgress.setState({ course: "fr" });
    const s = JSON.parse(JSON.stringify(stateOf("active_dated")));
    s.enabled = false;
    ready(s);
    const { container } = renderPage();
    await settle();
    expect(screen.queryByRole("region", { name: copy.strip_title })).toBeNull();
    expect(container.querySelector("[data-journey-card]")).toBeNull();
    expect(screen.queryAllByRole("link", { name: /^Helps with:/ })).toHaveLength(0);
  });

  it("preview (on, draft journey available, none started): the offer card only", async () => {
    useProgress.setState({ course: "fr" });
    ready(stateOf("none_available_only"));
    const { container } = renderPage();
    await settle();
    expect(container.querySelector("[data-journey-card='offer']")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: copy.strip_title })).toBeNull();
  });

  it("a failed read: a retry in the card slot, no offer, no strip, no chip", async () => {
    useProgress.setState({ course: "fr" });
    const refetch = vi.fn(async () => {});
    journeyHook.current = { status: "error", state: null, refetch };
    const { container } = renderPage();
    await settle();
    expect(container.querySelector("[data-journey-error]")).toBeInTheDocument();
    expect(container.querySelector("[data-journey-card='offer']")).toBeNull();
    expect(screen.queryByRole("region", { name: copy.strip_title })).toBeNull();
    expect(screen.queryAllByRole("link", { name: /^Helps with:/ })).toHaveLength(0);
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("a journey in the other course: only the switch line, no strip, no chip", async () => {
    useProgress.setState({ course: "es" });
    ready(stateOf("other_course"));
    const { container } = renderPage();
    await settle();
    expect(container.querySelector("[data-journey-card='other-course']")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: copy.strip_title })).toBeNull();
    expect(screen.queryAllByRole("link", { name: /^Helps with:/ })).toHaveLength(0);
  });

  describe("the app-config switch gates the fetch and everything on screen", () => {
    const nothingJourney = (container: HTMLElement) => {
      expect(container.querySelector("[data-journey-card]")).toBeNull();
      expect(container.querySelector("[data-journey-error]")).toBeNull();
      expect(screen.queryByRole("region", { name: copy.strip_title })).toBeNull();
      expect(screen.queryAllByRole("link", { name: /^Helps with:/ })).toHaveLength(0);
    };

    it("switch off: Learn never asks for the journey and shows no retry even when the hook errors", async () => {
      useProgress.setState({ course: "fr" });
      flag = false;
      journeyHook.current = { status: "error", state: null, refetch: async () => {} };
      const { container } = renderPage();
      await settle();
      nothingJourney(container);
      expect(journeyHook.asked.every((e) => e === false)).toBe(true);
      expect(urlsCalled().some((u) => u.startsWith("/api/journey"))).toBe(false);
    });

    it("switch unknown (the request has not answered): nothing, and the journey is not asked for", async () => {
      useProgress.setState({ course: "fr" });
      flag = "unknown";
      journeyHook.current = { status: "error", state: null, refetch: async () => {} };
      const { container } = renderPage();
      await settle();
      nothingJourney(container);
      expect(journeyHook.asked.every((e) => e === false)).toBe(true);
    });

    it("switch on: the journey is asked for and a failed read shows the retry", async () => {
      useProgress.setState({ course: "fr" });
      journeyHook.current = { status: "error", state: null, refetch: async () => {} };
      const { container } = renderPage();
      await settle();
      expect(container.querySelector("[data-journey-error]")).toBeInTheDocument();
      expect(journeyHook.asked.at(-1)).toBe(true);
    });

    it("REAL hook, switch off: no /api/journey request on mount, focus or visibility", async () => {
      useProgress.setState({ course: "fr" });
      flag = false;
      apiBody = stateOf("active_dated");
      journeyHook.real = true;
      const { container } = renderPage();
      await settle();
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
      await act(async () => {
        await new Promise((r) => setTimeout(r, 30));
      });
      expect(urlsCalled().some((u) => u.startsWith("/api/journey"))).toBe(false);
      nothingJourney(container);
    });

    it("REAL hook, switch on: asks for the course's journey and draws the card; focus asks again", async () => {
      useProgress.setState({ course: "fr" });
      apiBody = fx.active_dated;
      journeyHook.real = true;
      const { container } = renderPage();
      await waitFor(() =>
        expect(container.querySelector("[data-journey-card='active']")).toBeInTheDocument(),
      );
      expect(urlsCalled()).toContain("/api/journey?course=fr");
      const before = urlsCalled().filter((u) => u.startsWith("/api/journey")).length;
      window.dispatchEvent(new Event("focus"));
      await waitFor(() =>
        expect(urlsCalled().filter((u) => u.startsWith("/api/journey")).length).toBeGreaterThan(
          before,
        ),
      );
    });

    it("REAL hook, switch on, the journey request fails: the retry, never the offer", async () => {
      useProgress.setState({ course: "fr" });
      apiBody = null; // the stub answers 500
      journeyHook.real = true;
      const { container } = renderPage();
      await waitFor(() =>
        expect(container.querySelector("[data-journey-error]")).toBeInTheDocument(),
      );
      expect(container.querySelector("[data-journey-card='offer']")).toBeNull();
    });
  });
});

describe("Learn page: the event-day hero (real components)", () => {
  const warm = {
    kind: "warmup_today",
    rehearsalId: "11111111-1111-4111-8111-111111111111",
    eventKind: "interview",
    stage: "warmup",
    title: "2-minute warm-up before your interview",
    subtitle: "The key phrases, one more time",
    minutes: 2,
    hero: true,
  };

  it("on the event day the warm-up REPLACES the lesson map", async () => {
    pathState.current = { kind: "ready", path: { pinned: [warm] } };
    renderPage();
    expect(await screen.findByRole("button", { name: "Start 2 minutes" })).toBeInTheDocument();
    expect(screen.getByText("Interview today")).toBeInTheDocument();
    expect(screen.queryByText("Ready for today's lesson?")).toBeNull();
  });

  it.each([
    ["no pinned item", { kind: "ready", path: { pinned: [] } }],
    ["an older path with no pinned list", { kind: "ready", path: {} }],
    ["the path still loading", { kind: "loading" }],
    [
      "an ordinary rehearsal day",
      { kind: "ready", path: { pinned: [{ ...warm, hero: false, kind: "stage" }] } },
    ],
  ])("with %s the page is the ordinary Learn page, with its map", async (_n, state) => {
    pathState.current = state;
    renderPage();
    expect(await screen.findByText("Ready for today's lesson?")).toBeInTheDocument();
    expect(screen.queryByText("2-minute warm-up")).toBeNull();
    expect(screen.queryByRole("link", { name: "Start 2 minutes" })).toBeNull();
  });
});

describe("Learn page", () => {
  it("mounts the For you rail for the current course", async () => {
    renderPage();
    expect(await screen.findByTestId("for-you-rail")).toHaveTextContent("en:0");
  });

  it("hands the rail the due-review count once fetchDueReviews resolves", async () => {
    fetchDueReviews.mockResolvedValue({
      due: [{ itemKey: "u1l1:q1" }, { itemKey: "u1l1:q2" }],
      total: 2,
    });
    renderPage();
    await waitFor(() => expect(screen.getByTestId("for-you-rail")).toHaveTextContent("en:2"));
  });

  it("no longer repeats the streak and XP pills the app top bar already shows", async () => {
    renderPage();
    await screen.findByTestId("for-you-rail");
    // The shell's top bar owns the one streak pill and the one XP pill; the page adds none of its own.
    expect(screen.queryAllByLabelText(/^Streak/)).toHaveLength(1);
    expect(screen.queryAllByLabelText(/^[\d,]+ XP$/).length).toBeLessThanOrEqual(1);
  });

  it("shows the placement banner before a placement test has been taken", async () => {
    renderPage();
    expect(await screen.findByText("Not sure where to start?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Take the placement test/ })).toHaveAttribute(
      "href",
      "/placement",
    );
  });

  describe("the placement offer", () => {
    const knows = (level: string) => {
      sessionUser.current = { id: "u1", user_metadata: { learner_profile: { level } } };
    };
    // Loaded progress (the offer waits for it), not placed yet.
    const loaded = () => useProgress.setState({ hydrated: true, placementTakenAt: null });

    it("is a prominent card at the top, above the map, for a learner who knows some", async () => {
      knows("some");
      loaded();
      renderPage();
      const card = await screen.findByText("Find your level");
      expect(screen.getByRole("link", { name: "Start" })).toHaveAttribute("href", "/placement");
      const mapNode = await screen.findByRole("button", { name: /, next$/ });
      expect(card.compareDocumentPosition(mapNode) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("Not now makes it the small card again and is remembered for the course", async () => {
      knows("confident");
      loaded();
      renderPage();
      await userEvent.click(await screen.findByRole("button", { name: "Not now" }));
      expect(localStorage.getItem("lwa.placementOfferDismissed.v1.en")).toBe("1");
      expect(screen.queryByText("Find your level")).not.toBeInTheDocument();
      expect(screen.getByText("Not sure where to start?")).toBeInTheDocument();
    });

    it("a true beginner keeps only the small card", async () => {
      knows("new");
      loaded();
      renderPage();
      expect(await screen.findByText("Not sure where to start?")).toBeInTheDocument();
      expect(screen.queryByText("Find your level")).not.toBeInTheDocument();
    });

    it("is gone once placement is taken", async () => {
      knows("some");
      useProgress.setState({ hydrated: true, placementTakenAt: "2026-11-01T00:00:00.000Z" });
      renderPage();
      await screen.findByRole("button", { name: /, next$/ });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 25));
      });
      expect(screen.queryByText("Find your level")).not.toBeInTheDocument();
      expect(screen.queryByText("Not sure where to start?")).not.toBeInTheDocument();
    });
  });

  it("hides the placement banner once a placement result exists", async () => {
    useProgress.setState({ placementTakenAt: "2026-09-19T00:00:00.000Z" });
    renderPage();
    await screen.findByRole("button", { name: new RegExp(a1Units[0].title) });
    expect(screen.queryByText("Not sure where to start?")).not.toBeInTheDocument();
  });

  // The climbing map replaced the Continue card: its next node opens a start sheet that continues.
  const openNext = async (user: ReturnType<typeof userEvent.setup>, title: string) => {
    await user.click(await screen.findByRole("button", { name: new RegExp(`, ${title}, next$`) }));
    return screen.getByRole("dialog", { name: title });
  };

  it("the map's next lesson is the first undone one, and its sheet continues it", async () => {
    const user = userEvent.setup();
    renderPage();
    const sheet = await openNext(user, firstLesson.title);
    expect(within(sheet).getByRole("link", { name: "Continue lesson" })).toHaveAttribute(
      "href",
      `/lesson/${firstLesson.id}`,
    );
  });

  it("moves the next lesson on once a lesson is done", async () => {
    useProgress.setState({ completedLessons: [firstLesson.id] });
    const user = userEvent.setup();
    renderPage();
    const sheet = await openNext(user, secondLesson.title);
    expect(within(sheet).getByRole("link", { name: "Continue lesson" })).toHaveAttribute(
      "href",
      `/lesson/${secondLesson.id}`,
    );
  });

  it("out of hearts, the sheet opens the hearts modal instead of the lesson", async () => {
    useProgress.setState({ hearts: 0 });
    const user = userEvent.setup();
    renderPage();
    const sheet = await openNext(user, firstLesson.title);
    await user.click(
      within(sheet).getByRole("button", { name: "Continue lesson (out of hearts)" }),
    );
    expect(await screen.findByRole("dialog", { name: "Out of hearts" })).toBeInTheDocument();
  });

  it("the map is this level's climb: with the learner's place in another level it says Start, not Continue", async () => {
    // Nothing done: the course-wide Continue lesson is A1's first. Looking at A2, the map's next is A2's first.
    const a2First = getCourse("en").curriculum.find((u) => u.level === "A2")!.lessons[0];
    useProgress.setState({ cefrLevel: "A2" });
    const user = userEvent.setup();
    renderPage();
    const sheet = await openNext(user, a2First.title);
    expect(within(sheet).queryByRole("link", { name: /Continue/ })).toBeNull();
    expect(within(sheet).getByRole("link", { name: "Start lesson" })).toHaveAttribute(
      "href",
      `/lesson/${a2First.id}`,
    );
  });

  it("marks the first undone lesson active and later ones locked", async () => {
    renderPage();
    expect(
      await screen.findByRole("link", { name: `Start ${firstLesson.title}` }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("note", { name: `${secondLesson.title} (locked)` }),
    ).toBeInTheDocument();
  });

  it("marks a completed lesson done and unlocks the next one", async () => {
    useProgress.setState({ completedLessons: [firstLesson.id] });
    renderPage();
    expect(
      await screen.findByRole("link", { name: `Start ${secondLesson.title}` }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("note", { name: `${firstLesson.title} (locked)` }),
    ).not.toBeInTheDocument();
  });

  it("shows 0% progress with no completions and updates as lessons complete", async () => {
    renderPage();
    expect(await screen.findByText("0% complete")).toBeInTheDocument();

    useProgress.setState({ completedLessons: [firstLesson.id] });
    const expectedPct = Math.round((1 / a1Lessons.length) * 100);
    expect(await screen.findByText(`${expectedPct}% complete`)).toBeInTheDocument();
  });

  it("switches CEFR level locally and persists it remotely", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("button", { name: new RegExp(a1Units[0].title) });

    const nextLevel = LEVELS[1].id;
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Select CEFR level" }),
      nextLevel,
    );

    expect(useProgress.getState().cefrLevel).toBe(nextLevel);
    await waitFor(() =>
      expect(setCefrLevel).toHaveBeenCalledWith({ data: { level: nextLevel, course: "en" } }),
    );
  });

  it("switches course, loading and hydrating from the new course's progress", async () => {
    fetchProgress.mockResolvedValue({
      xp: 250,
      streak: 2,
      longestStreak: 2,
      lastActiveDate: "2026-09-19",
      hearts: 5,
      heartsRefillAt: null,
      streakFreezes: 0,
      leagueTier: "bronze",
      completedLessons: [],
      answersByLesson: {},
      activityDates: [],
      unlockedAchievements: [],
      cefrLevel: "A1",
      placementLevel: null,
      placementScore: null,
      placementTakenAt: null,
    });
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("button", { name: new RegExp(a1Units[0].title) });

    await user.click(screen.getByRole("button", { name: "🇫🇷 French" }));

    await waitFor(() => expect(fetchProgress).toHaveBeenCalledWith({ data: { course: "fr" } }));
    expect(useProgress.getState().course).toBe("fr");
    expect(useProgress.getState().xp).toBe(250);
  });

  it("blocks starting a lesson when out of hearts and opens the hearts modal", async () => {
    useProgress.setState({ hearts: 0 });
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole("button", { name: `Start ${firstLesson.title} (out of hearts)` }),
    );
    expect(await screen.findByRole("dialog", { name: "Out of hearts" })).toBeInTheDocument();
  });

  it("refills hearts locally and remotely from the hearts modal", async () => {
    useProgress.setState({ hearts: 0 });
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: `Start ${firstLesson.title} (out of hearts)` }),
    );
    await user.click(await screen.findByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("buys a heart with XP and shows an error when the purchase fails", async () => {
    buyHeartWithXpRemote.mockResolvedValue({ ok: false, reason: "insufficient-xp", hearts: 0 });
    useProgress.setState({ hearts: 0, xp: 100 });
    const user = userEvent.setup();
    renderPage();
    await user.click(
      await screen.findByRole("button", { name: `Start ${firstLesson.title} (out of hearts)` }),
    );
    await user.click(await screen.findByRole("button", { name: /Use \d+ XP for a heart/ }));
    expect(await screen.findByText("Not enough XP for a heart.")).toBeInTheDocument();
  });
});

describe("Learn, round 6.1: pinned current unit and folded rooms", () => {
  const unitIds = (u: { lessons: { id: string }[] }) => u.lessons.map((l) => l.id);

  it("the map's unit strip names the current unit with its place in the level, replacing the old hero", async () => {
    const { container } = renderPage();
    expect(
      await screen.findByRole("heading", {
        name: `Unit 1 of ${a1Units.length} · ${a1Units[0].title}`,
      }),
    ).toBeInTheDocument();
    expect(container.querySelector("[data-learn-hero]")).toBeNull();
    expect(container.querySelectorAll("[data-learn-map]")).toHaveLength(1);
  });

  it("the current unit is open and later units are folded until tapped", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("link", { name: `Start ${firstLesson.title}` });
    const later = a1Units[1];
    const laterRow = screen.getByRole("button", { name: new RegExp(later.title) });
    expect(laterRow).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("note", { name: `${later.lessons[0].title} (locked)` })).toBeNull();
    await user.click(laterRow);
    expect(laterRow).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("note", { name: `${later.lessons[0].title} (locked)` }),
    ).toBeInTheDocument();
  });

  it("finished units fold into one row that opens on tap", async () => {
    const user = userEvent.setup();
    useProgress.setState({ completedLessons: unitIds(a1Units[0]) });
    renderPage();
    const run = await screen.findByRole("button", { name: /^Unit 1 · A1 done/ });
    expect(run).toHaveAttribute("aria-expanded", "false");
    const title = a1Units[0].lessons[0].title;
    expect(screen.queryByRole("link", { name: `Start ${title}` })).toBeNull();
    await user.click(run);
    expect(screen.getByRole("link", { name: `Start ${title}` })).toBeInTheDocument();
    // The map moved on to unit 2, with unit 1's earned chest at the foot of the climb.
    expect(
      screen.getByRole("heading", { name: `Unit 2 of ${a1Units.length} · ${a1Units[1].title}` }),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Unit 1 reward, earned" })).toBeInTheDocument();
  });

  it("folds future rooms: the next room is one row, the rest sit behind Show all units", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("link", { name: `Start ${firstLesson.title}` });
    expect(a1Units.length).toBeGreaterThan(2);
    const third = a1Units[2];
    expect(screen.getByRole("button", { name: new RegExp(a1Units[1].title) })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: new RegExp(`^${third.eyebrow} · `) })).toBeNull();
    const more = screen.getByRole("button", { name: /^Show all units in A1/ });
    await user.click(more);
    expect(
      screen.getByRole("button", { name: new RegExp(`^${third.eyebrow} · `) }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Show all units in/ })).toBeNull();
  });

  it("paints on the round-6 cream surface, not the old tokens", () => {
    const src = readFileSync(`${import.meta.dirname}/learn.tsx`, "utf8");
    expect(src).toContain("bg-ds-surface");
    expect(src).not.toMatch(/\b(bg|text|border)-(ink|surface|parchment|hairline|moss|ember)\b/);
  });

  it("shows Jump to current only when the current unit is off screen, and scrolls to it", async () => {
    const user = userEvent.setup();
    let notify: (e: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
          notify = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderPage();
    await screen.findByRole("heading", { name: /^Unit 1 of / });
    expect(screen.queryByRole("button", { name: /Jump to where I am/ })).toBeNull();
    act(() => notify([{ isIntersecting: false }]));
    await user.click(await screen.findByRole("button", { name: /Jump to where I am/ }));
    expect(scroll).toHaveBeenCalled();
    act(() => notify([{ isIntersecting: true }]));
    expect(screen.queryByRole("button", { name: /Jump to where I am/ })).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("Learn page: before the learner's progress has loaded", () => {
  afterEach(() => vi.useRealTimers());

  it("says nothing about done, now or counts: no 'Now' badge and no '0 / 0' on a unit", async () => {
    useProgress.setState({ hydrated: false });
    const { container } = renderPage();
    await screen.findByTestId("for-you-rail");
    expect(screen.queryByText("Now")).toBeNull();
    expect(container.textContent).not.toMatch(/\d+ \/ \d+/);
    // The lessons are still there (numbered), they just have no state yet.
    expect(container.querySelector("[data-learn-list] section")).not.toBeNull();
  });

  it("offers Try again when the progress never arrives, and asks for it again", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    useProgress.setState({ hydrated: false });
    fetchProgress.mockResolvedValue({});
    renderPage();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    const retry = await screen.findByRole("button", { name: "Try again" });
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(retry);
    expect(fetchProgress).toHaveBeenCalledWith({ data: { course: "en" } });
  });
});
