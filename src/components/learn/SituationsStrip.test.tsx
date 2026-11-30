// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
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

const { SituationsStrip } = await import("./SituationsStrip");
const { HelpsWithChip } = await import("./HelpsWithChip");

const stateOf = (key: string): JourneyState =>
  parseJourneyState((fixtures as Record<string, unknown>)[key])!;
const clone = (s: JourneyState): JourneyState => JSON.parse(JSON.stringify(s)) as JourneyState;

describe("SituationsStrip", () => {
  it("shows the server's situations (at most three) with their dates, each linking to its own step", () => {
    const s = stateOf("active_dated");
    render(<SituationsStrip course="fr" state={s} />);
    const strip = screen.getByRole("region", { name: copy.strip_title });
    const links = within(strip).getAllByRole("link");
    // "All steps" plus one chip per situation.
    expect(links).toHaveLength(1 + 3);
    for (const sit of s.journey!.situations) {
      const chip = within(strip).getByRole("link", { name: new RegExp(sit.title) });
      expect(chip).toHaveAttribute("href", `/journey?step=${sit.stepKey}`);
    }
    expect(within(strip).getByRole("link", { name: copy.strip_all_steps })).toHaveAttribute(
      "href",
      "/journey",
    );
    expect(within(strip).getByText(/Practise from Thu 17 Dec/)).toBeInTheDocument();
  });

  it("caps at three even if the server sent more", () => {
    const s = clone(stateOf("active_dated"));
    s.journey!.situations.push({
      ...s.journey!.situations[0],
      stepKey: "extra",
      title: "Extra one",
    });
    render(<SituationsStrip course="fr" state={s} />);
    expect(screen.queryByText("Extra one")).not.toBeInTheDocument();
  });

  it("says 'No date yet' for an undated step", () => {
    render(<SituationsStrip course="fr" state={stateOf("not_sure_yet")} />);
    expect(screen.getAllByText(copy.status_no_date).length).toBeGreaterThan(0);
  });

  it("hides when there are no situations", () => {
    const s = clone(stateOf("active_dated"));
    s.journey!.situations = [];
    const { container } = render(<SituationsStrip course="fr" state={s} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("hides when journeys are off for the account, even if a journey exists", () => {
    const s = clone(stateOf("active_dated"));
    s.enabled = false;
    const { container } = render(<SituationsStrip course="fr" state={s} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("hides on an unknown state (a failed or loading read is not 'no situations' and not a guess)", () => {
    const { container } = render(<SituationsStrip course="fr" state={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("hides when there is no journey, and when the journey is in another course", () => {
    const { container } = render(
      <SituationsStrip course="fr" state={stateOf("none_available_only")} />,
    );
    expect(container).toBeEmptyDOMElement();
    const other = render(<SituationsStrip course="es" state={stateOf("active_dated")} />);
    expect(other.container).toBeEmptyDOMElement();
  });

  it("has no lock and no Pro chip while Pro is unknown", () => {
    render(<SituationsStrip course="fr" state={stateOf("pro_null")} />);
    expect(screen.queryByText(copy.chip_pro)).not.toBeInTheDocument();
  });
});

describe("HelpsWithChip", () => {
  const s = stateOf("active_dated");
  const unit = "fra2p19u1"; // listed for two steps in the fixture

  it("renders only for unit ids present in helpsWith, naming every step it helps with", () => {
    render(<HelpsWithChip unitId={unit} course="fr" state={s} />);
    expect(
      screen.getByRole("link", {
        name: copy.unit_helps_with.replace(
          "{step}",
          "First day at work, Small talk with colleagues",
        ),
      }),
    ).toHaveAttribute("href", "/journey?step=firstday");
  });

  it("renders nothing for a unit that is not listed", () => {
    const { container } = render(<HelpsWithChip unitId="not-a-unit" course="fr" state={s} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing when journeys are off, the state is unknown, or the journey is in another course", () => {
    const off = clone(s);
    off.enabled = false;
    expect(
      render(<HelpsWithChip unitId={unit} course="fr" state={off} />).container,
    ).toBeEmptyDOMElement();
    expect(
      render(<HelpsWithChip unitId={unit} course="fr" state={null} />).container,
    ).toBeEmptyDOMElement();
    expect(
      render(<HelpsWithChip unitId={unit} course="es" state={s} />).container,
    ).toBeEmptyDOMElement();
  });
});
