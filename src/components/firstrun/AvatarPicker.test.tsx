// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AvatarPicker } from "./AvatarPicker";

describe("AvatarPicker", () => {
  it("puts the 17th choice (My initial) on its own row, centred under the sixteen animals, not stranded at the left", () => {
    render(<AvatarPicker value={null} name="Sam" onChange={vi.fn()} initialsSeed="3" />);
    const initial = screen.getByRole("button", { name: "My initial, S" });
    const row = initial.parentElement!;
    // The wrapper takes the whole fifth row and centres its one cell...
    expect(row.className).toContain("col-span-4");
    expect(row.className).toContain("justify-center");
    // ...and the cell is one column wide, like the animals above it.
    expect(initial.className).toContain("w-[calc((100%-30px)/4)]");
    expect(screen.getByRole("group", { name: "Profile pictures" })).toContainElement(initial);
  });
});
