// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixture from "../../../tests/fixtures/rehearsal-api.json";
import copy from "../../../tests/fixtures/journey-copy.json";

/**
 * The Rehearse page with journeys. The live safety first: with the switch off or not yet known the page reads the
 * ordinary list, makes no journey read and looks as before. Then, switch on: journey steps get their own section, never
 * a plain card and never "the first rehearsal"; a plan is opened by id; a gone step goes back to its journey.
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
const jApi = vi.hoisted(() => ({ fetchRehearsalsWithJourneys: vi.fn() }));
const flag = vi.hoisted(() => ({ on: null as boolean | null }));
const proState = vi.hoisted(() => ({ state: "free" as string }));
vi.mock("@/lib/rehearsal-api", () => api);
vi.mock("@/lib/journey-api", () => jApi);
vi.mock("@/lib/use-journeys-flag", () => ({
  useJourneysFlag: () => ({ on: flag.on, userId: flag.on === null ? null : "u1" }),
}));
vi.mock("@/lib/use-pro-status", () => ({ useProStatus: () => ({ state: proState.state }) }));
vi.mock("../WebPaywall", () => ({ WebPaywallSheet: () => <div role="dialog" aria-label="Pro" /> }));
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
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
    Navigate: ({ to, search }: { to: string; search?: Record<string, string> }) => (
      <div data-navigate={to} data-search={JSON.stringify(search ?? {})} />
    ),
  };
});

const { RehearsePage } = await import("./RehearsePage");

type Entry = (typeof fixture.state.actives)[number];
type Fx = typeof fixture.state;
const asEntry = (e: unknown) => e as Entry;
const TODAY = "2026-11-28";
const JID = "00000000-0000-4000-8000-0000000000a1";

const [A, B] = fixture.state.actives.map(asEntry); // ordinary: a dated interview, an undated appointment
const C = asEntry(fixture.stateAtCap.actives[0]);

/** A journey step's active rehearsal: an ordinary-looking entry that carries the journey field. */
const step = (id: string, key: string, position: number, over: object = {}): Entry =>
  asEntry({
    ...A,
    rehearsal: {
      ...A.rehearsal,
      id,
      eventKind: "appointment",
      eventDate: null,
      counterpart: "a clinic receptionist",
      free: false,
      journey: {
        id: JID,
        stepKey: key,
        position,
        total: 6,
        title: "Moving to Québec",
        defaultVoice: null,
      },
      ...over,
    },
    progress: { warmup: "todo", conversation: "todo", hard_moments: "todo" },
    nextStage: "warmup",
  });
const S1 = step("00000000-0000-4000-8000-0000000000b1", "bank", 2);
const S2 = step("00000000-0000-4000-8000-0000000000b2", "counter", 3);
const S3 = step("00000000-0000-4000-8000-0000000000b3", "clinic", 4);

const stateOf = (actives: Entry[], over: Partial<Fx> = {}): Fx =>
  ({
    ...fixture.state,
    actives,
    active: actives[0]?.rehearsal ?? null,
    freeAvailable: false,
    ...over,
  }) as unknown as Fx;

beforeEach(() => {
  vi.clearAllMocks();
  proState.state = "free";
  flag.on = null;
  api.fetchPresets.mockResolvedValue({ ok: true, value: [] });
});

/** The ordinary read answers `plain`; the journey-aware read answers `withJourneys` (default: the same). */
function serve(plain: Fx, withJourneys: Fx = plain) {
  api.fetchRehearsals.mockResolvedValue({ ok: true, value: plain });
  jApi.fetchRehearsalsWithJourneys.mockResolvedValue({ ok: true, value: withJourneys });
}
const mount = (props: { initialId?: string | null; fromStep?: string | null } = {}) =>
  render(<RehearsePage course="fr" today={TODAY} {...props} />);

describe("journeys off or unknown: the page is the ordinary one", () => {
  for (const [name, on] of [
    ["off", false],
    ["not yet known", null],
  ] as const) {
    it(`switch ${name}: the ordinary read only, no journey read, no journey section`, async () => {
      flag.on = on;
      proState.state = "pro";
      serve(stateOf([A, B]), stateOf([A, B, S1, S2]));
      mount();
      await screen.findByRole("heading", { name: "Your rehearsals" });
      expect(api.fetchRehearsals).toHaveBeenCalledWith("fr");
      expect(jApi.fetchRehearsalsWithJourneys).not.toHaveBeenCalled();
      expect(document.querySelector("[data-journey-section]")).toBeNull();
      expect(screen.getAllByRole("button", { name: /stages done$/ })).toHaveLength(2);
      expect(screen.getByText("2 of 3 rehearsals going")).toBeInTheDocument();
    });

    it(`switch ${name}: a link with a step key and a missing plan never redirects and reads no journeys`, async () => {
      flag.on = on;
      serve(stateOf([A, B]));
      mount({ initialId: "00000000-0000-4000-8000-0000000000ff", fromStep: "bank" });
      // Known off: the list. Not yet known: it waits (the switch always settles), and decides nothing meanwhile.
      if (on === null) await screen.findByRole("status");
      else await screen.findByRole("heading", { name: "Your rehearsals" });
      expect(document.querySelector("[data-navigate]")).toBeNull();
      expect(jApi.fetchRehearsalsWithJourneys).not.toHaveBeenCalled();
    });
  }
});

