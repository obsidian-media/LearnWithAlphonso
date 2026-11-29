// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import fixture from "../../../tests/fixtures/rehearsal-api.json";

/**
 * A tester could not find Rehearse at the far end of a sideways rail. It is the FIRST card now, so it is visible
 * without scrolling the rail.
 */
const api = vi.hoisted(() => ({ fetchRehearsals: vi.fn() }));
vi.mock("@/lib/rehearsal-api", () => api);
vi.mock("@/lib/use-pro-status", () => ({ useProStatus: () => ({ state: "free" }) }));
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});
vi.mock("../../lib/teams.functions", () => ({
  getTeamMission: vi.fn().mockResolvedValue(null),
  getMyTeam: vi.fn().mockResolvedValue(null),
}));
vi.mock("../../lib/challenges.functions", () => ({
  getWeeklyChallenges: vi.fn().mockResolvedValue([]),
}));
vi.mock("../../lib/quests.functions", () => ({
  getWeeklyQuestProgress: vi.fn().mockResolvedValue([]),
  claimWeeklyQuest: vi.fn(),
}));
vi.mock("../../lib/learning-path-client", () => ({
  usePath: () => ({ state: { kind: "none" }, reload: vi.fn() }),
}));

const { ForYouRail } = await import("./ForYouRail");
const { _resetAppConfigCache } = await import("@/lib/use-rehearsal-entry");

const renderRail = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ForYouRail course="en" dueCount={2} />
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  _resetAppConfigCache();
});

describe("ForYouRail: Rehearse comes first", () => {
  it("with Rehearsals on, the rehearsal card is before Review, with two going", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ features: { rehearsals: true } }))),
    );
    api.fetchRehearsals.mockResolvedValue({ ok: true, value: fixture.state });
    renderRail();
    await screen.findByRole("link", { name: /^Rehearsal: Job interview/ });
    const names = screen.getAllByRole("link").map((l) => l.getAttribute("aria-label") ?? "");
    expect(names[0]).toMatch(/^Rehearsal: Job interview.*2 going$/);
    expect(names[1]).toMatch(/^Review missed items/);
  });

  it("with Rehearsals off, Review is first again and nothing is left behind", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ features: { rehearsals: false } }))),
    );
    renderRail();
    const review = await screen.findByRole("link", { name: /^Review missed items/ });
    expect(screen.getAllByRole("link")[0]).toBe(review);
    expect(screen.queryByRole("link", { name: /Rehears/ })).toBeNull();
  });
});
