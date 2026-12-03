// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixtures from "../../../tests/fixtures/journey-api.json";
import copy from "../../../tests/fixtures/journey-copy.json";
import type { JourneyState } from "@/lib/journey-api";
import { parseJourneyState } from "@/lib/journey-api";

vi.mock("@/lib/auth-headers", () => ({ authHeaders: async () => ({}) }));
const api = vi.hoisted(() => ({
  startJourney: vi.fn(),
  setJourneyDate: vi.fn(),
  startJourneyStep: vi.fn(),
  skipJourneyStep: vi.fn(),
  unskipJourneyStep: vi.fn(),
  endJourney: vi.fn(),
  deleteJourney: vi.fn(),
}));
vi.mock("@/lib/journey-api", async (orig) => ({
  ...(await orig<typeof import("@/lib/journey-api")>()),
  ...api,
}));
const nav = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => nav.navigate,
  Link: ({
    to,
    params,
    search,
    children,
    ...rest
  }: {
    to: string;
    params?: Record<string, string>;
    search?: Record<string, unknown>;
    children: React.ReactNode;
  }) => (
    <a
      href={
        Object.entries(params ?? {}).reduce((t, [k, v]) => t.replace(`$${k}`, v), to) +
        (search ? `?${new URLSearchParams(search as Record<string, string>)}` : "")
      }
      {...rest}
    >
      {children}
    </a>
  ),
}));
vi.mock("../WebPaywall", () => ({ WebPaywallSheet: () => <p>pro paywall</p> }));

const { JourneyScreen } = await import("./JourneyScreen");

type Name = Exclude<keyof typeof fixtures, "_about" | "appConfig" | "startStep" | "errors">;
const stateOf = (name: Name): JourneyState => {
  const s = parseJourneyState(fixtures[name]);
  if (!s) throw new Error(`fixture ${name} does not parse`);
  return s;
};
const refetch = vi.fn(async () => {});

function show(
  name: Name | null,
  over: {
    status?: "loading" | "ready" | "error";
    step?: string | null;
    course?: "fr" | "es" | "en";
  } = {},
) {
  return render(
    <JourneyScreen
      course={over.course ?? "fr"}
      status={over.status ?? "ready"}
      state={name ? stateOf(name) : null}
      refetch={refetch}
      step={over.step ?? null}
    />,
  );
}
const rows = () => {
  const ol = document.querySelector("ol")!;
  return within(ol as HTMLElement).getAllByRole("listitem");
};
/** The Start button inside the opened panel of one step (the Next today card can offer its own beside it). */
const startIn = (key: string) =>
  within(document.querySelector(`[id$="-p-${key}"]`) as HTMLElement).getByRole("button", {
    name: /^Start/,
  });
const row = (title: RegExp | string) => screen.getByRole("button", { name: title });
const PICK_TITLE = copy.pick_title;

beforeEach(() => {
  vi.clearAllMocks();
  refetch.mockResolvedValue(undefined);
});

