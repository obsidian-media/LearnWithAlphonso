// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixture from "../../../tests/fixtures/rehearsal-api.json";

/**
 * The Rehearse home (1A) and the gates in front of "Add a rehearsal" (2A, 4A), one test per state the design names:
 * 0, 1, 2 and 3 active; Pro, free and lapsed. The list is the server's order, shown as given.
 */
const api = vi.hoisted(() => ({
  fetchRehearsals: vi.fn(),
  fetchPresets: vi.fn(),
  createRehearsalFromPreset: vi.fn(),
  createRehearsal: vi.fn(),
  adjustRehearsal: vi.fn(),
  deleteRehearsal: vi.fn(),
  rehearsalOutcome: vi.fn(),
  cancelRehearsal: vi.fn(),
}));
const proState = vi.hoisted(() => ({ state: "free" as string }));
vi.mock("@/lib/rehearsal-api", () => api);
vi.mock("@/lib/use-pro-status", () => ({ useProStatus: () => ({ state: proState.state }) }));
vi.mock("../WebPaywall", () => ({ WebPaywallSheet: () => <div role="dialog" aria-label="Pro" /> }));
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

import { presetSummaries } from "@/lib/rehearsal-presets";

const { RehearsePage } = await import("./RehearsePage");

type Entry = (typeof fixture.state.actives)[number];
/** The fixture gives each entry its own literal types (a null date here, a string there); the page only needs the shape. */
const asEntry = (e: unknown) => e as Entry;
type Fx = typeof fixture.state;
const TODAY = "2026-11-28";

/** A state holding exactly these entries, with `active` and its mirrors following the first (as the server does). */
const withActives = (actives: Entry[], over: Partial<Fx> = {}): Fx =>
  ({
    ...fixture.state,
    actives,
    active: actives[0]?.rehearsal ?? null,
    freeAvailable: false,
    ...over,
  }) as unknown as Fx;
const free = (e: Entry, isFree: boolean): Entry =>
  asEntry({ ...e, rehearsal: { ...e.rehearsal, free: isFree } });

const [A, B] = fixture.state.actives.map(asEntry); // dated Tue 1 Dec (interview), then undated (appointment)
const C = asEntry(fixture.stateAtCap.actives[0]); // a third, for the cap
const one = withActives([A]);
const two = withActives([A, B]);
const three = withActives([A, B, C]);

beforeEach(() => {
  vi.clearAllMocks();
  proState.state = "free";
  api.fetchPresets.mockResolvedValue({ ok: true, value: [] });
});

const show = async (state: unknown, today = TODAY) => {
  api.fetchRehearsals.mockResolvedValue({ ok: true, value: state });
  const user = userEvent.setup();
  render(<RehearsePage course="en" today={today} />);
  await screen.findByRole("heading", { name: "Your rehearsals" });
  return user;
};

