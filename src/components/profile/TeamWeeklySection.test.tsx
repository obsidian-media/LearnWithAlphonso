// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useProgress } from "../../lib/progress";

/**
 * Team mission and Weekly challenges now live on Profile (they opened in place from Learn's "For you" rail). The cards
 * keep their own behaviour; the section only decides whether there is anything to show.
 */
const getTeamMission = vi.fn();
const getMyTeam = vi.fn();
vi.mock("../../lib/teams.functions", () => ({ getTeamMission, getMyTeam }));
const getWeeklyChallenges = vi.fn();
vi.mock("../../lib/challenges.functions", () => ({ getWeeklyChallenges }));
const getWeeklyQuestProgress = vi.fn();
vi.mock("../../lib/quests.functions", () => ({
  getWeeklyQuestProgress,
  claimWeeklyQuest: vi.fn(),
}));

const { TeamWeeklySection } = await import("./TeamWeeklySection");

const renderSection = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <TeamWeeklySection />
    </QueryClientProvider>,
  );

const challenge = (id: string, completed: boolean) => ({
  templateId: id,
  title: `Challenge ${id}`,
  description: "",
  progress: completed ? 5 : 1,
  threshold: 5,
  completed,
});
const mission = {
  status: "active",
  percent: 40,
  headline: "Earn 500 XP together",
  footer: "Ends Sunday",
};

beforeEach(() => {
  useProgress.getState().reset();
  getTeamMission.mockReset().mockResolvedValue(null);
  getMyTeam.mockReset().mockResolvedValue(null);
  getWeeklyChallenges.mockReset().mockResolvedValue([]);
  getWeeklyQuestProgress.mockReset().mockResolvedValue([]);
});

describe("Profile: Team and weekly", () => {
  it("shows the team mission and this week's challenges, in place (nothing to open)", async () => {
    getTeamMission.mockResolvedValue(mission);
    getWeeklyChallenges.mockResolvedValue([challenge("a", true), challenge("b", false)]);
    renderSection();
    expect(await screen.findByRole("heading", { name: "Team and weekly" })).toBeInTheDocument();
    expect(await screen.findByText("Earn 500 XP together")).toBeInTheDocument();
    expect(await screen.findByText("Challenge b")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Team mission progress" })).toBeInTheDocument();
  });

  it("is absent when there is no team, no challenge and no quest (no empty heading)", async () => {
    const { container } = renderSection();
    await waitFor(() => expect(getWeeklyChallenges).toHaveBeenCalled());
    await waitFor(() => expect(getTeamMission).toHaveBeenCalled());
    expect(screen.queryByRole("heading", { name: "Team and weekly" })).toBeNull();
    expect(container).toBeEmptyDOMElement();
  });

  it("a failed team read still shows its card, and it offers Try again", async () => {
    getTeamMission.mockRejectedValue(new Error("x"));
    getMyTeam.mockResolvedValue({ teamId: "t1" });
    renderSection();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Team and weekly" })).toBeInTheDocument();
  });

  it("a failed challenges read says so and offers Try again, instead of hiding them", async () => {
    getWeeklyChallenges.mockRejectedValue(new Error("x"));
    renderSection();
    expect(await screen.findByText("Couldn't load this week's challenges.")).toBeInTheDocument();
  });
});