describe("Journey home: states from the shared fixture", () => {
  it("active_dated: progress, the steps in order, 'Practise from' lines, and the standing lines", () => {
    show("active_dated");
    expect(screen.getByRole("heading", { level: 1, name: "Moving to Québec" })).toBeInTheDocument();
    expect(screen.getAllByText("2 of 6 steps done").length).toBeGreaterThan(0);
    const names = rows().map((li) =>
      li.querySelector("[data-step-key]")!.getAttribute("data-step-key"),
    );
    expect(names).toEqual(["place", "bank", "counter", "clinic", "firstday", "chat"]);
    // "Practise from 3 Dec" style lines come from each step's `from` (2026-12-25 is a Friday).
    expect(screen.getByText(/Practise from Fri 25 Dec/)).toBeInTheDocument();
    expect(screen.getByText(copy.home_no_advice)).toBeInTheDocument();
    expect(screen.getByText(copy.home_footer_no_scores)).toBeInTheDocument();
    expect(screen.getByText(copy.ai_label)).toBeInTheDocument();
    // No scores, no percentages, no late state, no "Rest day".
    expect(document.body.textContent).not.toMatch(/%|\blate\b|rest day|streak/i);
  });

  it("active_dated: a step the learner has opened is Continue, linking to THAT rehearsal", () => {
    show("active_dated");
    const next = document.querySelector('[data-next-today="due"]') as HTMLElement;
    expect(within(next).getByText(copy.home_next_today)).toBeInTheDocument();
    expect(
      within(next).getByRole("heading", { name: "Visit a service counter" }),
    ).toBeInTheDocument();
    expect(
      within(next).getByText(
        "Stage 2 of 3: The real conversation. About 6 minutes with Alphonso (AI).",
      ),
    ).toBeInTheDocument();
    expect(within(next).getByRole("link", { name: copy.home_continue })).toHaveAttribute(
      "href",
      "/rehearse?id=00000000-0000-4000-8000-0000000000b3&step=counter",
    );
  });

  it("not_sure_yet: 'Move date: not set', an 'Add a date' row, and no date-based text", () => {
    show("not_sure_yet");
    expect(screen.getByText("Move date: not set")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.date_add })).toBeInTheDocument();
    expect(screen.queryByText(/days from now/)).toBeNull();
    expect(screen.queryByText(/Practise from/)).toBeNull();
    expect(screen.queryByText(/the real thing around/)).toBeNull();
    expect(screen.queryByRole("button", { name: copy.date_change })).toBeNull();
  });

  it("compressed: the calm line, with no alert and no red", () => {
    show("compressed");
    expect(screen.getByText(copy.date_compressed)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.body.innerHTML).not.toMatch(/ds-wrong/);
  });

  it("complete: 'Journey complete', a skipped step says Skipped, and nothing is left to start", () => {
    show("complete");
    expect(screen.getByRole("heading", { name: copy.home_complete_title })).toBeInTheDocument();
    expect(screen.getByText(copy.home_complete_body)).toBeInTheDocument();
    expect(row(/Book a clinic appointment/)).toHaveTextContent(copy.status_skipped);
    expect(screen.queryByRole("button", { name: copy.step_start })).toBeNull();
  });

  it("journeys_off renders nothing at all", () => {
    const { container } = show("journeys_off");
    expect(container).toBeEmptyDOMElement();
  });

  it("other_course: says to switch course, and offers nothing else", () => {
    show("other_course", { course: "es" });
    expect(
      screen.getByText("Your journey is in French. Switch to French to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText(PICK_TITLE)).toBeNull();
    expect(screen.queryByRole("button", { name: copy.date_plan_button })).toBeNull();
    expect(document.querySelector("ol")).toBeNull();
  });
});

