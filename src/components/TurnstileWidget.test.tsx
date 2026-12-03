// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { TurnstileWidget } from "./TurnstileWidget";

/** The widget's colour follows the app's look (night is dark), not the device: Meadow on a dark device is light. */
function stubTurnstile() {
  const renderFn = vi.fn(() => "w1");
  (window as unknown as { turnstile: unknown }).turnstile = { render: renderFn, remove: vi.fn() };
  return renderFn;
}

afterEach(() => {
  cleanup();
  delete (window as unknown as { turnstile?: unknown }).turnstile;
  delete document.documentElement.dataset.dsMode;
});

describe("TurnstileWidget theme", () => {
  it("is dark in Royal night", async () => {
    document.documentElement.dataset.dsMode = "night";
    const renderFn = stubTurnstile();
    render(<TurnstileWidget siteKey="k" onToken={() => {}} resetKey={0} />);
    await waitFor(() => expect(renderFn).toHaveBeenCalled());
    expect((renderFn.mock.calls[0] as unknown[])[1]).toMatchObject({ theme: "dark" });
  });

  it("is light in Royal light and in Meadow (no night attribute)", async () => {
    const renderFn = stubTurnstile();
    render(<TurnstileWidget siteKey="k" onToken={() => {}} resetKey={0} />);
    await waitFor(() => expect(renderFn).toHaveBeenCalled());
    expect((renderFn.mock.calls[0] as unknown[])[1]).toMatchObject({ theme: "light" });
  });
});