describe("journeys on: their own section, below the learner's own", () => {
  beforeEach(() => {
    flag.on = true;
  });

  it("reads WITH journey rows, and shows the ordinary rehearsals as before", async () => {
    proState.state = "pro";
    serve(stateOf([A, B]), stateOf([A, B, S1, S2]));
    mount();
    await screen.findByRole("heading", { name: "Your rehearsals" });
    await waitFor(() => expect(jApi.fetchRehearsalsWithJourneys).toHaveBeenCalledWith("fr"));
    const section = await waitFor(() => {
      const el = document.querySelector("[data-journey-section]");
      if (!el) throw new Error("no section yet");
      return el as HTMLElement;
    });
    expect(section).toHaveTextContent(copy.rehearse_section);
    // The learner's own cards are outside the section: two of them, none of them a journey step.
    const own = screen
      .getAllByRole("button", { name: /stages done$/ })
      .filter((b) => !section.contains(b));
    expect(own).toHaveLength(2);
    expect(own.map((b) => b.textContent).join(" ")).not.toMatch(/Journey:/);
  });

  it("shows at most two cards, in journey order (not the server's), each tagged, and 'See all steps'", async () => {
    serve(stateOf([A]), stateOf([A, S3, S1, S2]));
    mount();
    const section = await waitFor(() => {
      const el = document.querySelector("[data-journey-section]");
      if (!el) throw new Error("no section yet");
      return el as HTMLElement;
    });
    const cards = within(section).getAllByRole("button", { name: /stages done$/ });
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent("Journey: Moving to Québec · step 2 of 6");
    expect(cards[1]).toHaveTextContent("Journey: Moving to Québec · step 3 of 6");
    expect(section).not.toHaveTextContent("step 4 of 6");
    const all = within(section).getByRole("link", { name: copy.rehearse_see_all });
    expect(all).toHaveAttribute("href", "/journey");
  });

  it("the Pro counter counts ordinary rows only: 3 ordinary + 2 journey is '3 of 3 rehearsals going'", async () => {
    proState.state = "pro";
    serve(stateOf([A, B, C]), stateOf([A, B, C, S1, S2]));
    mount();
    await screen.findByText("3 of 3 rehearsals going");
    await waitFor(() => expect(document.querySelector("[data-journey-section]")).not.toBeNull());
    expect(screen.getByText("3 of 3 rehearsals going")).toBeInTheDocument();
    expect(screen.queryByText("5 of 3 rehearsals going")).toBeNull();
  });

  it("a free learner with only a journey step sees no change at 'Add a rehearsal': no gate", async () => {
    serve(stateOf([], { freeAvailable: true }), stateOf([S1], { freeAvailable: true }));
    const user = userEvent.setup();
    mount();
    const add = await screen.findByRole("button", { name: /Add a rehearsal/ });
    await user.click(add);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "‹ Your rehearsals" })).toBeInTheDocument();
  });

  it("a Pro learner at the cap with journey steps going still gets the ordinary cap sheet, not a journey one", async () => {
    proState.state = "pro";
    serve(stateOf([A, B, C]), stateOf([A, B, C, S1]));
    const user = userEvent.setup();
    mount();
    const add = await screen.findByRole("button", { name: "Add a rehearsal, 3 of 3 in use" });
    await user.click(add);
    expect(screen.getByRole("dialog", { name: "You have 3 rehearsals going" })).toBeInTheDocument();
  });
});

