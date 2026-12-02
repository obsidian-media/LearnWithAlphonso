// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

/*
 * The desktop layout (the owner's pick, "Option A: sidebar app"): what each width draws, what each route's panel
 * holds, and that the phone layout below 768 is still exactly the one it always was.
 */

let mockPathname = "/learn";
let mockHash = "";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    ...rest
  }: {
    to: string;
    children: React.ReactNode;
    [k: string]: unknown;
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useRouterState: ({
    select,
  }: {
    select: (s: { location: { pathname: string; hash: string } }) => unknown;
  }) => select({ location: { pathname: mockPathname, hash: mockHash } }),
}));

// The panel's server reads, answered with plain data (the panel imports them on demand).
vi.mock("../lib/profile.functions", () => ({
  getProfileOverview: vi.fn(async () => ({
    dailyGoalMinutes: 10,
    today: "2026-11-22",
    learning: [{ day: "2026-11-22", lessonSeconds: 240, practiceSeconds: 120 }],
  })),
}));
vi.mock("../lib/leaderboard.functions", () => ({
  getLeaderboard: vi.fn(async () => [
    { user_id: "a", display_name: "Marta", country: null, avatar_seed: "0", xp: 212, isYou: false },
    { user_id: "me", display_name: "Me", country: null, avatar_seed: "0", xp: 170, isYou: true },
    { user_id: "c", display_name: "Joon", country: null, avatar_seed: "0", xp: 164, isYou: false },
    { user_id: "d", display_name: "Faraway", country: null, avatar_seed: "0", xp: 5, isYou: false },
  ]),
}));

const { MobileFrame, LessonFrame } = await import("./AppShell");
const { useProgress } = await import("../lib/progress");
const { usePodcastPlayer } = await import("../lib/podcast-player");
const { STANDARD_PANEL, PROFILE_PANEL, panelPlanFor } = await import("./shell/panel-config");

/** A window `width` px wide, as matchMedia sees it (only min-width queries are used). */
function setWidth(width: number | null) {
  if (width === null) {
    // @ts-expect-error -- remove it, as the server and a bare test have none
    delete window.matchMedia;
    return;
  }
  window.matchMedia = ((query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    return {
      matches: width >= min,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
  }) as unknown as typeof window.matchMedia;
}

function shell(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  mockPathname = "/learn";
  mockHash = "";
  useProgress.getState().reset();
  usePodcastPlayer.getState().close();
});
afterEach(() => {
  setWidth(null);
  useProgress.getState().reset();
  usePodcastPlayer.getState().close();
});

describe("the phone layout below 768px is unchanged", () => {
  for (const width of [null, 320, 390, 767]) {
    it(`draws the 430px column with the top bar and the tab bar at ${width ?? "no matchMedia"}`, () => {
      setWidth(width);
      const { container } = shell(
        <MobileFrame>
          <p>page</p>
        </MobileFrame>,
      );
      // The exact tree the phone has always had: an added wrapper, a changed class or a moved bar fails here.
      expect(container.children).toHaveLength(1);
      const root = container.firstElementChild!;
      expect(root.className).toBe("grain min-h-dvh bg-ds-surface text-ds-ink");
      expect(root.children).toHaveLength(1);
      const column = root.firstElementChild!;
      expect(column.className).toBe(
        "mx-auto flex min-h-dvh max-w-[430px] flex-col bg-ds-surface/60",
      );
      expect(Array.from(column.children).map((c) => c.tagName)).toEqual(["HEADER", "MAIN", "DIV"]);
      const header = column.children[0]!;
      expect(header.className).toBe(
        "sticky top-0 z-30 border-b border-ds-line bg-ds-card/90 backdrop-blur-md",
      );
      expect(header.querySelector("[role=status]")).not.toBeNull();
      expect(header.lastElementChild!.className).toBe(
        "mx-auto flex max-w-[430px] items-center justify-between px-4 py-2.5",
      );
      expect(column.children[1]).toHaveAttribute("id", "main-content");
      expect(column.children[1]!.className).toBe("flex-1");
      const dock = screen.getByTestId("bottom-dock");
      expect(dock).toBe(column.children[2]);
      expect(dock.className).toBe("sticky bottom-0 z-30");
      expect(Array.from(dock.children).map((c) => c.tagName)).toEqual(["NAV"]);
      const tabs = dock.firstElementChild!;
      expect(tabs.className).toBe(
        "sticky bottom-0 z-30 border-t border-ds-line bg-ds-card/95 backdrop-blur-md",
      );
      expect(tabs.firstElementChild!.className).toBe(
        "mx-auto flex max-w-[430px] items-stretch px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-1",
      );
      expect(tabs.firstElementChild!.children).toHaveLength(5);
      expect(container.querySelector("[data-shell-rail]")).toBeNull();
      expect(container.querySelector<HTMLElement>("[data-shell-panel]")).toBeNull();
      expect(screen.getAllByRole("navigation")).toHaveLength(1);
      expect(screen.getByRole("link", { name: "Learn with Alphonso, home" })).toBeInTheDocument();
    });
  }

  it("keeps the focus frame at 430px, widening only from md", () => {
    setWidth(390);
    const { container } = render(
      <LessonFrame>
        <p>lesson</p>
      </LessonFrame>,
    );
    expect(container.children).toHaveLength(1);
    const root = container.firstElementChild!;
    expect(root.className).toBe("grain min-h-dvh bg-ds-surface text-ds-ink");
    expect(root.children).toHaveLength(1);
    const main = root.firstElementChild!;
    expect(main.tagName).toBe("MAIN");
    expect(main.className).toBe(
      "mx-auto flex min-h-dvh max-w-[430px] flex-col bg-ds-surface/60 md:max-w-[640px] md:border-x md:border-ds-line",
    );
    expect(main.children).toHaveLength(1);
    expect(container.querySelector("nav")).toBeNull();
  });
});

