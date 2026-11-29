// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Modal } from "./Modal";

afterEach(cleanup);

// jsdom has no layout, so a click cannot prove stacking. The cause of the real bug was structural: the backdrop is
// `absolute inset-0`, and a dialog panel that is not positioned paints UNDER it (positioned elements paint over
// non-positioned siblings), swallowing every tap. The panel must therefore always be positioned.
describe("Modal stacking", () => {
  it.each([
    ["no className", undefined],
    ["a className with no position", "w-full max-w-md rounded-t-3xl bg-ds-surface"],
  ])("keeps the panel above the backdrop with %s", (_label, className) => {
    render(
      <Modal labelledBy="t" className={className}>
        <h2 id="t">Title</h2>
        <button type="button">Go</button>
      </Modal>,
    );
    const dialog = screen.getByRole("dialog");
    const backdrop = document.querySelector("[data-modal-backdrop]") as HTMLElement;
    expect(backdrop.className).toMatch(/\babsolute\b/);
    expect(dialog.className).toMatch(/\brelative\b/);
    // Panel comes later in DOM order than the backdrop, so a positioned panel paints on top.
    expect(
      backdrop.compareDocumentPosition(dialog) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
