// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { LessonScreen } from "./LessonScreen";
import { LessonRoom } from "./LessonParts";

// Owner, 2026-12-02: "lesson should follow the theme and go dark also" ("Approve" on the Royal light vs night mock).
describe("the lesson follows the theme", () => {
  it("the frame is no longer pinned to the light values", () => {
    const { container } = render(<LessonScreen>x</LessonScreen>);
    expect(container.querySelector("[data-lesson-screen]")!.className).not.toContain("ds-light");
  });

  it("only the room painting takes the night dimming, and Alphonso the rim light", () => {
    const { container } = render(
      <LessonRoom roomSrc="/r.webp" expression="talk" height={300} alphonsoWidth={200} />,
    );
    const art = container.querySelector<HTMLElement>("[data-room-art]")!;
    // The vars are defined only for night in styles.css (asserted below); here the elements that take them exist.
    expect(art).toBeTruthy();
    expect(container.querySelector("img")).toBeTruthy();
    expect(readFileSync("src/components/lesson/LessonParts.tsx", "utf8")).toContain(
      "var(--lesson-room-filter, none)",
    );
    expect(readFileSync("src/components/lesson/LessonParts.tsx", "utf8")).toContain(
      "var(--lesson-rim, none)",
    );
  });

  it("styles.css defines both only for Royal night (Meadow has no night)", () => {
    const css = readFileSync("src/styles.css", "utf8");
    const at = css.indexOf("--lesson-room-filter:");
    expect(at).toBeGreaterThan(0);
    const selector = css.slice(css.lastIndexOf("\n:root", at), at);
    expect(selector).toContain(':root:not([data-palette="meadow"])[data-ds-mode="night"]');
    expect(css).toContain("--lesson-rim:");
  });
});
