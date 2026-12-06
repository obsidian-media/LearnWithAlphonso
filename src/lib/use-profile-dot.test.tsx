// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useProgress } from "./progress";

const getWeeklyChallenges = vi.fn();
vi.mock("./challenges.functions", () => ({ getWeeklyChallenges }));
const getWeeklyQuestProgress = vi.fn();
vi.mock("./quests.functions", () => ({ getWeeklyQuestProgress, claimWeeklyQuest: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useRouterState: ({ select }: { select: (s: { location: { pathname: string } }) => unknown }) =>
    select({ location: { pathname: "/learn" } }),
}));

const { weeklyClaimReady, useProfileDot } = await import("./use-profile-dot");
const { BottomTabs } = await import("../components/AppShell");

const challenge = (completed: boolean, progress: number) => ({
  completed,
  progress,
  threshold: 5,
});
const quest = (claimed: boolean, progress: number) => ({ claimed, progress, target: 100 });

describe("weeklyClaimReady: when the Profile dot lights", () => {
  it("lights for a full challenge bar that is not yet completed, or a quest at its target not yet claimed", () => {
    expect(weeklyClaimReady([challenge(false, 5)], [])).toBe(true);
    expect(weeklyClaimReady([challenge(false, 9)], undefined)).toBe(true);
    expect(weeklyClaimReady([], [quest(false, 100)])).toBe(true);
  });

  it("stays dark for progress that is not full, rewards already taken, and nothing at all", () => {
    expect(weeklyClaimReady([challenge(false, 4)], [quest(false, 99)])).toBe(false);
    expect(weeklyClaimReady([challenge(true, 5)], [quest(true, 100)])).toBe(false);
    expect(weeklyClaimReady([], [])).toBe(false);
    expect(weeklyClaimReady(undefined, undefined)).toBe(false);
  });
});

function Probe() {
  return <span data-testid="dot">{String(useProfileDot())}</span>;
}
const withClient = (ui: React.ReactNode) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {ui}
    </QueryClientProvider>,
  );

beforeEach(() => {
  useProgress.getState().reset();
  useProgress.setState({ hydrated: true, course: "en" });
  getWeeklyChallenges.mockReset().mockResolvedValue([]);
  getWeeklyQuestProgress.mockReset().mockResolvedValue([]);
});

describe("the Profile tab's dot", () => {
  it("is on when a weekly challenge is waiting to be claimed", async () => {
    getWeeklyChallenges.mockResolvedValue([challenge(false, 5)]);
    withClient(<Probe />);
    await waitFor(() => expect(screen.getByTestId("dot")).toHaveTextContent("true"));
  });

  it("is off with nothing to claim, and when the reads fail (a failed read never lights it)", async () => {
    getWeeklyChallenges.mockRejectedValue(new Error("x"));
    getWeeklyQuestProgress.mockRejectedValue(new Error("x"));
    withClient(<Probe />);
    await waitFor(() => expect(getWeeklyChallenges).toHaveBeenCalled());
    expect(screen.getByTestId("dot")).toHaveTextContent("false");
  });

  it("asks nothing before the learner's progress has loaded, and has no dot without a query client", async () => {
    useProgress.setState({ hydrated: false });
    withClient(<Probe />);
    expect(getWeeklyChallenges).not.toHaveBeenCalled();
    useProgress.setState({ hydrated: true });
    render(<Probe />); // no QueryClientProvider: the screens' own tests draw the shell like this
    expect(screen.getAllByTestId("dot").at(-1)).toHaveTextContent("false");
  });

  it("the tab bar draws the dot on Profile only, and says why in the tab's name", async () => {
    getWeeklyQuestProgress.mockResolvedValue([quest(false, 100)]);
    const { container } = withClient(<BottomTabs />);
    expect(
      await screen.findByRole("link", { name: "Profile, weekly reward ready to claim" }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll("[data-tab-dot]")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Learn" })).toBeInTheDocument();
  });

  it("the tab bar has no dot, and the plain name, when nothing is waiting", async () => {
    const { container } = withClient(<BottomTabs />);
    await waitFor(() => expect(getWeeklyChallenges).toHaveBeenCalled());
    expect(screen.getByRole("link", { name: "Profile" })).toBeInTheDocument();
    expect(container.querySelector("[data-tab-dot]")).toBeNull();
  });
});