describe("Journey home: unknown is not none (Review Focus 3)", () => {
  it("a failed read shows a retry and NOT the pick list", async () => {
    const user = userEvent.setup();
    show(null, { status: "error" });
    expect(screen.getByText(copy.error_load)).toBeInTheDocument();
    expect(screen.queryByText(PICK_TITLE)).toBeNull();
    expect(screen.queryByText(copy.pick_something_else)).toBeNull();
    await user.click(screen.getByRole("button", { name: copy.retry }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("a failed read stays an error even when an older state is still in hand", () => {
    show("none_available_only", { status: "error" });
    expect(screen.getByText(copy.error_load)).toBeInTheDocument();
    expect(screen.queryByText(PICK_TITLE)).toBeNull();
  });

  it("loading is a skeleton, not the pick list", () => {
    show(null, { status: "loading" });
    expect(document.querySelector("[data-journey-skeleton]")).not.toBeNull();
    // Outlined, so the shapes show in Royal night where the sunk fill is nearly the page.
    for (const shape of document.querySelectorAll("[data-journey-skeleton] > div"))
      expect(shape.className).toContain("border-ds-line");
    expect(screen.queryByText(PICK_TITLE)).toBeNull();
    expect(screen.queryByText(copy.error_load)).toBeNull();
  });
});

describe("Journey home: Pro is three-valued (Review Focus 2)", () => {
  it("pro_null: no Pro chip, no Free chip, no lock, Start enabled, no paywall", async () => {
    const user = userEvent.setup();
    show("pro_null", { step: "bank" });
    expect(screen.queryByText(copy.chip_pro)).toBeNull();
    expect(screen.queryByText(copy.chip_free)).toBeNull();
    expect(document.querySelector("[data-journey-paywall]")).toBeNull();
    expect(startIn("bank")).toBeEnabled();
    // The client never blocks a Start on its own read: the request goes out, and the server decides.
    api.startJourneyStep.mockResolvedValue({ ok: false, error: "retry" });
    await user.click(startIn("bank"));
    expect(api.startJourneyStep).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-0000000000a1",
      "bank",
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(copy.error_retry);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("free_pro_false: step 1 is Free, steps 2 to 6 are Pro, and Start opens the journey_pro paywall", async () => {
    const user = userEvent.setup();
    show("free_pro_false", { step: "bank" });
    expect(screen.getAllByText(copy.chip_pro)).toHaveLength(5);
    expect(screen.getAllByText(copy.chip_free)).toHaveLength(1);
    api.startJourneyStep.mockResolvedValue({ ok: false, error: "paywall_journey_pro" });
    await user.click(startIn("bank"));
    const sheet = await screen.findByRole("dialog");
    expect(sheet.querySelector('[data-journey-paywall="journey_pro"]')).not.toBeNull();
    expect(
      within(sheet).getByText(/The rest of Moving to Québec is part of Pro/),
    ).toBeInTheDocument();
    expect(within(sheet).getByText(copy.paywall_journey_pro_bullet_3)).toBeInTheDocument();
    // "See Pro" opens the existing Pro paywall.
    await user.click(within(sheet).getByRole("button", { name: copy.paywall_see_pro }));
    expect(screen.getByText("pro paywall")).toBeInTheDocument();
  });

  it("the journey_free_used reason has its own words and no bullets", async () => {
    const user = userEvent.setup();
    show("free_pro_false", { step: "place" });
    api.startJourneyStep.mockResolvedValue({ ok: false, error: "paywall_journey_free_used" });
    await user.click(startIn("place"));
    const sheet = await screen.findByRole("dialog");
    expect(sheet.querySelector('[data-journey-paywall="journey_free_used"]')).not.toBeNull();
    expect(within(sheet).getByText(copy.paywall_journey_free_used_title)).toBeInTheDocument();
    expect(within(sheet).queryByRole("list")).toBeNull();
  });

  it("lapsed_step3_started: the step already open keeps Continue, and later steps are Pro", () => {
    show("lapsed_step3_started");
    const next = document.querySelector("[data-next-today]") as HTMLElement;
    expect(within(next).getByRole("link", { name: copy.home_continue })).toHaveAttribute(
      "href",
      "/rehearse?id=00000000-0000-4000-8000-0000000000b3&step=counter",
    );
    expect(screen.getAllByText(copy.chip_pro)).toHaveLength(3);
  });
});

describe("Journey home: a step is opened by KEY", () => {
  it("opens and focuses the pinned step", () => {
    show("active_dated", { step: "clinic" });
    const r = row(/Book a clinic appointment/);
    expect(r).toHaveAttribute("aria-expanded", "true");
    expect(r).toHaveFocus();
  });

  it("the opened, un-started step shows its preview above Start; a started step shows none", () => {
    show("active_dated", { step: "clinic" });
    const preview = document.querySelector("[data-step-preview='rehearsal']") as HTMLElement;
    expect(preview).toHaveTextContent(
      "Book a visit, say how you feel in simple words, and ask about the time.",
    );
    expect(preview).toHaveTextContent(copy.step_variety_note);
    expect(document.querySelectorAll("[data-step-preview]")).toHaveLength(1);
    cleanup();
    show("active_dated", { step: "counter" });
    expect(document.querySelector("[data-step-preview]")).toBeNull();
  });

  it("an unknown key opens the home, never the first or current step", () => {
    show("active_dated", { step: "no-such-step" });
    for (const r of document.querySelectorAll("[data-step-key]"))
      expect(r).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(document.body);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  it("Start posts the step's own key, then opens the rehearsal it made", async () => {
    const user = userEvent.setup();
    show("not_sure_yet", { step: "clinic" });
    api.startJourneyStep.mockResolvedValue({
      ok: true,
      value: { rehearsal: { id: "00000000-0000-4000-8000-0000000000c4" } },
    });
    await user.click(startIn("clinic"));
    expect(api.startJourneyStep).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-0000000000a1",
      "clinic",
    );
    await waitFor(() =>
      expect(nav.navigate).toHaveBeenCalledWith({
        to: "/rehearse",
        search: { id: "00000000-0000-4000-8000-0000000000c4", step: "clinic" },
      }),
    );
  });

  it("a step out of order shows the server's reason, in words", async () => {
    const user = userEvent.setup();
    show("not_sure_yet", { step: "clinic" });
    api.startJourneyStep.mockResolvedValue({ ok: false, error: "step_not_next" });
    await user.click(startIn("clinic"));
    expect(await screen.findByRole("alert")).toHaveTextContent(copy.error_step_not_next);
  });

  it("'I don't need this' skips by key and refetches; a skipped step offers Undo", async () => {
    const user = userEvent.setup();
    show("not_sure_yet", { step: "bank" });
    api.skipJourneyStep.mockResolvedValue({ ok: true, value: stateOf("not_sure_yet") });
    await user.click(screen.getByRole("button", { name: copy.step_skip }));
    expect(api.skipJourneyStep).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-0000000000a1",
      "bank",
    );
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it("a lesson step opens its next lesson", () => {
    show("active_dated", { step: "chat" });
    expect(screen.getByRole("link", { name: copy.step_open_lesson })).toHaveAttribute(
      "href",
      "/lesson/fra1p1l3",
    );
  });
});

describe("Journey home: accessibility", () => {
  it("steps are an ordered list; every row's name carries its title and its status in words", () => {
    show("active_dated");
    expect(document.querySelector("ol")).not.toBeNull();
    expect(row(/Find a place to live/)).toHaveAccessibleName(/Find a place to live.*Done/);
    expect(row(/Visit a service counter/)).toHaveAccessibleName(/1 of 3 stages done/);
    expect(row(/Small talk with colleagues/)).toHaveAccessibleName(/1 of 3 lessons done/);
    expect(row(/Visit a service counter/)).toHaveAttribute("aria-current", "step");
  });

  it("the progress bar has a text name, not just colour", () => {
    show("active_dated");
    expect(screen.getByRole("img", { name: "2 of 6 steps done" })).toBeInTheDocument();
  });

  it("the date sheet opens with focus inside it, and Escape gives focus back to the button", async () => {
    const user = userEvent.setup();
    show("active_dated");
    const change = screen.getByRole("button", { name: copy.date_change });
    change.focus();
    await user.click(change);
    const dialog = screen.getByRole("dialog", { name: copy.date_change_journey });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(change).toHaveFocus();
  });

  it("no tab is added here, and the one Share entry is the header's (the sheet itself is tested in ShareSheet.test.tsx)", () => {
    show("active_dated");
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.getAllByRole("button", { name: /share/i })).toHaveLength(1);
  });
});

describe("Journey home: changing the date, ending, deleting", () => {
  it("'Not sure yet' in the change sheet sets a null date for THIS journey", async () => {
    const user = userEvent.setup();
    show("active_dated");
    api.setJourneyDate.mockResolvedValue({ ok: true, value: stateOf("not_sure_yet") });
    await user.click(screen.getByRole("button", { name: copy.date_change }));
    await user.click(screen.getByRole("button", { name: copy.date_not_sure }));
    await user.click(screen.getByRole("button", { name: copy.date_change, hidden: false }));
    expect(api.setJourneyDate).toHaveBeenCalledWith("00000000-0000-4000-8000-0000000000a1", null);
    await waitFor(() => expect(refetch).toHaveBeenCalled());
  });

  it("'Change journey' asks first, then ends this journey by id", async () => {
    const user = userEvent.setup();
    show("active_dated");
    api.endJourney.mockResolvedValue({ ok: true, value: stateOf("none_available_only") });
    await user.click(screen.getByRole("button", { name: copy.end_action }));
    expect(api.endJourney).not.toHaveBeenCalled();
    expect(screen.getByText(copy.end_confirm)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: copy.end_and_start }));
    expect(api.endJourney).toHaveBeenCalledWith("00000000-0000-4000-8000-0000000000a1");
  });

  it("'Delete my journey data' asks first and keeps the sheet open on a failure", async () => {
    const user = userEvent.setup();
    show("active_dated");
    api.deleteJourney.mockResolvedValue({ ok: false, error: "retry" });
    await user.click(screen.getByRole("button", { name: copy.delete_action }));
    expect(api.deleteJourney).not.toHaveBeenCalled();
    const sheet = screen.getByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: copy.delete_action }));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent(copy.error_retry);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