describe("the list: how many are going", () => {
  it("0 active, free one unused: no list, the intake (today's behaviour)", async () => {
    api.fetchRehearsals.mockResolvedValue({ ok: true, value: fixture.stateEmpty });
    render(<RehearsePage course="en" today={TODAY} />);
    expect(await screen.findByRole("form", { name: "Plan a rehearsal" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Your rehearsals" })).toBeNull();
  });

  it("1 active: still the list, one card and the Add row (one consistent screen)", async () => {
    proState.state = "pro";
    await show(one);
    expect(screen.getAllByRole("button", { name: /stages done$/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Add a rehearsal/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Next:/ })).toBeNull(); // not the plan
  });

  it("2 active: a card each, in the order the server gave (never re-sorted)", async () => {
    proState.state = "pro";
    await show(two);
    const names = screen
      .getAllByRole("button", { name: /stages done$/ })
      .map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual([
      "Job interview, Tue 1 Dec · 3 days to go, 1 of 3 stages done",
      "Appointment, No date yet, 0 of 3 stages done",
    ]);
  });

  it("shows exactly the order given, even one a sort would change", async () => {
    proState.state = "pro";
    await show(withActives([B, A]));
    const names = screen
      .getAllByRole("button", { name: /stages done$/ })
      .map((b) => b.getAttribute("aria-label"));
    expect(names[0]).toMatch(/^Appointment, No date yet/);
    expect(names[1]).toMatch(/^Job interview/);
  });

  it("3 active: three cards", async () => {
    proState.state = "pro";
    await show(three);
    expect(screen.getAllByRole("button", { name: /stages done$/ })).toHaveLength(3);
  });

  it("a card opens that rehearsal's plan, and the way back is the list", async () => {
    proState.state = "pro";
    const user = await show(two);
    await user.click(screen.getByRole("button", { name: /^Appointment, No date yet/ }));
    expect(screen.getByRole("heading", { name: "Appointment" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next: Warm-up" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "‹ Your rehearsals" }));
    expect(screen.getByRole("heading", { name: "Your rehearsals" })).toBeInTheDocument();
  });

  it("the plan shown is the one tapped: each card carries its own progress", async () => {
    proState.state = "pro";
    const user = await show(two);
    await user.click(screen.getByRole("button", { name: /^Job interview/ }));
    expect(screen.getByRole("button", { name: "Next: The real conversation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Repeat Warm-up" })).toBeInTheDocument();
  });

  it("initialId opens that rehearsal's plan straight away (a link from Today or Learn)", async () => {
    proState.state = "pro";
    api.fetchRehearsals.mockResolvedValue({ ok: true, value: two });
    render(<RehearsePage course="en" today={TODAY} initialId={B.rehearsal.id} />);
    expect(await screen.findByRole("heading", { name: "Appointment" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Your rehearsals" })).toBeNull();
  });

  it("an initialId that is no longer active falls back to the list", async () => {
    proState.state = "pro";
    api.fetchRehearsals.mockResolvedValue({ ok: true, value: two });
    render(
      <RehearsePage course="en" today={TODAY} initialId="99999999-9999-4999-8999-999999999999" />,
    );
    expect(await screen.findByRole("heading", { name: "Your rehearsals" })).toBeInTheDocument();
  });

  it("a card carries its stage dots as text, not only as colour", async () => {
    proState.state = "pro";
    await show(two);
    const card = screen.getByRole("button", { name: /^Job interview/ });
    expect(card).toHaveAccessibleName(
      "Job interview, Tue 1 Dec · 3 days to go, 1 of 3 stages done",
    );
    expect(card.querySelectorAll("[aria-hidden='true'] > span")).toHaveLength(3);
  });

  it("an overdue rehearsal says so and has its own 'How did it go?' button", async () => {
    proState.state = "pro";
    const user = await show(two, "2026-12-03");
    const how = screen.getByRole("button", { name: "How did it go? Job interview" });
    await user.click(how);
    expect(await screen.findByRole("heading", { name: "How did it go?" })).toBeInTheDocument();
  });

  it("a rehearsal that is not overdue has no 'How did it go?' button", async () => {
    proState.state = "pro";
    await show(two);
    expect(screen.queryByRole("button", { name: /^How did it go\?/ })).toBeNull();
  });
});

describe("the list: Past", () => {
  it("lists finished rehearsals with their outcome chip, and says they never use a slot", async () => {
    proState.state = "pro";
    await show(withActives([A], { history: fixture.state.history } as Partial<Fx>));
    const past = screen.getByRole("region", { name: "Past rehearsals" });
    expect(within(past).getByText("Went well")).toBeInTheDocument();
    expect(within(past).getByText(/never use up a slot/)).toBeInTheDocument();
  });

  it("shows the latest three and 'Show all' for the rest", async () => {
    proState.state = "pro";
    const h = fixture.state.history[0];
    const many = [1, 2, 3, 4, 5].map((n) => ({
      ...h,
      id: `00000000-0000-4000-8000-00000000000${n}`,
    }));
    const user = await show(withActives([A], { history: many } as unknown as Partial<Fx>));
    const past = screen.getByRole("region", { name: "Past rehearsals" });
    expect(within(past).getAllByRole("listitem")).toHaveLength(3);
    await user.click(screen.getByRole("button", { name: "Show all 5" }));
    expect(within(past).getAllByRole("listitem")).toHaveLength(5);
  });

  it("no Past section when nothing has finished", async () => {
    proState.state = "pro";
    await show(withActives([A], { history: [] } as unknown as Partial<Fx>));
    expect(screen.queryByRole("region", { name: "Past rehearsals" })).toBeNull();
  });
});

describe("Pro", () => {
  it("shows the counter from the server's number, and no banner", async () => {
    proState.state = "pro";
    await show(two);
    expect(screen.getByText("2 of 3 rehearsals going")).toBeInTheDocument();
    expect(screen.queryByText(/Your Pro ended/)).toBeNull();
  });

  it("the counter uses maxActivePro, not a literal 3", async () => {
    proState.state = "pro";
    await show({ ...two, maxActivePro: 5 });
    expect(screen.getByText("2 of 5 rehearsals going")).toBeInTheDocument();
  });

  it("below the cap, Add opens the quick-start picker, not a sheet", async () => {
    proState.state = "pro";
    api.fetchPresets.mockResolvedValue({ ok: true, value: presetSummaries("en") });
    const user = await show(two);
    await user.click(screen.getByRole("button", { name: /Add a rehearsal/ }));
    expect(screen.getByRole("region", { name: "Choose a rehearsal" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    // And the way back to the list.
    await user.click(screen.getByRole("button", { name: "‹ Your rehearsals" }));
    expect(screen.getByRole("heading", { name: "Your rehearsals" })).toBeInTheDocument();
  });

  it("at the cap the Add row stays, reads '3 of 3 in use' and opens the cap sheet (never the free one)", async () => {
    proState.state = "pro";
    const user = await show(three);
    const add = screen.getByRole("button", { name: "Add a rehearsal, 3 of 3 in use" });
    await user.click(add);
    const sheet = screen.getByRole("dialog", { name: "You have 3 rehearsals going" });
    expect(sheet).toHaveTextContent(/Finish one, or tap "How did it go\?"/);
    expect(sheet).not.toHaveTextContent(/free rehearsal/i);
    expect(within(sheet).queryByRole("button", { name: "See Pro" })).toBeNull();
    await user.click(within(sheet).getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the cap is the server's number: 2 of 2 opens the cap sheet worded with 2", async () => {
    proState.state = "pro";
    const user = await show({ ...two, maxActivePro: 2 });
    await user.click(screen.getByRole("button", { name: "Add a rehearsal, 2 of 2 in use" }));
    expect(screen.getByRole("dialog", { name: "You have 2 rehearsals going" })).toBeInTheDocument();
  });

  it("a server 409 limit_reached (a stale count) ends at the cap sheet from the answer", async () => {
    proState.state = "pro";
    api.fetchPresets.mockResolvedValue({ ok: true, value: presetSummaries("en") });
    api.createRehearsalFromPreset.mockResolvedValue({ ok: false, error: "limit_reached" });
    const user = await show(two);
    await user.click(screen.getByRole("button", { name: /Add a rehearsal/ }));
    await user.click(screen.getByRole("button", { name: "Job interview" }));
    await user.click(screen.getByRole("button", { name: "Start now" }));
    expect(
      await screen.findByRole("dialog", { name: "You have 3 rehearsals going" }),
    ).toBeInTheDocument();
  });
});

describe("free", () => {
  const mine = (...e: Entry[]) => withActives(e.map((x) => free(x, true)));

  it("shows no counter and no banner", async () => {
    await show(mine(A));
    expect(screen.queryByText(/rehearsals going/)).toBeNull();
    expect(screen.queryByText(/Your Pro ended/)).toBeNull();
  });

  it("with their free rehearsal going, Add opens the free sheet, never the cap sheet", async () => {
    const user = await show(mine(A));
    await user.click(screen.getByRole("button", { name: /Add a rehearsal/ }));
    const sheet = screen.getByRole("dialog", { name: "Your free rehearsal is in use" });
    expect(sheet).toHaveTextContent(/You have one free rehearsal/);
    expect(within(sheet).getByText("Several rehearsals at once")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: /rehearsals going/ })).toBeNull();
    // See Pro opens the existing paywall; Not now closes.
    await user.click(within(sheet).getByRole("button", { name: "See Pro" }));
    expect(screen.getByRole("dialog", { name: "Pro" })).toBeInTheDocument();
  });

  it("the Add row never reads '1 of 1 in use': free learners see no cap number", async () => {
    await show(mine(A));
    expect(screen.getByRole("button", { name: "+ Add a rehearsal" })).toBeInTheDocument();
    expect(screen.queryByText(/in use$/)).toBeNull();
  });

  it("a lost race for the free one (409 limit_reached, limit 1) reads 'already have one', not a Pro cap", async () => {
    // rehearsal-api maps a limit of 1 to active_exists; the page then shows that message and no cap sheet.
    api.fetchPresets.mockResolvedValue({ ok: true, value: presetSummaries("en") });
    api.fetchRehearsals.mockResolvedValue({
      ok: true,
      value: { ...fixture.stateEmpty, freeAvailable: true },
    });
    api.createRehearsalFromPreset.mockResolvedValue({ ok: false, error: "active_exists" });
    const user = userEvent.setup();
    render(<RehearsePage course="en" today={TODAY} />);
    await user.click(await screen.findByRole("button", { name: "Job interview" }));
    await user.click(screen.getByRole("button", { name: "Start now" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/already have a rehearsal going/);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("free one spent and nothing going: finished rehearsals and the original Pro sheet", async () => {
    api.fetchRehearsals.mockResolvedValue({
      ok: true,
      value: { ...fixture.stateEmpty, freeAvailable: false, history: fixture.state.history },
    });
    render(<RehearsePage course="en" today={TODAY} />);
    expect(
      await screen.findByRole("dialog", { name: "Rehearsals are part of Pro" }),
    ).toBeInTheDocument();
  });
});

describe("lapsed Pro (4A)", () => {
  const lapsed = withActives([free(A, false), free(B, false), free(C, false)]);

  it("every card is shown as normal, with the banner and a Get Pro back path", async () => {
    await show(lapsed);
    expect(screen.getAllByRole("button", { name: /stages done$/ })).toHaveLength(3);
    expect(
      screen.getByText("Your Pro ended. Your rehearsals keep going. You can't add new ones."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/rehearsals going$/)).toBeNull(); // no counter without Pro
  });

  it("each card still opens its plan (nothing is taken away)", async () => {
    const user = await show(lapsed);
    await user.click(screen.getByRole("button", { name: /^Appointment/ }));
    expect(screen.getByRole("button", { name: "Next: Warm-up" })).toBeEnabled();
  });

  it("Add opens the pro_needed sheet, not the cap sheet and not the free one", async () => {
    const user = await show(lapsed);
    await user.click(screen.getByRole("button", { name: /Add a rehearsal/ }));
    const sheet = screen.getByRole("dialog", { name: "Rehearse every event that matters" });
    expect(sheet).toHaveTextContent(/Your Pro ended/);
    expect(sheet).toHaveTextContent("Pro keeps up to 3 rehearsals going at once");
    expect(sheet).not.toHaveTextContent(/free rehearsal is in use/);
    expect(within(sheet).getByRole("button", { name: "See Pro" })).toBeInTheDocument();
  });

  it("a server 402 pro_needed (a stale 'Pro') ends at the same sheet", async () => {
    proState.state = "pro"; // the phone thinks Pro; the server knows better
    api.fetchPresets.mockResolvedValue({ ok: true, value: presetSummaries("en") });
    api.createRehearsalFromPreset.mockResolvedValue({ ok: false, error: "pro_needed" });
    const user = await show(two);
    await user.click(screen.getByRole("button", { name: /Add a rehearsal/ }));
    await user.click(screen.getByRole("button", { name: "Job interview" }));
    await user.click(screen.getByRole("button", { name: "Start now" }));
    await waitFor(() =>
      expect(
        screen.getByRole("dialog", { name: "Rehearse every event that matters" }),
      ).toBeInTheDocument(),
    );
  });

  it("a free learner whose own free rehearsal is going is not shown the lapse banner", async () => {
    await show(withActives([free(A, true)]));
    expect(screen.queryByText(/Your Pro ended/)).toBeNull();
  });
});

describe("loading and unreadable Pro status", () => {
  it("while Pro is still loading, Add opens the add flow and the server decides", async () => {
    proState.state = "loading";
    api.fetchPresets.mockResolvedValue({ ok: true, value: presetSummaries("en") });
    const user = await show(two);
    await user.click(screen.getByRole("button", { name: /Add a rehearsal/ }));
    expect(screen.getByRole("region", { name: "Choose a rehearsal" })).toBeInTheDocument();
  });
});
