// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import fixture from "../../../tests/fixtures/rehearsal-api.json";

/** With several rehearsals going, the debrief must describe the one that was just run, not the first of the list. */
const api = vi.hoisted(() => ({ fetchRehearsals: vi.fn() }));
vi.mock("@/lib/rehearsal-api", () => api);
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/use-pro-status", () => ({ useProStatus: () => ({ state: "error" }) }));
vi.mock("../WebPaywall", () => ({ WebPaywallSheet: () => <p>paywall</p> }));

const { RehearsalDebrief } = await import("./RehearsalDebrief");

const [first, second] = fixture.state.actives; // interview (first), appointment (second)
const runOf = (text: string) => ({
  stage: "conversation",
  finishedAt: "2026-11-27T10:00:00Z",
  momentsShown: [],
  wentWell: [text],
  corrections: [],
});
const state = {
  ...fixture.state,
  actives: [
    { ...first, runs: [runOf("FIRST rehearsal run")], nextStage: "hard_moments" },
    { ...second, runs: [runOf("SECOND rehearsal run")], nextStage: "warmup" },
  ],
};

const props = {
  course: "en" as const,
  stage: "conversation" as const,
  seconds: 300,
  turns: 8,
  recapStatus: "ready" as const,
  fixCount: 0,
  onRunAgain: vi.fn(),
  onDone: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchRehearsals.mockResolvedValue({ ok: true, value: state });
});

describe("RehearsalDebrief with two rehearsals going", () => {
  it("running the SECOND shows its run, its title and its own next stage", async () => {
    render(<RehearsalDebrief {...props} rehearsalId={second.rehearsal.id} />);
    expect(await screen.findByText("SECOND rehearsal run")).toBeInTheDocument();
    expect(screen.queryByText("FIRST rehearsal run")).toBeNull();
    expect(screen.getByRole("button", { name: "Next: Warm-up" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Next: Hard moments|Next: The hard/ })).toBeNull();
  });

  it("running the first still shows the first", async () => {
    render(<RehearsalDebrief {...props} rehearsalId={first.rehearsal.id} />);
    expect(await screen.findByText("FIRST rehearsal run")).toBeInTheDocument();
    expect(screen.queryByText("SECOND rehearsal run")).toBeNull();
  });

  it("a rehearsal that is no longer active gets a neutral note, never the first one's run", async () => {
    render(<RehearsalDebrief {...props} rehearsalId="99999999-9999-4999-8999-999999999999" />);
    expect(await screen.findByText(/no longer going/)).toBeInTheDocument();
    expect(screen.queryByText("FIRST rehearsal run")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Next:/ })).toBeNull();
  });
});