describe("journeys on: a plan is opened by its own id, never 'the first active'", () => {
  beforeEach(() => {
    flag.on = true;
  });

  it("opens the journey step by id even when an ordinary rehearsal sorts first; the banner is THAT step's", async () => {
    serve(stateOf([A, B, S2, S1]));
    mount({ initialId: S2.rehearsal.id, fromStep: "counter" });
    const banner = await waitFor(() => {
      const el = document.querySelector("[data-journey-banner]");
      if (!el) throw new Error("no banner yet");
      return el as HTMLElement;
    });
    expect(banner).toHaveTextContent("Moving to Québec · step 3 of 6");
    expect(within(banner).getByRole("link", { name: copy.banner_back })).toHaveAttribute(
      "href",
      "/journey?step=counter",
    );
    // The plan is the step's (an appointment with a clinic receptionist), not the first active's (the interview).
    expect(screen.getByRole("heading", { name: "Appointment" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Job interview" })).toBeNull();
    expect(screen.getByText(/a clinic receptionist/)).toBeInTheDocument();
    // No list back-link on a journey plan: its way back is the banner.
    expect(screen.queryByRole("button", { name: "‹ Your rehearsals" })).toBeNull();
  });

  it("a step whose rehearsal is gone goes back to its journey (that step), never to another rehearsal", async () => {
    serve(stateOf([A, B, S1]));
    mount({ initialId: "00000000-0000-4000-8000-0000000000ff", fromStep: "counter" });
    const nav = await waitFor(() => {
      const el = document.querySelector("[data-navigate]");
      if (!el) throw new Error("no redirect yet");
      return el as HTMLElement;
    });
    expect(nav).toHaveAttribute("data-navigate", "/journey");
    expect(nav).toHaveAttribute("data-search", JSON.stringify({ step: "counter" }));
    expect(screen.queryByRole("heading", { name: "Job interview" })).toBeNull();
  });

  it("a missing ordinary plan (no step key in the link) is the list, as before", async () => {
    serve(stateOf([A, B, S1]));
    mount({ initialId: "00000000-0000-4000-8000-0000000000ff" });
    await screen.findByRole("heading", { name: "Your rehearsals" });
    await waitFor(() => expect(jApi.fetchRehearsalsWithJourneys).toHaveBeenCalled());
    expect(document.querySelector("[data-navigate]")).toBeNull();
  });

  it("waits for the journey-aware read before calling a step's plan gone (the plain read never has it)", async () => {
    let finish: (v: unknown) => void = () => {};
    api.fetchRehearsals.mockResolvedValue({ ok: true, value: stateOf([A]) });
    jApi.fetchRehearsalsWithJourneys.mockReturnValue(
      new Promise((r) => {
        finish = r;
      }),
    );
    mount({ initialId: S2.rehearsal.id, fromStep: "counter" });
    await screen.findByRole("status");
    expect(document.querySelector("[data-navigate]")).toBeNull();
    finish({ ok: true, value: stateOf([A, S2]) });
    await waitFor(() => expect(document.querySelector("[data-journey-banner]")).not.toBeNull());
    expect(document.querySelector("[data-navigate]")).toBeNull();
  });

  it("deleting a journey step's rehearsal goes back to its journey, not to the list", async () => {
    api.deleteRehearsal.mockResolvedValue({ ok: true, value: { ok: true } });
    serve(stateOf([A, S2]));
    const user = userEvent.setup();
    mount({ initialId: S2.rehearsal.id, fromStep: "counter" });
    await user.click(await screen.findByRole("button", { name: "Delete this rehearsal" }));
    expect(await screen.findByText(copy.step_delete_confirm)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Yes, delete it" }));
    const nav = await waitFor(() => {
      const el = document.querySelector("[data-navigate]");
      if (!el) throw new Error("no redirect yet");
      return el as HTMLElement;
    });
    expect(nav).toHaveAttribute("data-search", JSON.stringify({ step: "counter" }));
  });

  it("an ordinary plan opens as before, with its list back-link and no banner", async () => {
    serve(stateOf([A, B, S1]));
    mount({ initialId: A.rehearsal.id });
    expect(await screen.findByRole("heading", { name: "Job interview" })).toBeInTheDocument();
    expect(document.querySelector("[data-journey-banner]")).toBeNull();
    expect(screen.getByRole("button", { name: "‹ Your rehearsals" })).toBeInTheDocument();
  });
});

describe("journeys on, then the switch is read late", () => {
  it("reads again with journey rows in place once the switch says yes (no 'Loading' in between)", async () => {
    flag.on = null;
    serve(stateOf([A]), stateOf([A, S1]));
    const view = mount();
    await screen.findByRole("heading", { name: "Your rehearsals" });
    expect(document.querySelector("[data-journey-section]")).toBeNull();
    flag.on = true;
    view.rerender(<RehearsePage course="fr" today={TODAY} />);
    await waitFor(() => expect(document.querySelector("[data-journey-section]")).not.toBeNull());
    expect(jApi.fetchRehearsalsWithJourneys).toHaveBeenCalledTimes(1);
  });
});

describe("a journey step's plan: the date and the unfinished moves", () => {
  beforeEach(() => {
    flag.on = true;
  });

  it("an overdue journey step's 'How did it go?' has no 'moved' option (the date is the journey's)", async () => {
    const overdue = step("00000000-0000-4000-8000-0000000000b9", "bank", 2, {
      eventDate: "2026-11-20",
    });
    serve(stateOf([overdue]));
    mount({ initialId: overdue.rehearsal.id, fromStep: "bank" });
    expect(await screen.findByText(/One tap is enough/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /moved/ })).toBeNull();
  });
});
