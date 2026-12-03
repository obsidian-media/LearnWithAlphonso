// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LessonHud } from "./LessonParts";

describe("the hearts pill in the lesson header (Pro status)", () => {
  it("free shows the count, Pro shows the infinity sign", () => {
    const { rerender } = render(<LessonHud progress={0} hearts={3} onClose={() => {}} />);
    expect(screen.getByLabelText("3 hearts")).toHaveTextContent("3");
    rerender(<LessonHud progress={0} hearts={null} onClose={() => {}} />);
    expect(screen.getByLabelText("Unlimited hearts")).toHaveTextContent("∞");
  });

  it("while Pro is unknown it shows neither a count nor an infinity sign, and is hidden from screen readers", () => {
    const { container } = render(<LessonHud progress={0} hearts="unknown" onClose={() => {}} />);
    const pill = container.querySelector("[data-hearts]")!;
    expect(pill.getAttribute("data-hearts-state")).toBe("unknown");
    expect(pill.getAttribute("aria-hidden")).toBe("true");
    expect(pill.textContent).not.toContain("∞");
    expect(pill.textContent?.trim()).toBe("");
    expect(screen.queryByLabelText(/hearts/)).toBeNull();
  });
});
