// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import copy from "../../../tests/fixtures/journey-copy.json";

vi.mock("@tanstack/react-router", () => ({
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
    <a href={`${to}?${new URLSearchParams(search ?? {})}`} {...rest}>
      {children}
    </a>
  ),
}));

const { JourneyBanner, JourneyFooterNote } = await import("./JourneyBanner");

const journey = {
  id: "00000000-0000-4000-8000-0000000000a1",
  stepKey: "counter",
  position: 3,
  total: 6,
  title: "Moving to Québec",
  defaultVoice: null,
};

describe("JourneyBanner", () => {
  it("names the journey and the step, from the rehearsal's own journey field", () => {
    render(<JourneyBanner journey={journey} />);
    expect(screen.getByText("Moving to Québec · step 3 of 6")).toBeInTheDocument();
    expect(
      copy.banner_step
        .replace("{title}", "Moving to Québec")
        .replace("{n}", "3")
        .replace("{total}", "6"),
    ).toBe("Moving to Québec · step 3 of 6");
  });

  it("Back to journey pins THAT step by its key", () => {
    render(<JourneyBanner journey={journey} />);
    const back = screen.getByRole("link", { name: copy.banner_back });
    expect(back).toHaveAttribute("href", "/journey?step=counter");
  });

  it("the footer is the shared line and says nothing of scores", () => {
    const { container } = render(<JourneyFooterNote />);
    expect(container).toHaveTextContent(copy.banner_footer);
    expect(container.textContent).not.toMatch(/score|streak|late/i);
  });
});
