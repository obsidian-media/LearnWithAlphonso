// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useProgress } from "../lib/progress";
import { FreezeSavedCard, ZeroFreezesLine } from "./FreezeSavedCard";
import fixture from "../../tests/fixtures/streak-freeze-copy.json";

const getFreezeSavedOn = vi.fn();
vi.mock("../lib/freeze-saved.functions", () => ({
  getFreezeSavedOn: () => getFreezeSavedOn(),
}));

function renderCard(ui = <FreezeSavedCard />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));
  localStorage.clear();
  getFreezeSavedOn.mockReset();
  useProgress.setState({
    hydrated: true,
    userId: "u1",
    streak: 13,
    lastActiveDate: "2026-11-20",
    streakFreezes: 1,
    dayBasis: "local",
  });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the freeze-saved card", () => {
  it("shows once after a recorded spend, with Alphonso, and not again after Nice", async () => {
    getFreezeSavedOn.mockResolvedValue({ savedOn: "2026-11-20" });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const first = renderCard();
    const card = await screen.findByRole("region", { name: fixture.savedTitle });
    expect(card).toHaveTextContent(fixture.savedKicker);
    expect(card).toHaveTextContent(
      "You missed yesterday, so a freeze covered it. Streak still 13. 1 freeze left.",
    );
    expect(card.querySelector("img")).toHaveAttribute(
      "src",
      "/mascots/alphonso-levelup-cheer.webp",
    );

    await user.click(screen.getByRole("button", { name: fixture.savedDone }));
    expect(screen.queryByRole("region", { name: fixture.savedTitle })).not.toBeInTheDocument();
    first.unmount();

    // The next visit to Learn: the server still says the same day, this device has dismissed it.
    renderCard();
    await waitFor(() => expect(getFreezeSavedOn).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("region", { name: fixture.savedTitle })).not.toBeInTheDocument();
  });

  it("shows again for a later spend", async () => {
    localStorage.setItem("lwa.freezeSavedSeen.v1.u1", "2026-11-20");
    getFreezeSavedOn.mockResolvedValue({ savedOn: "2026-11-25" });
    renderCard();
    expect(await screen.findByRole("region", { name: fixture.savedTitle })).toBeInTheDocument();
  });

  it("does not show when the server recorded no spend, or before the progress is loaded", async () => {
    getFreezeSavedOn.mockResolvedValue({ savedOn: null });
    renderCard();
    await waitFor(() => expect(getFreezeSavedOn).toHaveBeenCalled());
    expect(screen.queryByRole("region", { name: fixture.savedTitle })).not.toBeInTheDocument();
  });

  it("says a day, not yesterday, when opened on a later day", async () => {
    getFreezeSavedOn.mockResolvedValue({ savedOn: "2026-11-18" });
    renderCard();
    expect(await screen.findByRole("region", { name: fixture.savedTitle })).toHaveTextContent(
      "You missed a day, so a freeze covered it. Your streak is 13. 1 freeze left.",
    );
  });
});

describe("the zero-freezes line", () => {
  it("names the real next milestone, and only while no freeze is held", () => {
    useProgress.setState({ streakFreezes: 0, streak: 12, lastActiveDate: "2026-11-20" });
    const { rerender } = renderCard(<ZeroFreezesLine />);
    expect(screen.getByText("Reach a 20-day streak to earn one.")).toBeInTheDocument();

    useProgress.setState({ streak: 4 });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ZeroFreezesLine />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Reach a 10-day streak to earn one.")).toBeInTheDocument();

    useProgress.setState({ streakFreezes: 2 });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ZeroFreezesLine />
      </QueryClientProvider>,
    );
    expect(screen.queryByText(/to earn one/)).not.toBeInTheDocument();
  });
});
