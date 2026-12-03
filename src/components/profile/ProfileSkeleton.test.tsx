// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProfileSkeleton } from "./ProfileSections";

describe("ProfileSkeleton", () => {
  it("is a labelled status region (an aria-label needs a role), busy while it loads", () => {
    render(<ProfileSkeleton />);
    const region = screen.getByRole("status", { name: "Loading your profile" });
    expect(region).toHaveAttribute("aria-busy", "true");
  });

  it("outlines its shapes so they are visible in Royal night, where the sunk fill is nearly the page", () => {
    const { container } = render(<ProfileSkeleton />);
    const shapes = container.querySelectorAll(".animate-pulse");
    expect(shapes.length).toBeGreaterThan(0);
    for (const shape of shapes) expect(shape.className).toContain("border-ds-line");
  });
});
