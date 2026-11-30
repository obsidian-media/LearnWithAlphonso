// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixtures from "../../../tests/fixtures/journey-api.json";
import copy from "../../../tests/fixtures/journey-copy.json";
import { parseJourneyState } from "@/lib/journey-api";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

const { JourneyCard } = await import("./JourneyCard");

const offer = parseJourneyState((fixtures as Record<string, unknown>).none_available_only)!;
const noop = () => {};
const view = (course: "fr" | "es", userId: string | null) => (
  <JourneyCard course={course} userId={userId} status="ready" state={offer} onRetry={noop} />
);

beforeEach(() => localStorage.clear());

describe("JourneyCard: the offer's 'Not now' is per account and per course", () => {
  it("one account's dismissal does not hide the offer for another account", async () => {
    const user = userEvent.setup();
    const first = render(view("fr", "u1"));
    await user.click(screen.getByRole("button", { name: copy.pick_not_now }));
    first.unmount();
    render(view("fr", "u1")).unmount();
    expect(screen.queryByText(copy.card_offer)).not.toBeInTheDocument();
    render(view("fr", "u2"));
    expect(screen.getByText(copy.card_offer)).toBeInTheDocument();
  });

  it("a dismissal in one course does not hide another course, and a mounted card resets when the course changes", async () => {
    const user = userEvent.setup();
    const r = render(view("fr", "u1"));
    await user.click(screen.getByRole("button", { name: copy.pick_not_now }));
    expect(screen.queryByText(copy.card_offer)).not.toBeInTheDocument();
    r.rerender(view("es", "u1"));
    expect(screen.getByText(copy.card_offer)).toBeInTheDocument();
  });
});
