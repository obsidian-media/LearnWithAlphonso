// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DsSwitch } from "./Blocks";

afterEach(cleanup);

describe("DsSwitch", () => {
  it("keeps its disabled and focus styles as separate class tokens (a fused token loses both)", () => {
    render(<DsSwitch on label="Sound" onChange={() => {}} />);
    const tokens = screen.getByRole("switch").className.split(/\s+/);
    expect(tokens).toContain("aria-disabled:opacity-60");
    expect(tokens).toContain("focus-visible:outline-2");
    expect(tokens).toContain("focus-visible:outline-offset-2");
    // No token may glue two variant utilities together, e.g. "aria-disabled:opacity-60focus-visible:outline-2".
    for (const t of tokens)
      expect(t.match(/(?:^|:)(?:aria-disabled|focus-visible)/g)?.length ?? 0).toBeLessThan(2);
  });

  it("ignores a click while disabled but stays focusable", () => {
    const onChange = vi.fn();
    render(<DsSwitch on={false} disabled label="Sound" onChange={onChange} />);
    const sw = screen.getByRole("switch");
    sw.focus();
    fireEvent.click(sw);
    expect(onChange).not.toHaveBeenCalled();
    expect(sw).toHaveAttribute("aria-disabled", "true");
    expect(sw).toHaveFocus();
  });
});
