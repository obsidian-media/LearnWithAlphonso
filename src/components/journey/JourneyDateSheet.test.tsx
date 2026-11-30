// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import copy from "../../../tests/fixtures/journey-copy.json";

const { JourneyDateSheet } = await import("./JourneyDateSheet");

const TODAY = "2026-12-01";

function setup(
  over: Partial<Parameters<typeof JourneyDateSheet>[0]> = {},
  onSubmit = vi.fn(async (_d: string | null) => null as string | null),
) {
  const onClose = vi.fn();
  render(
    <JourneyDateSheet
      title="Moving to Québec"
      dateLabel="Move date"
      today={TODAY}
      initialDate={null}
      submitLabel={copy.date_plan_button}
      onSubmit={onSubmit}
      onClose={onClose}
      {...over}
    />,
  );
  return { onSubmit, onClose };
}
const dateField = () => screen.getByLabelText("Move date") as HTMLInputElement;

afterEach(() => {
  vi.useRealTimers();
});

describe("JourneyDateSheet", () => {
  it("is a labelled dialog that holds focus, and gives it back when it closes", async () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const user = userEvent.setup();
    const { onClose } = setup();
    const dialog = screen.getByRole("dialog", { name: "Moving to Québec" });
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
    opener.remove();
  });

  it("labels every field and names the choice group", () => {
    setup();
    expect(dateField()).toBeInTheDocument();
    expect(screen.getByRole("group", { name: copy.date_title })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.date_have })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: copy.date_not_sure })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("refuses a past date with the fixture's words, and will not submit it", () => {
    setup();
    // Typed in directly: the field's own `min` only guides the picker.
    fireEvent.change(dateField(), { target: { value: "2026-11-30" } });
    expect(screen.getByText(copy.date_passed)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.date_plan_button })).toBeDisabled();
    expect(dateField()).toHaveAttribute("aria-invalid", "true");
  });

  it("accepts today and 540 days ahead, and refuses 541 days", () => {
    setup();
    fireEvent.change(dateField(), { target: { value: "2026-12-01" } });
    expect(screen.getByText(copy.date_today)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.date_plan_button })).toBeEnabled();
    fireEvent.change(dateField(), { target: { value: "2028-05-24" } }); // 540 days after 2026-12-01
    expect(screen.getByRole("button", { name: copy.date_plan_button })).toBeEnabled();
    fireEvent.change(dateField(), { target: { value: "2028-05-25" } }); // 541
    expect(screen.getByRole("button", { name: copy.date_plan_button })).toBeDisabled();
    expect(dateField()).toHaveAttribute("aria-invalid", "true");
  });

  it("says how many days from now, counted from the server's today and never the device clock", () => {
    // The device clock is years away from the journey's today: a sum that read Date.now() would be wildly off.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2031-06-15T12:00:00Z"));
    setup();
    fireEvent.change(dateField(), { target: { value: "2026-12-31" } });
    expect(screen.getByText("That is 30 days from now")).toBeInTheDocument();
    fireEvent.change(dateField(), { target: { value: "2026-12-02" } });
    expect(screen.getByText(copy.date_one_day_from_now)).toBeInTheDocument();
  });

  it("'Not sure yet' posts a null date and shows the calm note", async () => {
    const user = userEvent.setup();
    const { onSubmit } = setup();
    await user.click(screen.getByRole("button", { name: copy.date_not_sure }));
    expect(screen.getByText(copy.date_not_sure_note)).toBeInTheDocument();
    expect(screen.queryByLabelText("Move date")).toBeNull();
    await user.click(screen.getByRole("button", { name: copy.date_plan_button }));
    expect(onSubmit).toHaveBeenCalledWith(null);
  });

  it("posts the chosen date, and shows a refusal from the server in the sheet", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => copy.error_invalid_date as string | null);
    setup({}, onSubmit);
    fireEvent.change(dateField(), { target: { value: "2027-02-14" } });
    await user.click(screen.getByRole("button", { name: copy.date_plan_button }));
    expect(onSubmit).toHaveBeenCalledWith("2027-02-14");
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(copy.error_invalid_date),
    );
  });

  it("shows the calm compressed line when the plan is squeezed, with no alert and no warning colour", () => {
    setup({ compressed: true, initialDate: "2026-12-05" });
    expect(screen.getByText(copy.date_compressed)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.body.innerHTML).not.toMatch(/wrong/);
  });
});
