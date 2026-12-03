// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { FirstRunScreen } from "./FirstRunParts";

// Owner, 2026-12-02: "lesson should follow the theme and go dark also", then "yes" to "Should first run go dark like lessons?".
describe("the first run follows the theme", () => {
  it("the frame is no longer pinned to the light values", () => {
    const { container } = render(<FirstRunScreen>x</FirstRunScreen>);
    expect(container.querySelector("[data-first-run]")!.className).not.toContain("ds-light");
  });

  it("the room painting takes the night dimming and the figure the rim light", () => {
    const src = readFileSync("src/components/firstrun/FirstRunParts.tsx", "utf8");
    expect(src).toContain('filter: "var(--lesson-room-filter, none)"');
    expect(src).toContain('filter: "var(--lesson-rim, none)"');
  });

  it("its controls use the edge outline token, not the line colour", () => {
    const src = readFileSync("src/components/firstrun/FirstRunParts.tsx", "utf8");
    expect(src).toContain("border-ds-edge");
    expect(src).not.toMatch(/border-2 border-ds-line/);
  });
});
