// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import fixtures from "../../../tests/fixtures/journey-api.json";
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

const { HelpsWithChip } = await import("./HelpsWithChip");

const stateOf = (): JourneyState =>
  JSON.parse(
    JSON.stringify(parseJourneyState((fixtures as Record<string, unknown>).active_dated)),
  ) as JourneyState;

describe("HelpsWithChip links by step key", () => {
  it("two steps with the same title: the chip opens the step whose situation lists the unit", () => {
    const s = stateOf();
    const sit = s.journey!.situations[0];
    // A twin step with the same title sorts first; matching on the title would pick it.
    s.journey!.steps.unshift({ ...s.journey!.steps[0], key: "twin", title: sit.title });
    render(<HelpsWithChip unitId={sit.helpsUnits[0]} course="fr" state={s} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", `/journey?step=${sit.stepKey}`);
  });

  it("a unit with no situation (a step further out) opens the journey home, not a guessed step", () => {
    render(<HelpsWithChip unitId="fra1p1u1" course="fr" state={stateOf()} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/journey");
  });
});
