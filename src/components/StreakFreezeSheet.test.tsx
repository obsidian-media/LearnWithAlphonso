// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FreezeShieldPill } from "./StreakFreezeSheet";
import { useProgress } from "../lib/progress";
import fixture from "../../tests/fixtures/streak-freeze-copy.json";

describe("the shield opens the streak-freeze explainer", () => {
  it("is a labelled button that opens a dialog with the count and the four facts", async () => {
    const user = userEvent.setup();
    render(<FreezeShieldPill freezes={2} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    const shield = screen.getByRole("button", { name: /2 streak freezes/ });
    expect(shield).toHaveAttribute("aria-haspopup", "dialog");
    await user.click(shield);

    const dialog = screen.getByRole("dialog", { name: fixture.sheetTitle });
    expect(within(dialog).getByText("2 streak freezes")).toBeInTheDocument();
    expect(within(dialog).getByText(fixture.sheetSubtitle)).toBeInTheDocument();
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(4);
    for (const fact of fixture.facts) {
      expect(within(dialog).getByText(fact.title)).toBeInTheDocument();
      expect(dialog).toHaveTextContent(fact.body);
    }
  });

  it("says 1 streak freeze in the singular and closes on Got it and on Escape", async () => {
    const user = userEvent.setup();
    render(<FreezeShieldPill freezes={1} />);
    await user.click(screen.getByRole("button", { name: /1 streak freeze\./ }));
    expect(screen.getByText("1 streak freeze")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: fixture.sheetDone }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /1 streak freeze\./ }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps focus inside the dialog and gives it back to the shield", async () => {
    const user = userEvent.setup();
    render(<FreezeShieldPill freezes={0} />);
    const shield = screen.getByRole("button", { name: /0 streak freezes/ });
    await user.click(shield);
    const done = screen.getByRole("button", { name: fixture.sheetDone });
    expect(done).toHaveFocus();
    await user.tab();
    expect(done).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(shield).toHaveFocus();
  });
});

describe("the zero-freezes line lives in the explainer now (it was a line on Learn)", () => {
  it("with no freeze in hand the sheet names the next milestone; with one it says nothing extra", async () => {
    const user = userEvent.setup();
    useProgress.setState({ hydrated: true, streak: 12, streakFreezes: 0 });
    const none = render(<FreezeShieldPill freezes={0} />);
    await user.click(screen.getByRole("button", { name: /0 streak freezes/ }));
    expect(screen.getByRole("dialog")).toHaveTextContent(/Reach a \d+-day streak to earn one\./);
    none.unmount();
    useProgress.setState({ streakFreezes: 1 });
    render(<FreezeShieldPill freezes={1} />);
    await user.click(screen.getByRole("button", { name: /1 streak freeze\./ }));
    expect(screen.getByRole("dialog")).not.toHaveTextContent("to earn one");
  });
});
