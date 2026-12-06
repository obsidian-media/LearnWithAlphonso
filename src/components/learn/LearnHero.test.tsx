// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LearnHero } from "./LearnHero";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    children,
    ...rest
  }: {
    to: string;
    params?: Record<string, string>;
    children: React.ReactNode;
  }) => (
    <a href={params ? to.replace(/\$(\w+)/, (_, k) => params[k]) : to} {...rest}>
      {children}
    </a>
  ),
}));

const props = {
  unitNumber: 2,
  unitId: "u2",
  unitTitle: "The Daily Routine",
  lessonId: "u2l3",
  lessonTitle: "Free Time",
  lessonSubtitle: "Hobbies and likes",
  reviewCount: 0,
  reviewsDue: false,
  reviewLessonId: null as string | null,
  blocked: false,
  onBlocked: () => {},
};

afterEach(() => vi.unstubAllGlobals());

describe("LearnHero (Up next)", () => {
  it("says which unit and lesson is next, with its subtitle and Alphonso", () => {
    const { container } = render(<LearnHero {...props} />);
    const hero = screen.getByRole("region", { name: "Up next" });
    expect(hero).toHaveTextContent("Up next · Unit 2 · The Daily Routine");
    expect(screen.getByRole("heading", { name: "Free Time" })).toBeInTheDocument();
    expect(hero).toHaveTextContent("Hobbies and likes");
    expect(container.querySelector('img[src="/figures/alphonso-waving.webp"]')).not.toBeNull();
  });

  it("paints the unit's own room behind it", () => {
    const { container } = render(<LearnHero {...props} unitId="u2" />);
    const bg = container.querySelector("[data-learn-hero] > div") as HTMLElement;
    expect(bg.style.backgroundImage).toContain("/avatar/scenes/bedroom.webp");
  });

  it("an unknown unit paints Alphonso's study (the fallback room)", () => {
    const { container } = render(<LearnHero {...props} unitId="nope" />);
    const bg = container.querySelector("[data-learn-hero] > div") as HTMLElement;
    expect(bg.style.backgroundImage).toContain("/avatar/scenes/room-light.webp");
  });

  it("Start opens the lesson; the kicker opens My path", () => {
    render(<LearnHero {...props} />);
    expect(screen.getByRole("link", { name: "Start Free Time" })).toHaveAttribute(
      "href",
      "/lesson/u2l3",
    );
    expect(screen.getByRole("link", { name: /^Up next · Unit 2/ })).toHaveAttribute(
      "href",
      "/path",
    );
  });

  it("out of hearts, Start opens the hearts dialog instead of the lesson", async () => {
    const onBlocked = vi.fn();
    render(<LearnHero {...props} blocked onBlocked={onBlocked} />);
    expect(screen.queryByRole("link", { name: /^Start/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Start Free Time (out of hearts)" }));
    expect(onBlocked).toHaveBeenCalledTimes(1);
  });

  it("the review chip is hidden at 0 and shows '+ N to review' above it", () => {
    const { rerender, container } = render(<LearnHero {...props} reviewCount={0} />);
    expect(container.querySelector("[data-review-chip]")).toBeNull();
    expect(screen.queryByRole("link", { name: /to review/ })).toBeNull();
    rerender(<LearnHero {...props} reviewCount={6} reviewsDue />);
    const chip = screen.getByRole("link", { name: "6 to review" });
    expect(chip).toHaveAttribute("href", "/review");
    expect(chip).toHaveTextContent(/\+6.*to review/);
  });

  it("with only weak-spot fixes left the chip opens the first refresher lesson; with reviews due it opens Review", () => {
    const { rerender } = render(<LearnHero {...props} reviewCount={2} reviewLessonId="a1p1l1" />);
    expect(screen.getByRole("link", { name: "2 to review" })).toHaveAttribute(
      "href",
      "/lesson/a1p1l1",
    );
    rerender(<LearnHero {...props} reviewCount={3} reviewsDue reviewLessonId="a1p1l1" />);
    expect(screen.getByRole("link", { name: "3 to review" })).toHaveAttribute("href", "/review");
  });

  it("compresses a little as the page scrolls (transform and opacity only), and not at all with Reduce Motion", () => {
    const matches = { value: false };
    vi.stubGlobal("matchMedia", () => ({ matches: matches.value }));
    vi.stubGlobal("requestAnimationFrame", (cb: () => void) => {
      cb();
      return 1;
    });
    const { container, unmount } = render(<LearnHero {...props} />);
    const hero = container.querySelector("[data-learn-hero]") as HTMLElement;
    Object.defineProperty(window, "scrollY", { value: 220, configurable: true });
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(hero.style.transform).toContain("scale(0.92");
    expect(parseFloat(hero.style.opacity)).toBeCloseTo(0.65, 2);
    expect(hero.getAttribute("style")).not.toMatch(/height|top|margin|width/);
    unmount();

    matches.value = true;
    const calm = render(<LearnHero {...props} />);
    const calmHero = calm.container.querySelector("[data-learn-hero]") as HTMLElement;
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(calmHero.style.transform).toBe("");
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
  });
});
