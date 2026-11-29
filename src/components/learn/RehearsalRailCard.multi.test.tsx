// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import fixture from "../../../tests/fixtures/rehearsal-api.json";

/**
 * Several rehearsals on Learn (3A): the rail card shows the NEAREST event (the server's first), says "N going" when
 * there are more, and always opens the nearest plan. One behaviour, no hidden gesture.
 */
const api = vi.hoisted(() => ({ fetchRehearsals: vi.fn() }));
vi.mock("@/lib/rehearsal-api", () => api);
vi.mock("@/lib/use-pro-status", () => ({ useProStatus: () => ({ state: "pro" }) }));
vi.mock("../WebPaywall", () => ({ WebPaywallSheet: () => <div role="dialog" aria-label="Pro" /> }));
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

const { RehearsalRailCard } = await import("./RehearsalRailCard");
const { _resetAppConfigCache } = await import("@/lib/use-rehearsal-entry");

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  _resetAppConfigCache();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ features: { rehearsals: true } }))),
  );
});

const [first, second] = fixture.state.actives;
const third = fixture.stateAtCap.actives[0] as unknown as (typeof fixture.state.actives)[number];
const stateOf = (actives: typeof fixture.state.actives) => ({
  ...fixture.state,
  actives,
  active: actives[0]?.rehearsal ?? null,
});

describe("RehearsalRailCard with several rehearsals", () => {
  it("1 active: no chip, and the link opens that rehearsal's plan", async () => {
    api.fetchRehearsals.mockResolvedValue({ ok: true, value: stateOf([first]) });
    render(<RehearsalRailCard course="en" />);
    const link = await screen.findByRole("link", { name: "Rehearsal: Job interview · Tue 1 Dec" });
    expect(link).toHaveAttribute("href", `/rehearse?id=${first.rehearsal.id}`);
    expect(screen.queryByText(/going/)).toBeNull();
  });

  it("2 active: names the nearest, carries '2 going' in the accessible name and the chip", async () => {
    api.fetchRehearsals.mockResolvedValue({ ok: true, value: stateOf([first, second]) });
    render(<RehearsalRailCard course="en" />);
    const link = await screen.findByRole("link", {
      name: "Rehearsal: Job interview · Tue 1 Dec, 2 going",
    });
    expect(link).toHaveTextContent("2 going");
    expect(link).toHaveAttribute("href", `/rehearse?id=${first.rehearsal.id}`);
  });

  it("3 active: '3 going'", async () => {
    api.fetchRehearsals.mockResolvedValue({
      ok: true,
      value: stateOf([first, second, third]),
    });
    render(<RehearsalRailCard course="en" />);
    expect(await screen.findByRole("link", { name: /, 3 going$/ })).toHaveTextContent("3 going");
  });

  it("the nearest is whichever the server sent first: it is never re-sorted", async () => {
    api.fetchRehearsals.mockResolvedValue({ ok: true, value: stateOf([second, first]) });
    render(<RehearsalRailCard course="en" />);
    const link = await screen.findByRole("link", { name: /^Rehearsal: Appointment/ });
    expect(link).toHaveAttribute("href", `/rehearse?id=${second.rehearsal.id}`);
  });
});
