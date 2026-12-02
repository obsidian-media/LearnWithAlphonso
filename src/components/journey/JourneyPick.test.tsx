// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixtures from "../../../tests/fixtures/journey-api.json";
import copy from "../../../tests/fixtures/journey-copy.json";
import type { JourneyAvailable } from "@/lib/journey-api";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

const { JourneyPick } = await import("./JourneyPick");

const base = fixtures.none_available_only.available[0] as JourneyAvailable;
const spain: JourneyAvailable = {
  ...base,
  id: "spain-job",
  title: "A new job in Spain",
  variety: "es-ES",
  dateLabel: "Start date",
};

function setup(
  over: { available?: JourneyAvailable[]; pro?: boolean | null } = {},
  onStart = vi.fn(async (_id: string, _d: string | null) => null as string | null),
) {
  const utils = render(
    <JourneyPick
      available={over.available ?? [base]}
      pro={over.pro === undefined ? false : over.pro}
      today="2026-12-01"
      onStart={onStart}
    />,
  );
  return { onStart, ...utils };
}

beforeEach(() => vi.clearAllMocks());

describe("JourneyPick", () => {
  it("shows the journey with its step count, blurb and variety, and the 'something else' way out", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1, name: copy.pick_title })).toBeInTheDocument();
    expect(screen.getByText(copy.pick_blurb)).toBeInTheDocument();
    expect(screen.getByText("Moving to Québec")).toBeInTheDocument();
    // The variety line the blurb carries, from the server's own words.
    expect(
      screen.getByText(/Some words differ from your course lessons\. That is on purpose\./),
    ).toBeInTheDocument();
    expect(screen.getByText("6 steps")).toBeInTheDocument();
    expect(screen.getByText("Québec French")).toBeInTheDocument();
    expect(screen.queryByText(/Practised in/)).toBeNull();
    expect(screen.getByText(copy.pick_heading)).toBeInTheDocument();
    expect(screen.getByText(copy.pick_heading_hint)).toBeInTheDocument();
    expect(screen.getByText(copy.pick_badge_fr)).toBeInTheDocument();
    const other = screen.getByRole("link", { name: new RegExp(copy.pick_something_else) });
    expect(other).toHaveAttribute("href", "/rehearse");
    expect(screen.getByText(copy.home_no_advice)).toBeInTheDocument();
    expect(screen.getByText(copy.ai_label)).toBeInTheDocument();
  });

  it("says the first step is free only to a learner KNOWN not to be Pro", () => {
    const { rerender } = setup({ pro: false });
    expect(screen.getByText(copy.pick_free_line)).toBeInTheDocument();
    for (const pro of [true, null]) {
      rerender(<JourneyPick available={[base]} pro={pro} today="2026-12-01" onStart={vi.fn()} />);
      expect(screen.queryByText(copy.pick_free_line)).toBeNull();
    }
  });

  it("opens the date sheet for the template that was picked, held by id", async () => {
    const user = userEvent.setup();
    const { rerender } = setup({ available: [base, spain] });
    await user.click(screen.getByRole("button", { name: /A new job in Spain/ }));
    expect(screen.getByRole("dialog", { name: "A new job in Spain" })).toBeInTheDocument();
    // The list re-sorts underneath the open sheet: it is still the same journey.
    rerender(
      <JourneyPick available={[spain, base]} pro={false} today="2026-12-01" onStart={vi.fn()} />,
    );
    expect(screen.getByRole("dialog", { name: "A new job in Spain" })).toBeInTheDocument();
    expect(screen.getByLabelText("Start date")).toBeInTheDocument();
  });

  it("'Not sure yet' starts that template with no date", async () => {
    const user = userEvent.setup();
    const { onStart } = setup({ available: [base, spain] });
    await user.click(screen.getByRole("button", { name: /A new job in Spain/ }));
    await user.click(screen.getByRole("button", { name: copy.date_not_sure }));
    await user.click(screen.getByRole("button", { name: copy.date_plan_button }));
    expect(onStart).toHaveBeenCalledWith("spain-job", null);
  });

  it("starts with the chosen date, and shows a refusal in the sheet", async () => {
    const user = userEvent.setup();
    const onStart = vi.fn(async () => copy.error_journey_exists as string | null);
    setup({}, onStart);
    await user.click(screen.getByRole("button", { name: /Moving to Québec/ }));
    const sheet = screen.getByRole("dialog");
    fireEvent.change(within(sheet).getByLabelText("Move date"), {
      target: { value: "2027-02-14" },
    });
    expect(within(sheet).getByText("That is 75 days from now")).toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: copy.date_plan_button }));
    expect(onStart).toHaveBeenCalledWith("quebec-move", "2027-02-14");
    await waitFor(() =>
      expect(within(sheet).getByRole("alert")).toHaveTextContent(copy.error_journey_exists),
    );
  });

  it("'Not now' closes the sheet and starts nothing", async () => {
    const user = userEvent.setup();
    const { onStart } = setup();
    await user.click(screen.getByRole("button", { name: /Moving to Québec/ }));
    await user.click(screen.getByRole("button", { name: copy.pick_not_now }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onStart).not.toHaveBeenCalled();
  });

  it("an English journey (en-GB) is the only card: no language tile and no variety line, and its date sheet opens", async () => {
    const user = userEvent.setup();
    const english: JourneyAvailable = {
      ...base,
      id: "job-interview-en",
      title: "Job interview in English",
      blurb: "Practise a job interview in English.",
      steps: 5,
      variety: "en-GB",
      dateLabel: "Interview date",
    };
    const { onStart } = setup({ available: [english] });
    expect(screen.getByText("Job interview in English")).toBeInTheDocument();
    expect(screen.getByText("5 steps")).toBeInTheDocument();
    // An unknown variety says nothing rather than claiming the course lessons differ.
    expect(screen.queryByText(/Some words differ from your course lessons/)).toBeNull();
    expect(screen.queryByText(copy.pick_badge_fr)).toBeNull();
    expect(screen.queryByText(copy.pick_badge_es)).toBeNull();
    expect(screen.queryByText("Québec French")).toBeNull();
    expect(screen.getByText(copy.pick_something_else)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Job interview in English/ }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(onStart).not.toHaveBeenCalled();
  });
});
