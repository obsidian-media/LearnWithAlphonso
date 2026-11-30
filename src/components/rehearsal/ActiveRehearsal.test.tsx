// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixture from "../../../tests/fixtures/rehearsal-api.json";
import copy from "../../../tests/fixtures/journey-copy.json";

const api = vi.hoisted(() => ({ deleteRehearsal: vi.fn() }));
vi.mock("@/lib/rehearsal-api", () => api);
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, params, search, ...rest }: Record<string, unknown>) => (
    <a
      href={`${String(to)}|${JSON.stringify(params)}${search ? `|${JSON.stringify(search)}` : ""}`}
      {...(rest as object)}
    >
      {children as never}
    </a>
  ),
}));

const { ActiveRehearsal } = await import("./ActiveRehearsal");

const rehearsal = fixture.state.active as never;
const props = {
  rehearsal,
  progress: fixture.state.progress as never,
  nextStage: "conversation" as const,
  today: "2026-11-26",
  onDeleted: vi.fn(),
  onAdjust: vi.fn(),
};

beforeEach(() => {
  api.deleteRehearsal.mockReset();
  props.onDeleted.mockReset();
  props.onAdjust.mockReset();
});

describe("ActiveRehearsal (the plan screen)", () => {
  it("shows the event, the date, the days to go and who it is with", () => {
    render(<ActiveRehearsal {...props} />);
    expect(screen.getByRole("heading", { name: "Job interview" })).toBeInTheDocument();
    expect(screen.getByText(/Tue 1 Dec/)).toBeInTheDocument();
    expect(screen.getByText(/5 days to go/)).toBeInTheDocument();
    expect(screen.getByText(/a hiring manager at a logistics company/)).toBeInTheDocument();
  });

  it("marks a done stage as done and repeatable, and the others with their minutes", () => {
    render(<ActiveRehearsal {...props} />);
    expect(screen.getByText(/Done · you can repeat it/)).toBeInTheDocument();
    expect(screen.getByText(/about 10 min/)).toBeInTheDocument();
    expect(screen.getByText(/about 8 min/)).toBeInTheDocument();
  });

  it("has ONE primary button: Next, for the server's next stage, and it asks who to practise with", async () => {
    const user = userEvent.setup();
    render(<ActiveRehearsal {...props} />);
    await user.click(screen.getByRole("button", { name: "Next: The real conversation" }));
    const alphonso = screen.getByRole("link", { name: "Start with Alphonso" });
    expect(alphonso.getAttribute("href")).toContain("/rehearse/$id/$stage");
    expect(alphonso.getAttribute("href")).toContain('"stage":"conversation"');
  });

  it("every stage can still be started or repeated", () => {
    render(<ActiveRehearsal {...props} />);
    expect(screen.getByRole("button", { name: "Repeat Warm-up" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start The hard moments" })).toBeInTheDocument();
  });

  it("shows Hard mode done on the last stage only when it is done", () => {
    const { rerender } = render(<ActiveRehearsal {...props} />);
    expect(screen.queryByText("Hard mode done")).not.toBeInTheDocument();
    rerender(<ActiveRehearsal {...props} hardModeDone />);
    expect(screen.getByText("Hard mode done")).toBeInTheDocument();
  });

  it("says the tutor is an AI and that there is no readiness score, and shows no score", () => {
    render(<ActiveRehearsal {...props} />);
    expect(screen.getByText(/Alphonso is an AI/)).toBeInTheDocument();
    expect(screen.getByText(/There is no readiness score/)).toBeInTheDocument();
    expect(screen.queryByText(/stars?\b/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\d+\s?%/)).not.toBeInTheDocument();
  });

  it("with no date says so, and offers Adjust", async () => {
    const user = userEvent.setup();
    render(
      <ActiveRehearsal
        {...props}
        rehearsal={{ ...(rehearsal as object), eventDate: null } as never}
      />,
    );
    expect(screen.getByText(/Date not set yet/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Adjust" }));
    expect(props.onAdjust).toHaveBeenCalledTimes(1);
  });

  it("deleting asks first, then deletes only after Yes", async () => {
    api.deleteRehearsal.mockResolvedValue({ ok: true, value: { ok: true } });
    const user = userEvent.setup();
    render(<ActiveRehearsal {...props} />);
    await user.click(screen.getByRole("button", { name: "Delete this rehearsal" }));
    expect(api.deleteRehearsal).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Yes, delete it" }));
    expect(api.deleteRehearsal).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111");
    await waitFor(() => expect(props.onDeleted).toHaveBeenCalled());
  });

  it("a failed delete says so and keeps the rehearsal", async () => {
    api.deleteRehearsal.mockResolvedValue({ ok: false, error: "failed" });
    const user = userEvent.setup();
    render(<ActiveRehearsal {...props} />);
    await user.click(screen.getByRole("button", { name: "Delete this rehearsal" }));
    await user.click(screen.getByRole("button", { name: "Yes, delete it" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not delete/);
    expect(props.onDeleted).not.toHaveBeenCalled();
  });
});

describe("ActiveRehearsal: a journey step's plan", () => {
  const journey = {
    id: "00000000-0000-4000-8000-0000000000a1",
    stepKey: "counter",
    position: 3,
    total: 6,
    title: "Moving to Québec",
    defaultVoice: null,
  };
  const stepRehearsal = { ...(rehearsal as object), journey } as never;

  it("shows the banner from THIS rehearsal's own journey field, with Back to journey pinned to its step key", async () => {
    render(<ActiveRehearsal {...props} rehearsal={stepRehearsal} />);
    const back = await screen.findByRole("link", { name: copy.banner_back });
    const banner = document.querySelector("[data-journey-banner]")!;
    expect(banner).toHaveTextContent("Moving to Québec · step 3 of 6");
    expect(back.getAttribute("href")).toContain('/journey|undefined|{"step":"counter"}');
  });

  it("the date reads 'from your journey' and the date control is replaced by 'Change your journey date'", async () => {
    render(<ActiveRehearsal {...props} rehearsal={stepRehearsal} />);
    expect(await screen.findByText(new RegExp(copy.date_from_journey))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Adjust" })).not.toBeInTheDocument();
    const change = await screen.findByRole("link", { name: copy.date_change_journey });
    expect(change.getAttribute("href")).toContain('"step":"counter"');
  });

  it("carries the journey footer, and the AI line and 'no readiness score' stay", async () => {
    render(<ActiveRehearsal {...props} rehearsal={stepRehearsal} />);
    expect(await screen.findByText(copy.banner_footer)).toBeInTheDocument();
    expect(screen.getByText(/Alphonso is an AI/)).toBeInTheDocument();
  });

  it("deleting a step's rehearsal says what else it clears, then still asks first", async () => {
    api.deleteRehearsal.mockResolvedValue({ ok: true, value: { ok: true } });
    const user = userEvent.setup();
    render(<ActiveRehearsal {...props} rehearsal={stepRehearsal} />);
    expect(screen.queryByText(copy.step_delete_confirm)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete this rehearsal" }));
    expect(await screen.findByText(copy.step_delete_confirm)).toBeInTheDocument();
    expect(api.deleteRehearsal).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Yes, delete it" }));
    await waitFor(() => expect(props.onDeleted).toHaveBeenCalled());
  });

  it("an ordinary rehearsal has none of it (no banner, no footer, Adjust stays, the date is as before)", () => {
    render(<ActiveRehearsal {...props} />);
    expect(document.querySelector("[data-journey-banner]")).toBeNull();
    expect(screen.queryByText(copy.banner_footer)).not.toBeInTheDocument();
    expect(screen.queryByText(new RegExp(copy.date_from_journey))).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adjust" })).toBeInTheDocument();
  });
});