describe("768 to 1023: icon rail, one wide column, stats as a strip", () => {
  beforeEach(() => setWidth(900));

  it("replaces the tab bar with an icon-only rail and puts the stats in a strip", () => {
    useProgress.setState({ hydrated: true, xp: 120, streak: 4, hearts: 3 });
    const { container } = shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(screen.getAllByRole("navigation")).toHaveLength(1);
    expect(container.querySelector("[data-shell-rail]")).toContainElement(nav);
    // Icons only: the visible label text is not drawn, but every link keeps its accessible name.
    expect(within(nav).queryByText("Learn")).toBeNull();
    expect(within(nav).getByRole("link", { name: "Learn" })).toHaveAttribute("href", "/learn");
    // No panel; the stats are a strip above the page, with the same numbers.
    expect(container.querySelector<HTMLElement>("[data-shell-panel]")).toBeNull();
    expect(screen.getByLabelText("XP")).toHaveTextContent("120");
    expect(screen.getByLabelText("Hearts")).toHaveTextContent("3");
    expect(screen.getByTestId("bottom-dock").querySelector("nav")).toBeNull();
  });
});

describe("the journey screen in the shell", () => {
  it("lights Learn in the rail at 900px, and draws a main column with no panel when the page asks for none", () => {
    setWidth(900);
    mockPathname = "/journey";
    const { container } = shell(
      <MobileFrame panel={null}>
        <p>page</p>
      </MobileFrame>,
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Learn" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getAllByRole("link")).toHaveLength(5);
    expect(container.querySelector<HTMLElement>("[data-shell-panel]")).toBeNull();
  });

  it("below 768 the same page is the one-column phone layout with the tab bar", () => {
    setWidth(390);
    mockPathname = "/journey";
    const { container } = shell(
      <MobileFrame panel={null}>
        <p>page</p>
      </MobileFrame>,
    );
    expect(container.querySelector("[data-shell-rail]")).toBeNull();
    const tabs = within(screen.getByTestId("bottom-dock")).getByRole("navigation", {
      name: "Main",
    });
    expect(within(tabs).getByRole("link", { name: "Learn" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("1024 to 1279: icon rail, main column and a 280px panel", () => {
  it("draws the panel beside the page, with the rail still icon-only", async () => {
    setWidth(1100);
    useProgress.setState({ hydrated: true, xp: 120, streak: 4, hearts: 3 });
    const { container } = shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    const aside = container.querySelector<HTMLElement>("[data-shell-panel]")!;
    expect(aside).toHaveAttribute("aria-label", "Your progress");
    expect(aside.className).toContain("w-[280px]");
    expect(await within(aside).findByText("Daily goal")).toBeInTheDocument();
    expect(
      within(screen.getByRole("navigation", { name: "Main" })).queryByText("Learn"),
    ).toBeNull();
    // The stats live in the panel (one set, not a strip as well).
    expect(screen.getAllByLabelText("XP")).toHaveLength(1);
  });
});

describe("1280 and up: labelled rail, 720px main, 336px panel", () => {
  beforeEach(() => setWidth(1440));

  it("labels the rail, marks the current page and keeps the layout under about 1400px", () => {
    mockPathname = "/listen";
    const { container } = shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((l) => l.getAttribute("aria-label")),
    ).toEqual(["Learn", "Library", "Practice", "Hector", "Profile"]);
    expect(within(nav).getByText("Library")).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Library" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Learn" })).not.toHaveAttribute("aria-current");
    // Settings and who is learning sit in the foot of the rail.
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
    expect(container.querySelector("[data-rail-me]")).toHaveTextContent("English");
    // 720px main, 336px panel, the whole layout capped.
    expect(container.querySelector("[data-shell-main]")!.className).toContain("w-[720px]");
    expect(container.querySelector<HTMLElement>("[data-shell-panel]")!.className).toContain(
      "xl:w-[336px]",
    );
    expect(container.querySelector("[data-shell-rail]")!.parentElement!.className).toContain(
      "max-w-[1400px]",
    );
  });

  it("lights Profile on /league, as the tab bar does", () => {
    mockPathname = "/league";
    shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");
  });

  it("the rail is a labelled Sidebar landmark, so its logo, Settings and learner card are inside a region", () => {
    const { container } = shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    const sidebar = screen.getByRole("complementary", { name: "Sidebar" });
    expect(sidebar).toBe(container.querySelector("[data-shell-rail]"));
    expect(within(sidebar).getByRole("navigation", { name: "Main" })).toBeInTheDocument();
    expect(within(sidebar).getByRole("link", { name: "Settings" })).toBeInTheDocument();
    expect(
      within(sidebar).getByRole("link", { name: "Learn with Alphonso, home" }),
    ).toBeInTheDocument();
  });

  it("Settings opens Profile at #settings and is the lit item there; Profile is not lit at the same time", () => {
    mockPathname = "/profile";
    shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("hash", "settings");
    // On Profile itself, Profile is the lit item and Settings is not...
    expect(screen.getByRole("link", { name: "Profile" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Settings" })).not.toHaveAttribute("aria-current");
    cleanup();
    // ...and at #settings it is the other way round.
    mockHash = "settings";
    shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Profile" })).not.toHaveAttribute("aria-current");
  });

  it("clicking Settings while already at #settings scrolls to the section (the URL does not change, so Profile's effect would not run)", () => {
    mockPathname = "/profile";
    mockHash = "settings";
    shell(
      <>
        <MobileFrame>
          <h2 id="settings-heading">Settings</h2>
        </MobileFrame>
      </>,
    );
    const scroll = vi.fn();
    document.getElementById("settings-heading")!.scrollIntoView = scroll;
    fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("the lit rail item is a filled pill with no outline of its own, so it never looks like the focus ring", () => {
    mockPathname = "/listen";
    shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    const lit = screen.getByRole("link", { name: "Library" });
    expect(lit.className).toContain("bg-ds-choice-tint");
    expect(lit.className).not.toMatch(/(^|\s)border(-2)?(\s|$)/);
    expect(lit.className).not.toContain("border-ds-choice");
    expect(lit.className).toContain("focus-visible:outline-ds-choice");
  });

  it("the English / Level card is plain text, not a bordered filled card that looks like a button", () => {
    const { container } = shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    const card = container.querySelector("[data-rail-me]") as HTMLElement;
    expect(card).toHaveTextContent("English");
    expect(card.className.split(/\s+/).some((c) => c === "border" || c.startsWith("bg-"))).toBe(
      false,
    );
  });

  it("rail labels are written in the same case as the page titles, not shouted", () => {
    shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    for (const link of within(screen.getByRole("navigation", { name: "Main" })).getAllByRole(
      "link",
    )) {
      expect(link.className).not.toContain("uppercase");
    }
  });

  it("is reachable by keyboard: every rail link is a link with a visible focus style", () => {
    shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    for (const link of within(nav).getAllByRole("link")) {
      expect(link.className).toContain("focus-visible:outline-2");
      expect(link.tabIndex).toBeGreaterThanOrEqual(0);
    }
    // Tab order: the rail comes first, then the page, then the panel.
    const all = Array.from(
      document.querySelectorAll("[data-shell-rail], main, [data-shell-panel]"),
    );
    expect(
      all.map((e) => e.tagName.toLowerCase() + (e.hasAttribute("data-shell-rail") ? "-rail" : "")),
    ).toEqual(["aside-rail", "main", "aside"]);
  });

  it("the standard panel holds the stats, the daily goal, a league snippet and Talk to Hector, from real data", async () => {
    useProgress.setState({ hydrated: true, xp: 170, streak: 12, hearts: 5, streakFreezes: 1 });
    const { container } = shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    const aside = container.querySelector<HTMLElement>("[data-shell-panel]")!;
    expect(await within(aside).findByText("6 of 10 min today")).toBeInTheDocument();
    expect(within(aside).getByLabelText("XP")).toHaveTextContent("170");
    // The shield is a button now: its label is the count and what it opens.
    expect(
      within(aside).getByRole("button", { name: "1 streak freeze. What are streak freezes?" }),
    ).toBeInTheDocument();
    // The rows around the learner, ranked from the real board.
    const league = await within(aside).findByLabelText("League");
    expect(await within(league).findByText("Marta")).toBeInTheDocument();
    expect(within(league).getByText("You")).toBeInTheDocument();
    expect(within(league).getByText("Joon")).toBeInTheDocument();
    expect(within(league).queryByText("Faraway")).toBeNull();
    expect(within(aside).getByRole("link", { name: /Start talking/ })).toHaveAttribute(
      "href",
      "/hector",
    );
  });

  it("Library adds Now playing only while an episode is loaded", async () => {
    mockPathname = "/listen";
    const { container, unmount } = shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    const aside = container.querySelector<HTMLElement>("[data-shell-panel]")!;
    expect(await within(aside).findByText("Daily goal")).toBeInTheDocument();
    expect(within(aside).queryByLabelText("Now playing")).toBeNull();
    unmount();
    usePodcastPlayer.getState().play({
      id: "e1",
      title: "Ordering a coffee",
      folderId: "f",
      durationSeconds: 360,
    } as never);
    const again = shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    const card = await within(
      again.container.querySelector<HTMLElement>("[data-shell-panel]")!,
    ).findByLabelText("Now playing");
    expect(card).toHaveTextContent("Ordering a coffee");
  });

  it("League gets the stats panel without a second league snippet", async () => {
    mockPathname = "/league";
    const { container } = shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    const aside = container.querySelector<HTMLElement>("[data-shell-panel]")!;
    expect(await within(aside).findByText("Daily goal")).toBeInTheDocument();
    expect(within(aside).getByLabelText("Your stats")).toBeInTheDocument();
    expect(within(aside).queryByLabelText("League")).toBeNull();
  });

  it("Profile gets the standard panel with the main column at 720 (PROFILE_PANEL, owner: yes)", async () => {
    mockPathname = "/profile";
    const { container } = shell(
      <MobileFrame>
        <p>page</p>
      </MobileFrame>,
    );
    expect(PROFILE_PANEL).toBe(STANDARD_PANEL);
    const aside = container.querySelector<HTMLElement>("[data-shell-panel]")!;
    expect(await within(aside).findByText("Daily goal")).toBeInTheDocument();
    expect(within(aside).getByLabelText("League")).toBeInTheDocument();
    expect(container.querySelector("[data-shell-main]")!.className).toContain("w-[720px]");
    // Sub-pages of Profile follow it.
    expect(panelPlanFor("/profile/memory")).toBe(STANDARD_PANEL);
    expect(panelPlanFor("/learn")).toBe(STANDARD_PANEL);
  });

  it("a page can bring its own panel (Hector) or ask for none", () => {
    const own = shell(
      <MobileFrame panel={<p>scenario and memory</p>}>
        <p>page</p>
      </MobileFrame>,
    );
    expect(
      within(own.container.querySelector<HTMLElement>("[data-shell-panel]")!).getByText(
        "scenario and memory",
      ),
    ).toBeInTheDocument();
    own.unmount();
    const none = shell(
      <MobileFrame panel={null}>
        <p>page</p>
      </MobileFrame>,
    );
    expect(none.container.querySelector<HTMLElement>("[data-shell-panel]")).toBeNull();
  });

  it("docks the player and the page's dock (Hector's composer) at the bottom of the main column", () => {
    const { container } = shell(
      <MobileFrame aboveTabs={<p>composer</p>}>
        <p>page</p>
      </MobileFrame>,
    );
    const main = container.querySelector("[data-shell-main]")!;
    expect(main).toContainElement(screen.getByTestId("bottom-dock"));
    expect(screen.getByTestId("bottom-dock")).toContainElement(screen.getByText("composer"));
  });
});

describe("focus mode at 768 and up", () => {
  it("LessonFrame is a centred ~640px view with no rail, no panel and no navigation", () => {
    setWidth(1440);
    const { container } = render(
      <LessonFrame>
        <p>lesson</p>
      </LessonFrame>,
    );
    const main = container.querySelector("main")!;
    expect(main).toHaveAttribute("data-focus-mode");
    expect(main.className).toContain("md:max-w-[640px]");
    expect(main.className).toContain("mx-auto");
    expect(container.querySelector("nav, aside, [data-shell-rail]")).toBeNull();
  });
});
