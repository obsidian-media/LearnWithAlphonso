// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixture from "../../../tests/fixtures/rehearsal-api.json";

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
const pro = vi.hoisted(() => ({ state: "free" as string, justPaid: false }));
vi.mock("@/lib/rehearsal-api", () => api);
vi.mock("@/lib/use-pro-status", () => ({
  useProStatus: () => ({ state: pro.state, justPaid: pro.justPaid }),
}));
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

const { RehearsePage } = await import("./RehearsePage");

const state = { ...fixture.state, freeAvailable: false };
const lapsed = {
  ...state,
  actives: state.actives.map((a) => ({ ...a, rehearsal: { ...a.rehearsal, free: false } })),
};

beforeEach(() => {
  vi.clearAllMocks();
  pro.state = "pro";
  pro.justPaid = false;
  api.fetchPresets.mockResolvedValue({ ok: true, value: [] });
  api.fetchRehearsals.mockResolvedValue({ ok: true, value: state });
});

describe("one rehearsal's screen state never leaks into another", () => {
  it("Adjust open on one, Back, open another: the other shows its plan, not the form", async () => {
    const user = userEvent.setup();
    render(<RehearsePage course="en" today="2026-11-28" />);
    await user.click(await screen.findByRole("button", { name: /^Job interview/ }));
    await user.click(screen.getByRole("button", { name: "Adjust" }));
    expect(screen.getByRole("form", { name: "Plan a rehearsal" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "‹ Your rehearsals" }));
    await user.click(screen.getByRole("button", { name: /^Appointment/ }));
    expect(screen.queryByRole("form")).toBeNull();
    expect(screen.getByRole("heading", { name: "Appointment" })).toBeInTheDocument();
  });

  it("the phrasebook of one is not open on the next", async () => {
    const user = userEvent.setup();
    render(<RehearsePage course="en" today="2026-11-28" />);
    await user.click(await screen.findByRole("button", { name: /^Job interview/ }));
    await user.click(screen.getByRole("button", { name: /^Your phrases/ }));
    await user.click(screen.getByRole("button", { name: "Back to the plan" }));
    await user.click(screen.getByRole("button", { name: "‹ Your rehearsals" }));
    await user.click(screen.getByRole("button", { name: /^Appointment/ }));
    expect(screen.getByRole("heading", { name: "Appointment" })).toBeInTheDocument();
    // Its warm-up is not done, so it has no phrases row; and nothing grabbed focus from the first one's row.
    expect(screen.queryByRole("button", { name: /^Your phrases/ })).toBeNull();
  });
});

describe("the lapse banner and a payment that is still activating", () => {
  it("lapsed shows the banner", async () => {
    pro.state = "free";
    api.fetchRehearsals.mockResolvedValue({ ok: true, value: lapsed });
    render(<RehearsePage course="en" today="2026-11-28" />);
    expect(await screen.findByText(/Your Pro ended/)).toBeInTheDocument();
  });

  it("just paid (activating) is not a lapse: no banner, and Add is not refused locally", async () => {
    pro.state = "free";
    pro.justPaid = true;
    api.fetchRehearsals.mockResolvedValue({ ok: true, value: lapsed });
    const user = userEvent.setup();
    render(<RehearsePage course="en" today="2026-11-28" />);
    await screen.findByRole("heading", { name: "Your rehearsals" });
    expect(screen.queryByText(/Your Pro ended/)).toBeNull();
    await user.click(screen.getByRole("button", { name: /Add a rehearsal/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
