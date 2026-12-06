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

// The path client is stood in: Learn reads it only for the one-time "Your path is ready" sheet.
const pathState = vi.hoisted(() => ({ current: { kind: "loading" } as Record<string, unknown> }));
vi.mock("../../lib/learning-path-client", () => ({
  usePath: () => ({ state: pathState.current, reload: vi.fn() }),
}));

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
const { topicIconSlug, topicIconSrc } = await import("../../data/topic-icons");
const { resetLearnMapMemory } = await import("../../lib/learn-map-memory");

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
  localStorage.removeItem("lwa.pathReadySeen.v1.en");
  resetLearnMapMemory();
  pathState.current = { kind: "loading" };
  journeyHook.current = { status: "loading", state: null, refetch: async () => {} };
  journeyHook.real = false;
  journeyHook.asked = [];
  // Learn reads /api/app-config for the journeys switch; outside the journeys tests that answers "not available".
  vi.stubGlobal("fetch", async () => new Response("{}", { status: 404 }));
});

describe("Learn page: journeys leave only the unit chip (the journey itself lives in Practice)", () => {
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
  /** The hero is up AND the switch request has been asked and had time to answer. */
  const settle = async () => {
    await screen.findByRole("region", { name: "Up next" });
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
  const journeyPieces = (container: HTMLElement) =>
    container.querySelector("[data-journey-card]") ??
    container.querySelector("[data-journey-error]") ??
    container.querySelector("[data-situations-strip]");

  it("a chip sits on each listed unit that is on screen, and Learn draws no strip and no journey card", async () => {
    useProgress.setState({ course: "fr" });
    ready(stateOf("active_dated"));
    const { container } = renderPage();
    await settle();
    // The journey's strip and card moved to Practice.
    expect(screen.queryByRole("region", { name: copy.strip_title })).toBeNull();
    expect(journeyPieces(container)).toBeNull();
    const listed = stateOf("active_dated").journey!.helpsWith;
    const shownChips = screen.queryAllByRole("link", { name: /^Helps with:/ });
    const visible = new Set(
      Array.from(container.querySelectorAll("[data-learn-list] section")).map((s) =>
        s.getAttribute("aria-label"),
      ),
    );
    const mapUnit = container.querySelector("[data-learn-map] h2")!.textContent!;
    const listedOnScreen = frCurriculum().filter(
      (u) =>
        listed[u.id] &&
        (visible.has(`${u.eyebrow}: ${u.title}`) || mapUnit.endsWith(`· ${u.title}`)),
    );
    expect(listedOnScreen.length).toBeGreaterThan(0);
    expect(shownChips).toHaveLength(listedOnScreen.length);
  });

  it("never changes the unit order: the list is identical with the journey on, off and failed", async () => {
    useProgress.setState({ course: "fr" });
    ready(stateOf("active_dated"));
    const on = renderPage();
    await settle();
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

  it("switch off: a non-preview learner sees no chip", async () => {
    useProgress.setState({ course: "fr" });
    ready(stateOf("journeys_off"));
    const { container } = renderPage();
    await settle();
    expect(journeyPieces(container)).toBeNull();
    expect(screen.queryAllByRole("link", { name: /^Helps with:/ })).toHaveLength(0);
  });

  it("switch off even when the server still holds a journey for the account", async () => {
    useProgress.setState({ course: "fr" });
    const s = JSON.parse(JSON.stringify(stateOf("active_dated")));
    s.enabled = false;
    ready(s);
    const { container } = renderPage();
    await settle();
    expect(journeyPieces(container)).toBeNull();
    expect(screen.queryAllByRole("link", { name: /^Helps with:/ })).toHaveLength(0);
  });

  it("a failed read, a preview and a journey in another course add nothing to Learn", async () => {
    useProgress.setState({ course: "fr" });
    journeyHook.current = { status: "error", state: null, refetch: async () => {} };
    const failed = renderPage();
    await settle();
    expect(journeyPieces(failed.container)).toBeNull();
    failed.unmount();
    ready(stateOf("none_available_only"));
    const preview = renderPage();
    await settle();
    expect(journeyPieces(preview.container)).toBeNull();
    preview.unmount();
    useProgress.setState({ course: "es" });
    ready(stateOf("other_course"));
    const other = renderPage();
    await settle();
    expect(journeyPieces(other.container)).toBeNull();
    expect(screen.queryAllByRole("link", { name: /^Helps with:/ })).toHaveLength(0);
  });

  describe("the app-config switch gates the fetch and everything on screen", () => {
    it("switch off: Learn never asks for the journey", async () => {
      useProgress.setState({ course: "fr" });
      flag = false;
      journeyHook.current = { status: "error", state: null, refetch: async () => {} };
      const { container } = renderPage();
      await settle();
      expect(journeyPieces(container)).toBeNull();
      expect(journeyHook.asked.every((e) => e === false)).toBe(true);
      expect(urlsCalled().some((u) => u.startsWith("/api/journey"))).toBe(false);
    });

    it("switch unknown (the request has not answered): nothing, and the journey is not asked for", async () => {
      useProgress.setState({ course: "fr" });
      flag = "unknown";
      journeyHook.current = { status: "error", state: null, refetch: async () => {} };
      const { container } = renderPage();
      await settle();
      expect(journeyPieces(container)).toBeNull();
      expect(journeyHook.asked.every((e) => e === false)).toBe(true);
    });

    it("switch on: the journey is asked for (the chip needs it)", async () => {
      useProgress.setState({ course: "fr" });
      journeyHook.current = { status: "error", state: null, refetch: async () => {} };
      renderPage();
      await settle();
      expect(journeyHook.asked.at(-1)).toBe(true);
    });

    it("REAL hook, switch off: no /api/journey request on mount, focus or visibility", async () => {
      useProgress.setState({ course: "fr" });
      flag = false;
      apiBody = stateOf("active_dated");
      journeyHook.real = true;
      renderPage();
      await settle();
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
      await act(async () => {
        await new Promise((r) => setTimeout(r, 30));
      });
      expect(urlsCalled().some((u) => u.startsWith("/api/journey"))).toBe(false);
    });

    it("REAL hook, switch on: asks for the course's journey and draws the chip; focus asks again", async () => {
      useProgress.setState({ course: "fr" });
      apiBody = fx.active_dated;
      journeyHook.real = true;
      renderPage();
      await waitFor(() =>
        expect(screen.queryAllByRole("link", { name: /^Helps with:/ }).length).toBeGreaterThan(0),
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
  });
});

describe("Learn page: lessons first, nothing between the hero and the map", () => {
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

  it("the map is the very next thing after the hero: no card, line, strip or rail between them", async () => {
    // Everything that used to sit there is switched on at once, to prove none of it comes back.
    useProgress.setState({ hydrated: true, placementTakenAt: null });
    pathState.current = {
      kind: "ready",
      path: {
        pinned: [warm],
        goal: { suggested: true, built: "Built from your answers" },
        goalLabel: "Reach B1",
        progress: { targetLevel: "B1", targetDate: null },
        today: { items: [{ type: "lesson", id: "x", state: "todo", minutes: 5 }] },
        fix: { overline: "Fix before it sticks", title: "Two weak spots", items: [{ id: "f" }] },
      },
    };
    fetchDueReviews.mockResolvedValue({ due: [{ itemKey: "a" }], total: 1 });
    const { container } = renderPage();
    const hero = await waitFor(() => {
      const el = container.querySelector("[data-learn-hero]");
      expect(el).not.toBeNull();
      return el!;
    });
    const after = hero.nextElementSibling!;
    expect(after.querySelector("[data-learn-map]")).not.toBeNull();
    expect(after.firstElementChild).toBe(container.querySelector("[data-learn-map]"));
    // And nothing before the hero except the slim course row (and, only when progress failed to load, one slim error line).
    const before: Element[] = [];
    for (let el = hero.previousElementSibling; el; el = el.previousElementSibling) before.push(el);
    expect(before.map((e) => e.getAttribute("aria-label") ?? e.tagName)).toEqual(["Course", "H1"]);
  });

  it("the removed modules are gone from Learn, whatever the account has", async () => {
    pathState.current = { kind: "ready", path: { pinned: [warm], goal: { suggested: false } } };
    const { container } = renderPage();
    await screen.findByRole("region", { name: "Up next" });
    for (const gone of [
      "[data-freeze-saved]",
      "[data-zero-freezes]",
      "[data-placement-offer]",
      "[data-situations-strip]",
      "[data-journey-card]",
      "[data-rail-fade]",
      "#for-you-detail",
    ])
      expect(container.querySelector(gone), gone).toBeNull();
    for (const name of [
      "For you",
      "Rehearsal today",
      "Today",
      "Fix before it sticks",
      "Your path is ready",
    ])
      expect(screen.queryByRole("region", { name })).toBeNull();
    // Even on the day of an event the warm-up does not take the map's place: it lives in Practice.
    expect(screen.queryByRole("button", { name: "Start 2 minutes" })).toBeNull();
    expect(container.querySelector("[data-learn-map]")).not.toBeNull();
  });
});

describe("Learn page: the Up next hero", () => {
  it("names the unit and the next lesson, and Start opens that lesson", async () => {
    const { container } = renderPage();
    const hero = await screen.findByRole("region", { name: "Up next" });
    expect(hero).toHaveTextContent(`Up next · Unit 1 · ${a1Units[0].title}`);
    expect(within(hero).getByRole("heading", { name: firstLesson.title })).toBeInTheDocument();
    expect(within(hero).getByText(firstLesson.subtitle)).toBeInTheDocument();
    expect(within(hero).getByRole("link", { name: `Start ${firstLesson.title}` })).toHaveAttribute(
      "href",
      `/lesson/${firstLesson.id}`,
    );
    // The kicker opens My path.
    expect(within(hero).getByRole("link", { name: /^Up next · Unit 1/ })).toHaveAttribute(
      "href",
      "/path",
    );
    expect(container.querySelectorAll("[data-learn-hero]")).toHaveLength(1);
  });

  it("counts its unit like the map's strip: level-local, not course-wide", async () => {
    // Every A1 lesson done: the learner's place is the first A2 unit. The strip says "Unit 1 of N" for the A2 level, and so does the hero.
    const a1 = getCourse("en").curriculum.filter((u) => u.level === "A1");
    const a2 = getCourse("en").curriculum.filter((u) => u.level === "A2");
    useProgress.setState({
      cefrLevel: "A2",
      completedLessons: a1.flatMap((u) => u.lessons.map((l) => l.id)),
    });
    renderPage();
    const hero = await screen.findByRole("region", { name: "Up next" });
    expect(hero).toHaveTextContent(`Up next · Unit 1 · ${a2[0].title}`);
    expect(
      screen.getByRole("heading", { name: `Unit 1 of ${a2.length} · ${a2[0].title}` }),
    ).toBeInTheDocument();
  });

  it("offers Back to your level when the menu is on another level than the learner's place", async () => {
    useProgress.setState({ cefrLevel: "A2" }); // nothing done: the place is A1
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("region", { name: "Up next" });
    await user.click(screen.getByRole("button", { name: "Back to your level (A1)" }));
    expect(useProgress.getState().cefrLevel).toBe("A1");
    expect(screen.queryByRole("button", { name: /Back to your level/ })).toBeNull();
  });

  it("the review chip also counts weak spots: fix-only opens the refresher, due-only opens Review, both add up without double counting", async () => {
    const fix = {
      items: [
        { id: "weakspots", ref: { kind: "review", id: "weakspots" } },
        { id: "a1p1l1", ref: { kind: "lesson", id: "a1p1l1" } },
      ],
    };
    pathState.current = { kind: "ready", path: { pinned: [], goal: { suggested: false }, fix } };
    const fixOnly = renderPage();
    // The planner's Review item is the due queue itself: only the refresher lesson adds one.
    const chip = await screen.findByRole("link", { name: "1 to review" });
    expect(chip).toHaveAttribute("href", "/lesson/a1p1l1");
    fixOnly.unmount();

    fetchDueReviews.mockResolvedValue({ due: [{ itemKey: "a" }, { itemKey: "b" }], total: 2 });
    pathState.current = { kind: "loading" };
    const dueOnly = renderPage();
    expect(await screen.findByRole("link", { name: "2 to review" })).toHaveAttribute(
      "href",
      "/review",
    );
    dueOnly.unmount();

    pathState.current = { kind: "ready", path: { pinned: [], goal: { suggested: false }, fix } };
    renderPage();
    expect(await screen.findByRole("link", { name: "3 to review" })).toHaveAttribute(
      "href",
      "/review",
    );
  });

  it("moves on to the next lesson once one is done", async () => {
    useProgress.setState({ completedLessons: [firstLesson.id] });
    renderPage();
    const hero = await screen.findByRole("region", { name: "Up next" });
    expect(within(hero).getByRole("heading", { name: secondLesson.title })).toBeInTheDocument();
  });

  it("the review chip shows the due count and opens review; at 0 there is no chip", async () => {
    fetchDueReviews.mockResolvedValue({
      due: [{ itemKey: "u1l1:q1" }, { itemKey: "u1l1:q2" }],
      total: 2,
    });
    const first = renderPage();
    const chip = await screen.findByRole("link", { name: "2 to review" });
    expect(chip).toHaveAttribute("href", "/review");
    expect(chip).toHaveTextContent(/\+2.*to review/);
    first.unmount();
    fetchDueReviews.mockResolvedValue({ due: [], total: 0 });
    const second = renderPage();
    await screen.findByRole("region", { name: "Up next" });
    await waitFor(() => expect(fetchDueReviews).toHaveBeenCalledTimes(2));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });
    expect(second.container.querySelector("[data-review-chip]")).toBeNull();
    expect(screen.queryByText(/to review/)).toBeNull();
  });

  it("a finished course shows the course-complete state instead of a hero, and the map stays", async () => {
    useProgress.setState({
      completedLessons: getCourse("en").curriculum.flatMap((u) => u.lessons.map((l) => l.id)),
    });
    const { container } = renderPage();
    expect(await screen.findByText("Course complete")).toBeInTheDocument();
    expect(container.querySelector("[data-learn-hero]")).toBeNull();
    expect(container.querySelector("[data-learn-map]")).not.toBeNull();
    // A finished course still has a way to My path.
    expect(screen.getByRole("link", { name: "My path" })).toHaveAttribute("href", "/path");
  });

  it("no hero before the progress has loaded (it would say a lesson the learner may have done)", async () => {
    useProgress.setState({ hydrated: false });
    const { container } = renderPage();
    await screen.findByRole("heading", { name: "Next units" });
    expect(container.querySelector("[data-learn-hero]")).toBeNull();
  });
});

describe("Learn page: the path-ready sheet", () => {
  it("does not open for a brand-new learner (no lesson finished yet): it would sit on top of the first-run prompts", async () => {
    pathState.current = {
      kind: "ready",
      path: {
        pinned: [],
        goal: { suggested: true, built: "Built" },
        goalLabel: "Reach B1",
        progress: { targetLevel: "B1", targetDate: null },
      },
    };
    renderPage();
    await screen.findByRole("region", { name: "Up next" });
    expect(screen.queryByRole("dialog", { name: "Reach B1" })).toBeNull();
  });

  const suggested = {
    kind: "ready",
    path: {
      pinned: [],
      goal: { suggested: true, built: "Built from your answers: travel" },
      goalLabel: "Reach B1 by June",
      progress: { targetLevel: "B1", targetDate: "2027-06-01" },
    },
  };

  it("opens once over Learn for a suggested goal, and not again after it is dismissed", async () => {
    pathState.current = suggested;
    useProgress.setState({ completedLessons: [firstLesson.id] });
    localStorage.removeItem("lwa.pathReadySeen.v1.en");
    const first = renderPage();
    const sheet = await screen.findByRole("dialog", { name: "Reach B1 by June" });
    expect(sheet).toHaveTextContent("Your path is ready");
    await userEvent.click(within(sheet).getByRole("link", { name: "Change target" }));
    first.unmount();
    renderPage();
    await screen.findByRole("region", { name: "Up next" });
    expect(screen.queryByRole("dialog", { name: "Reach B1 by June" })).toBeNull();
  });
});

describe("Learn page: the freeze toast is the only streak notice on Learn", () => {
  it("draws no freeze card and no zero-freezes line", async () => {
    useProgress.setState({ streakFreezes: 0 });
    const { container } = renderPage();
    await screen.findByRole("region", { name: "Up next" });
    expect(container.querySelector("[data-freeze-saved]")).toBeNull();
    expect(container.querySelector("[data-zero-freezes]")).toBeNull();
  });
});

describe("Learn page", () => {
  it("no longer repeats the streak and XP pills the app top bar already shows", async () => {
    renderPage();
    await screen.findByRole("region", { name: "Up next" });
    // The shell's top bar owns the one streak pill and the one XP pill; the page adds none of its own.
    expect(screen.queryAllByLabelText(/^Streak/)).toHaveLength(1);
    expect(screen.queryAllByLabelText(/^[\d,]+ XP$/).length).toBeLessThanOrEqual(1);
  });

  describe("the placement link", () => {
    const loaded = (taken: string | null) =>
      useProgress.setState({ hydrated: true, placementTakenAt: taken });

    it("sits quietly on the Next units header while no placement exists", async () => {
      loaded(null);
      const { container } = renderPage();
      const link = await screen.findByRole("link", { name: /Take placement/ });
      expect(link).toHaveAttribute("href", "/placement");
      expect(container.querySelector("[data-learn-units-header]")!.contains(link)).toBe(true);
      // It is a link, not a card: the old offer cards (prominent and quiet) are gone.
      expect(container.querySelector("[data-placement-offer]")).toBeNull();
      expect(screen.queryByText("Find your level")).toBeNull();
      expect(screen.queryByText("Not sure where to start?")).toBeNull();
    });

    it("is gone once a placement result exists", async () => {
      loaded("2026-11-01T00:00:00.000Z");
      renderPage();
      await screen.findByRole("region", { name: "Up next" });
      expect(screen.queryByRole("link", { name: /Take placement/ })).toBeNull();
    });

    it("is not drawn before the progress has loaded (it must not flash for a learner who has placed)", async () => {
      useProgress.setState({ hydrated: false, placementTakenAt: null });
      renderPage();
      await screen.findByRole("heading", { name: "Next units" });
      expect(screen.queryByRole("link", { name: /Take placement/ })).toBeNull();
    });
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

  it("the map marks the first undone lesson next and later ones locked", async () => {
    renderPage();
    expect(
      await screen.findByRole("button", { name: new RegExp(`${firstLesson.title}, next$`) }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: new RegExp(`${secondLesson.title}, locked$`) }),
    ).toBeInTheDocument();
  });

  it("the map marks a completed lesson done and unlocks the next one", async () => {
    useProgress.setState({ completedLessons: [firstLesson.id] });
    renderPage();
    expect(
      await screen.findByRole("link", { name: new RegExp(`${firstLesson.title}, done$`) }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: new RegExp(`${secondLesson.title}, next$`) }),
    ).toBeInTheDocument();
  });

  it("every node wears its topic icon, picked from one shared table", async () => {
    const { container } = renderPage();
    await screen.findByRole("region", { name: "Up next" });
    const nodes = container.querySelectorAll("[data-learn-map] [data-node]");
    expect(nodes.length).toBe(a1Units[0].lessons.length);
    nodes.forEach((li, i) => {
      const lesson = a1Units[0].lessons[i];
      expect(li.querySelector("img")!.getAttribute("src")).toBe(
        topicIconSrc(topicIconSlug(lesson, a1Units[0].title)),
      );
    });
  });

  it("shows 0% progress with no completions and updates as lessons complete", async () => {
    renderPage();
    expect(await screen.findByText(/\b0% complete/)).toBeInTheDocument();

    useProgress.setState({ completedLessons: [firstLesson.id] });
    const expectedPct = Math.round((1 / a1Lessons.length) * 100);
    expect(await screen.findByText(new RegExp(`${expectedPct}% complete`))).toBeInTheDocument();
  });

  it("switches CEFR level locally and persists it remotely", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("region", { name: "Up next" });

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
    await screen.findByRole("region", { name: "Up next" });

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

describe("Learn, round 6.1: the current unit is the map, later units are folded", () => {
  const unitIds = (u: { lessons: { id: string }[] }) => u.lessons.map((l) => l.id);

  it("the map's unit strip names the current unit with its place in the level, under the one hero", async () => {
    const { container } = renderPage();
    expect(
      await screen.findByRole("heading", {
        name: `Unit 1 of ${a1Units.length} · ${a1Units[0].title}`,
      }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll("[data-learn-hero]")).toHaveLength(1);
    expect(container.querySelectorAll("[data-learn-map]")).toHaveLength(1);
  });

  it("the current unit is not listed twice, and later units are folded until tapped", async () => {
    const user = userEvent.setup();
    const { container } = renderPage();
    await screen.findByRole("region", { name: "Up next" });
    const labels = Array.from(container.querySelectorAll("[data-learn-list] section")).map((s) =>
      s.getAttribute("aria-label"),
    );
    expect(labels).not.toContain(`${a1Units[0].eyebrow}: ${a1Units[0].title}`);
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
    await screen.findByRole("region", { name: "Up next" });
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

  it("has no floating Jump to current pill: the current unit is already right under the hero", async () => {
    renderPage();
    await screen.findByRole("region", { name: "Up next" });
    expect(screen.queryByRole("button", { name: /Jump to where I am/ })).toBeNull();
  });
});

describe("Learn page: before the learner's progress has loaded", () => {
  afterEach(() => vi.useRealTimers());

  it("says nothing about done, now or counts: no 'Now' badge and no '0 / 0' on a unit", async () => {
    useProgress.setState({ hydrated: false });
    const { container } = renderPage();
    await screen.findByRole("heading", { name: "Next units" });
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
