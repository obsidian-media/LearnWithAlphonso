// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { LearningPath, PinnedItem } from "@/lib/path-plan";
import pathCases from "../../../tests/fixtures/rehearsal-path-cases.json";

/**
 * "+N more" on Today (3A): the nearest rehearsal gets the one pinned item, the rest are one small link away.
 * The cases come from the server's shared fixture, so the web shows what the engine counted.
 */
vi.mock("@tanstack/react-router", () => ({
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
}));
vi.mock("@/lib/use-pro-status", () => ({ useProStatus: () => ({ state: "free" }) }));
vi.mock("@/components/WebPaywall", () => ({ WebPaywallSheet: () => <p>paywall</p> }));
vi.mock("@/lib/learning-path-client", () => ({ usePath: vi.fn() }));
vi.mock("@/lib/learning-goal-client", () => ({ saveGoal: vi.fn() }));
vi.mock("../path/PathParts", () => ({
  ItemLink: () => null,
  ItemRow: () => <span>row</span>,
}));

const { PinnedRows, MoreRehearsalsLink } = await import("./PinnedRehearsal");
const { TodayCard } = await import("./PathCards");

type Case = {
  name: string;
  expected: { pinned: PinnedItem[]; pinnedMore: number };
};
const cases = (pathCases as unknown as { cases: Case[] }).cases;

const path = (pinned: PinnedItem[], pinnedMore?: number) =>
  ({
    today: { items: [] },
    pinned,
    ...(pinnedMore === undefined ? {} : { pinnedMore }),
  }) as unknown as LearningPath;

describe("MoreRehearsalsLink", () => {
  it("says '+1 more rehearsal', then '+2 more rehearsals', and opens the list", () => {
    const { rerender } = render(<MoreRehearsalsLink more={1} />);
    const link = screen.getByRole("link", { name: "+1 more rehearsal" });
    expect(link).toHaveAttribute("href", "/rehearse");
    expect(link.className).toContain("min-h-11"); // 44px tap target
    rerender(<MoreRehearsalsLink more={2} />);
    expect(screen.getByRole("link", { name: "+2 more rehearsals" })).toBeInTheDocument();
  });

  it("standalone counts every active one: 'Your rehearsals (2)' for one other", () => {
    render(<MoreRehearsalsLink more={1} standalone />);
    expect(screen.getByRole("link", { name: "Your rehearsals (2)" })).toBeInTheDocument();
  });

  it("renders nothing for none", () => {
    const { container } = render(<MoreRehearsalsLink more={0} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("Today: PinnedRows and TodayCard with pinnedMore", () => {
  const item: PinnedItem = {
    kind: "stage",
    rehearsalId: "11111111-1111-4111-8111-111111111111",
    eventKind: "interview",
    stage: null,
    title: "How did it go?",
    subtitle: "Your interview",
    minutes: 0,
    hero: false,
  };

  it("the link sits under the pinned item", () => {
    render(
      <ul>
        <PinnedRows pinned={[item]} more={2} />
      </ul>,
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[1]).toHaveTextContent("+2 more rehearsals");
  });

  it("a 'How did it go?' item opens THAT rehearsal's plan", () => {
    render(
      <ul>
        <PinnedRows pinned={[item]} />
      </ul>,
    );
    expect(screen.getByRole("link", { name: /How did it go/ })).toHaveAttribute(
      "href",
      `/rehearse?id=${item.rehearsalId}`,
    );
  });

  it("with nothing pinned but others going, a standalone 'Your rehearsals (N)' still shows", () => {
    render(<TodayCard path={path([], 1)} />);
    expect(screen.getByRole("link", { name: "Your rehearsals (2)" })).toBeInTheDocument();
  });

  it("with nothing at all the card is absent", () => {
    const { container } = render(<TodayCard path={path([])} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each(cases.map((c) => [c.name, c] as const))("fixture case: %s", (_name, c) => {
    render(<TodayCard path={path(c.expected.pinned, c.expected.pinnedMore || undefined)} />);
    const n = c.expected.pinnedMore;
    if (n === 0) {
      expect(screen.queryByRole("link", { name: /more rehearsal|Your rehearsals \(/ })).toBeNull();
    } else if (c.expected.pinned.length > 0) {
      expect(
        screen.getByRole("link", { name: `+${n} more ${n === 1 ? "rehearsal" : "rehearsals"}` }),
      ).toBeInTheDocument();
    } else {
      expect(screen.getByRole("link", { name: `Your rehearsals (${n + 1})` })).toBeInTheDocument();
    }
  });
});
