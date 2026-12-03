// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LessonHud, LessonRoom, ROOM_SCRIM_TITLE, TAP_44, VerdictSheet } from "./LessonParts";

describe("LessonRoom title scrim", () => {
  it("darkens the foot to at least 85% navy so the kicker and title read over busy art", () => {
    const m = ROOM_SCRIM_TITLE.match(/var\(--c-hero-b\) (\d+)%, transparent\) 100%/);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeGreaterThanOrEqual(85);
  });

  it("applies it when a title sits over the room", () => {
    const { container } = render(
      <LessonRoom
        roomSrc="/r.webp"
        expression="talk"
        height={380}
        alphonsoWidth={300}
        titleScrim
      />,
    );
    // A data attribute, not the serialised style: jsdom may drop or reorder CSS it does not parse.
    expect(container.querySelector("[data-room-scrim]")!.getAttribute("data-room-scrim")).toBe(
      "title",
    );
  });
});

describe("VerdictSheet", () => {
  it("does not fade out the last line of the reason (the 'Tap a word to save it.' hint)", () => {
    render(
      <VerdictSheet
        correct={false}
        title="Not quite"
        correctAnswer="Twenty-one"
        explanation={<span>21 = twenty-one. Tap a word to save it.</span>}
        continueLabel="Got it"
        onContinue={() => {}}
      />,
    );
    const reason = document.querySelector("[data-verdict-reason]")!;
    expect(reason.className).not.toContain("mask-image");
    expect(reason.textContent).toContain("Tap a word to save it.");
  });
});

describe("tap targets", () => {
  it("the lesson's close X keeps its 40px look but has a 44px hit area", () => {
    render(<LessonHud progress={0.3} hearts={5} onClose={() => {}} />);
    const close = screen.getByRole("button", { name: "Close" });
    expect(close.className).toContain("size-10");
    expect(close.className).toContain(TAP_44);
    // 40px + 2px each side of a transparent pseudo-element = 44px.
    expect(TAP_44).toContain("before:-inset-0.5");
  });
});
