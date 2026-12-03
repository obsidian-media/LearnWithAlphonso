// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FirstRunScreen } from "./FirstRunParts";

/**
 * Owner, 2026-12-02, on the sign-in and sign-up pages staying light on a dark device: "Not intended". The first-run
 * frame (sign-in, sign-up, reset password, the first questions) must not pin the light values with `.ds-light`; it
 * reads the page's tokens, so Royal night shows when the device is dark and Meadow stays light.
 */
describe("FirstRunScreen", () => {
  it("does not force the light values, so it follows the device theme", () => {
    const { container } = render(<FirstRunScreen>content</FirstRunScreen>);
    const frame = container.querySelector("[data-first-run]");
    expect(frame).not.toBeNull();
    expect(frame?.classList.contains("ds-light")).toBe(false);
    expect(container.querySelector(".ds-light")).toBeNull();
  });
});
