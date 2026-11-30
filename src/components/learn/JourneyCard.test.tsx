// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixtures from "../../../tests/fixtures/journey-api.json";
import copy from "../../../tests/fixtures/journey-copy.json";
import { parseJourneyState, type JourneyState } from "@/lib/journey-api";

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
    <a href={search ? `${to}?step=${search.step}` : to} {...rest}>
      {children}
    </a>
  ),
}));

const { JourneyCard } = await import("./JourneyCard");

const fx = fixtures as unknown as Record<string, unknown>;
const stateOf = (key: string): JourneyState => {
  const s = parseJourneyState(fx[key]);
  if (!s) throw new Error(`fixture ${key} does not parse`);
  return s;
};
const clone = (s: JourneyState): JourneyState => JSON.parse(JSON.stringify(s)) as JourneyState;

const noop = () => {};
function card(
  state: JourneyState | null,
  status: "loading" | "ready" | "error" = "ready",
  course: "fr" | "en" | "es" = "fr",
  onRetry = noop,
) {
  return render(<JourneyCard course={course} status={status} state={state} onRetry={onRetry} />);
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("JourneyCard: the active journey", () => {
  it("shows the title with the step count, the next step and a link pinned to that step", () => {
    const s = stateOf("active_dated");
    card(s);
    const j = s.journey!;
    expect(
      screen.getByText(
        copy.card_title
          .replace("{title}", j.title)
          .replace("{done}", String(j.progress.done))
          .replace("{total}", String(j.progress.total)),
      ),
    ).toBeInTheDocument();
    // The next step is named by its key, not "the first active": the card names and links that exact step.
    const next = j.steps.find((x) => x.key === j.next.stepKey)!;
    expect(screen.getByText(new RegExp(next.title))).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", `/journey?step=${next.key}`);
    expect(screen.getByText(copy.ai_label)).toBeInTheDocument();
  });

  it("says 'Nothing due today' when the next step is not due, and 'Continue' only when it is due", () => {
    const s = clone(stateOf("active_dated"));
    s.journey!.next.state = "not_due";
    const { unmount } = card(s);
    expect(screen.getByText(new RegExp(copy.home_nothing_due))).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: copy.home_continue })).not.toBeInTheDocument();
    unmount();
    s.journey!.next.state = "due";
    card(s);
    expect(screen.getByRole("link", { name: copy.home_continue })).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(copy.home_nothing_due))).not.toBeInTheDocument();
  });

  it("shows a finished journey as complete", () => {
    card(stateOf("complete"));
    expect(screen.getByText(new RegExp(copy.home_complete_title))).toBeInTheDocument();
  });

  it("marks a draft journey as a draft (preview accounts only ever get these)", () => {
    const s = clone(stateOf("active_dated"));
    s.journey!.draft = true;
    card(s);
    expect(screen.getByText("Draft")).toBeInTheDocument();
  });

  it("works with Pro unknown: no lock, no chip, the link is there", () => {
    const s = stateOf("pro_null");
    card(s);
    expect(screen.getByRole("link")).toBeInTheDocument();
    expect(screen.queryByText(copy.chip_pro)).not.toBeInTheDocument();
  });
});

describe("JourneyCard: switch off, nothing to offer", () => {
  it("renders nothing when journeys are off for the account (even if a journey exists)", () => {
    const off = stateOf("journeys_off");
    const { container } = card(off);
    expect(container).toBeEmptyDOMElement();
    const withJourney = clone(stateOf("active_dated"));
    withJourney.enabled = false;
    const { container: c2 } = card(withJourney);
    expect(c2).toBeEmptyDOMElement();
  });

  it("renders nothing while loading", () => {
    const { container } = card(null, "loading");
    expect(container).toBeEmptyDOMElement();
  });

  it("Review Focus 5: available: [] and no journey renders no card at all", () => {
    const s = clone(stateOf("none_available_only"));
    s.available = [];
    const { container } = card(s);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("JourneyCard: the offer", () => {
  it("offers the journey only when there is none AND something is available", () => {
    card(stateOf("none_available_only"));
    expect(screen.getByText(copy.card_offer)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: copy.card_offer })).toHaveAttribute("href", "/journey");
    expect(screen.getByText(copy.pick_free_line)).toBeInTheDocument();
  });

  it("'Not now' hides it for 14 days, twice at most, then never again", async () => {
    const user = userEvent.setup();
    const now = Date.now();
    const s = stateOf("none_available_only");
    const first = card(s);
    await user.click(screen.getByRole("button", { name: copy.pick_not_now }));
    expect(screen.queryByText(copy.card_offer)).not.toBeInTheDocument();
    first.unmount();

    // Inside the 14 days: still hidden on a fresh mount.
    vi.spyOn(Date, "now").mockReturnValue(now + 13 * 86_400_000);
    card(s).unmount();
    expect(screen.queryByText(copy.card_offer)).not.toBeInTheDocument();

    // After 14 days it comes back once more.
    vi.spyOn(Date, "now").mockReturnValue(now + 15 * 86_400_000);
    const again = card(s);
    expect(screen.getByText(copy.card_offer)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: copy.pick_not_now }));
    again.unmount();

    // Second dismissal: never shown again, however long it has been.
    vi.spyOn(Date, "now").mockReturnValue(now + 400 * 86_400_000);
    card(s);
    expect(screen.queryByText(copy.card_offer)).not.toBeInTheDocument();
  });

  it("still renders when storage throws (read and write), and 'Not now' still hides it for the visit", async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    card(stateOf("none_available_only"));
    expect(screen.getByText(copy.card_offer)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: copy.pick_not_now }));
    expect(screen.queryByText(copy.card_offer)).not.toBeInTheDocument();
  });
});

describe("JourneyCard: a journey in another course", () => {
  it("shows only the switch-course line, no offer, no link, no progress", () => {
    const s = stateOf("other_course");
    card(s, "ready", "es");
    expect(
      screen.getByText(copy.card_other_course.replaceAll("{course}", "French")),
    ).toBeInTheDocument();
    expect(screen.queryByText(copy.card_offer)).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("treats a journey whose course differs from the asked course the same way, even if otherCourseJourney is unset", () => {
    const s = clone(stateOf("active_dated"));
    s.otherCourseJourney = null;
    card(s, "ready", "es");
    expect(screen.getByText(/Switch to French to continue/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});

describe("JourneyCard: a failed read", () => {
  it("Review Focus 3: shows a small retry, never the offer (even when the last state had a journey or none)", async () => {
    const user = userEvent.setup();
    const retry = vi.fn();
    card(null, "error", "fr", retry);
    expect(screen.getByText(copy.error_load)).toBeInTheDocument();
    expect(screen.queryByText(copy.card_offer)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: copy.retry }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("an error wins over a stale 'offer' state", () => {
    card(stateOf("none_available_only"), "error");
    expect(screen.queryByText(copy.card_offer)).not.toBeInTheDocument();
    expect(screen.getByText(copy.error_load)).toBeInTheDocument();
  });
});

describe("JourneyCard: a 400px phone", () => {
  it("lets long titles wrap instead of widening the page (no fixed width, wrap utility present)", () => {
    const s = clone(stateOf("active_dated"));
    s.journey!.title = "Moving to Québec and starting a very long named job abroad";
    const { container } = card(s);
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain("[overflow-wrap:anywhere]");
    expect(root.className).not.toMatch(/\bw-\[\d+px\]/);
  });
});
