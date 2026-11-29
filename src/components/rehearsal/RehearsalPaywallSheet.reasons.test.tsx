// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const paywall = vi.hoisted(() => ({ source: null as string | null }));
vi.mock("../WebPaywall", () => ({
  WebPaywallSheet: ({ source }: { source: string }) => {
    paywall.source = source;
    return <div role="dialog" aria-label="Alphonso Pro paywall" />;
  },
}));

const { RehearsalPaywallSheet } = await import("./RehearsalPaywallSheet");

const done = { eventKind: "interview" as const, runs: 6, stagesDone: 3, corrections: 4 };

describe("RehearsalPaywallSheet reasons (2A, 4A)", () => {
  it("free_used with one going: 'in use', with the mock's bullets and See Pro", async () => {
    const user = userEvent.setup();
    render(<RehearsalPaywallSheet done={null} reason="free_used" inUse onClose={vi.fn()} />);
    const sheet = screen.getByRole("dialog", { name: "Your free rehearsal is in use" });
    expect(sheet).toHaveTextContent(
      /To prepare a second event, like a pharmacy visit, you need Pro/,
    );
    expect(screen.getByText("Several rehearsals at once")).toBeInTheDocument();
    expect(
      screen.getByText(/Rehearse with Hector \(AI tutor\), including hard mode/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "See Pro" }));
    expect(paywall.source).toBe("rehearsal_entry");
  });

  it("free_used with nothing going keeps the original wording (what the learner already did)", () => {
    render(<RehearsalPaywallSheet done={done} reason="free_used" onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Rehearsals are part of Pro" })).toBeInTheDocument();
    expect(screen.getByText(/all 3 stages, 6 runs/)).toBeInTheDocument();
  });

  it("pro_needed says Pro ended, that what they have keeps going, and names Pro's number", () => {
    render(<RehearsalPaywallSheet done={null} reason="pro_needed" max={3} onClose={vi.fn()} />);
    const sheet = screen.getByRole("dialog", { name: "Rehearse every event that matters" });
    expect(sheet).toHaveTextContent(/Your Pro ended/);
    expect(sheet).toHaveTextContent(/The ones you have keep going/);
    expect(sheet).toHaveTextContent("Pro keeps up to 3 rehearsals going at once");
    expect(
      screen.getByText("Cancel any time. Your first rehearsal stays yours."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "See Pro" })).toBeInTheDocument();
  });

  it("pro_needed takes its number from max", () => {
    render(<RehearsalPaywallSheet done={null} reason="pro_needed" max={5} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog")).toHaveTextContent("up to 5 rehearsals");
  });

  it("limit_reached is the cap sheet: one button, no Pro upsell, nothing about a free rehearsal", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<RehearsalPaywallSheet done={null} reason="limit_reached" max={3} onClose={onClose} />);
    const sheet = screen.getByRole("dialog", { name: "You have 3 rehearsals going" });
    expect(sheet).toHaveTextContent(
      'Finish one, or tap "How did it go?" on one whose event has passed',
    );
    expect(sheet).toHaveTextContent("Your plans stay safe.");
    expect(sheet).not.toHaveTextContent(/free/i);
    expect(screen.queryByRole("button", { name: "See Pro" })).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Got it" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("every variant is a labelled modal that closes on Escape", async () => {
    const user = userEvent.setup();
    for (const reason of ["free_used", "pro_needed", "limit_reached"] as const) {
      const onClose = vi.fn();
      const { unmount } = render(
        <RehearsalPaywallSheet done={null} reason={reason} inUse onClose={onClose} />,
      );
      const dialog = screen.getByRole("dialog");
      expect(dialog).toHaveAccessibleName();
      expect(dialog.contains(document.activeElement)).toBe(true);
      await user.keyboard("{Escape}");
      expect(onClose).toHaveBeenCalledTimes(1);
      unmount();
    }
  });
});
