// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { PAYWALL_TEXT_ROLE } from "@/lib/paywall-plans";

vi.mock("@/lib/auth-headers", () => ({
  authHeaders: async () => ({ Authorization: "Bearer t" }),
}));
vi.mock("@/lib/leaderboard.functions", () => ({
  getMyProfile: async () => ({ display_name: "Sam Rivera" }),
}));
// The shell is drawn by AppShell (tested there); here only where the paywall puts its two halves matters.
vi.mock("./AppShell", () => ({
  MobileFrame: ({ children, panel }: { children: React.ReactNode; panel?: React.ReactNode }) => (
    <div>
      <main data-testid="main">{children}</main>
      <aside data-testid="panel">{panel}</aside>
    </div>
  ),
}));

const { WebPaywallDesktop } = await import("./WebPaywallDesktop");

const realFetch = globalThis.fetch;
// TEST FIXTURES: made-up offers standing in for RevenueCat's answer. The paywall itself holds no price.
const YEARLY = {
  period: "year",
  price: "$59.99",
  amountMicros: 59_990_000,
  currency: "USD",
  trialDays: 7,
  purchaseUrl: "https://pay.rev.cat/year/u1",
};
const MONTHLY = { ...YEARLY, period: "month", price: "$9.99", amountMicros: 9_990_000 };

let offering: { status: number; body: unknown };
beforeEach(() => {
  offering = { status: 200, body: { plans: [YEARLY, MONTHLY] } };
  globalThis.fetch = vi.fn(async () =>
    Response.json(offering.body, { status: offering.status }),
  ) as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("WebPaywallDesktop: story in the main column, buying in the panel", () => {
  it("puts the headline, example call and facts in main, and the plans, price and button in the panel", async () => {
    render(<WebPaywallDesktop source="hector_tab" />);
    const panel = screen.getByTestId("panel");
    const main = screen.getByTestId("main");
    expect(await within(panel).findByRole("radiogroup", { name: "Choose a plan" })).toBeTruthy();
    expect(within(main).getByRole("heading", { level: 1 }).textContent).toBe(
      "A tutor who remembers you.",
    );
    expect(within(main).getByRole("figure", { name: "Example call" })).toBeTruthy();
    expect(within(main).getByRole("list", { name: "What Pro gives you" })).toBeTruthy();
    // Buying is never in the main column.
    expect(within(main).queryByRole("radiogroup")).toBeNull();
    expect(within(main).queryByRole("button", { name: /free trial|subscribe/i })).toBeNull();
    expect(within(panel).getByRole("button", { name: "Start free trial" })).toBeTruthy();
  });

  it("states the price at least as large as the trial (3.1.2), both from the offering", async () => {
    render(<WebPaywallDesktop source="hector_tab" />);
    const panel = screen.getByTestId("panel");
    await within(panel).findByRole("radiogroup");
    expect(within(panel).getByText("$59.99 a year after the trial").className).toContain(
      PAYWALL_TEXT_ROLE.price,
    );
    expect(within(panel).getByText("Free for 7 days").className).toContain(PAYWALL_TEXT_ROLE.trial);
  });

  it("keeps the same retry and coming-soon states, in the panel", async () => {
    offering = { status: 503, body: { reason: "not-configured" } };
    const { unmount } = render(<WebPaywallDesktop source="hector_tab" />);
    expect(await within(screen.getByTestId("panel")).findByText("Coming soon")).toBeTruthy();
    unmount();
    offering = { status: 500, body: {} };
    render(<WebPaywallDesktop source="hector_tab" />);
    expect(
      await within(screen.getByTestId("panel")).findByRole("button", { name: "Try again" }),
    ).toBeTruthy();
  });

  it("does not force the light palette (only the room picture is light in night)", async () => {
    render(<WebPaywallDesktop source="hector_tab" onClose={() => {}} />);
    const section = screen.getByTestId("main").querySelector("[data-paywall-desktop]")!;
    expect(section.className).not.toContain("ds-light");
    expect(
      screen.getByTestId("main").querySelector("[data-paywall-room] img")?.getAttribute("src"),
    ).toBe("/avatar/scenes/library.webp");
  });
});
