// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import copy from "../../../tests/fixtures/journey-copy.json";

const paywall = vi.hoisted(() => ({ source: null as string | null }));
vi.mock("../WebPaywall", () => ({
  WebPaywallSheet: ({ source }: { source: string }) => {
    paywall.source = source;
    return <div role="dialog" aria-label="Alphonso Pro paywall" />;
  },
}));

const { RehearsalPaywallSheet } = await import("./RehearsalPaywallSheet");

describe("RehearsalPaywallSheet reasons: the journey's two (from the server's 402)", () => {
  it("journey_pro: the exact copy, named for the journey, the three bullets, no countdown or 'limited'", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <RehearsalPaywallSheet
        done={null}
        reason="journey_pro"
        journeyTitle="Moving to Québec"
        onClose={onClose}
      />,
    );
    const sheet = await screen.findByRole("dialog", {
      name: copy.paywall_journey_pro_title.replace("{title}", "Moving to Québec"),
    });
    for (const k of [
      "paywall_journey_pro_bullet_1",
      "paywall_journey_pro_bullet_2",
      "paywall_journey_pro_bullet_3",
    ] as const)
      expect(sheet).toHaveTextContent(copy[k]);
    expect(sheet.textContent).not.toMatch(/limited|ends (in|soon)|hurry|only \d|countdown/i);
    await user.click(screen.getByRole("button", { name: copy.paywall_see_pro }));
    expect(paywall.source).toBe("rehearsal_entry");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("journey_free_used: its own line, not the 'rest of the journey' one, and Not now closes it", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<RehearsalPaywallSheet done={null} reason="journey_free_used" onClose={onClose} />);
    const sheet = await screen.findByRole("dialog", { name: copy.paywall_journey_free_used_title });
    expect(sheet).not.toHaveTextContent(copy.paywall_journey_pro_bullet_3);
    await user.click(screen.getByRole("button", { name: copy.pick_not_now }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("the ordinary reasons keep their own copy (no journey bullet leaks into them)", () => {
    render(<RehearsalPaywallSheet done={null} reason="pro_needed" onClose={vi.fn()} />);
    expect(screen.queryByText(copy.paywall_journey_pro_bullet_3)).not.toBeInTheDocument();
  });
});
