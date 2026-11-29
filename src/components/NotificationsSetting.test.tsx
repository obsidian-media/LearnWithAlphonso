// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PREFS_ROW, type PrefsRpcClient } from "@/lib/notification-prefs";
import { NotificationsSetting } from "./NotificationsSetting";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: vi.fn() } }));
afterEach(cleanup);

type Row = typeof DEFAULT_PREFS_ROW;

/** A fake RPC client: get returns `stored`; set merges the patch unless `failSet`. */
function fakeClient(opts: { stored?: Row; failGet?: () => boolean; failSet?: boolean } = {}) {
  let stored: Row = opts.stored ?? DEFAULT_PREFS_ROW;
  const sets: unknown[] = [];
  const client = {
    rpc: vi.fn(async (fn: string, args?: { _patch?: Partial<Row> }) => {
      if (fn === "get_my_notification_prefs") {
        if (opts.failGet?.()) return { data: null, error: { message: "offline" } };
        return { data: [stored], error: null };
      }
      if (fn === "set_my_notification_prefs") {
        sets.push(args?._patch);
        if (opts.failSet) return { data: null, error: { message: "nope" } };
        stored = { ...stored, ...args?._patch };
        return { data: [stored], error: null };
      }
      throw new Error(`unexpected rpc ${fn}`);
    }),
  } as unknown as PrefsRpcClient & { rpc: ReturnType<typeof vi.fn> };
  return { client, sets };
}

const sw = (name: string) => screen.findByRole("switch", { name });

describe("NotificationsSetting", () => {
  it("shows a loading state before the preferences arrive", async () => {
    let resolve!: (v: unknown) => void;
    const client = {
      rpc: () => new Promise((r) => (resolve = r)),
    } as unknown as PrefsRpcClient;
    render(<NotificationsSetting client={client} />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading your notification settings.");
    expect(screen.queryByRole("switch")).toBeNull();
    resolve({ data: [DEFAULT_PREFS_ROW], error: null });
    expect(await sw("Streak reminder")).toBeInTheDocument();
  });

  it("shows the defaults when the learner has no row yet", async () => {
    const { client } = fakeClient();
    render(<NotificationsSetting client={client} />);
    const on = {
      "Streak reminder": true,
      "Practice ready": true,
      "Weekly recap": true,
      Friends: true,
    };
    const off = { "Rehearsal reminders": false, "Hearts are back": false };
    for (const [name, v] of Object.entries({ ...on, ...off })) {
      expect(await sw(name)).toHaveAttribute("aria-checked", String(v));
    }
    expect(screen.getByLabelText("Study reminder time")).toHaveValue("1080");
    expect(screen.getByRole("option", { name: "6:00 pm" })).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(53); // 08:00 to 21:00 in quarter hours
    expect(
      screen.getByText("Quiet hours: 9:30 pm to 8 am. No reminders then."),
    ).toBeInTheDocument();
    expect(screen.getByText(/arrive on the iPhone and Android app/)).toBeInTheDocument();
  });

  it("shows saved values", async () => {
    const { client } = fakeClient({
      stored: { ...DEFAULT_PREFS_ROW, streak: false, rehearsal: true, study_minute: 495 },
    });
    render(<NotificationsSetting client={client} />);
    expect(await sw("Streak reminder")).toHaveAttribute("aria-checked", "false");
    expect(await sw("Rehearsal reminders")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByLabelText("Study reminder time")).toHaveValue("495");
  });

  it("saves a switch and a time through the RPC", async () => {
    const { client, sets } = fakeClient();
    const user = userEvent.setup();
    render(<NotificationsSetting client={client} />);
    await user.click(await sw("Hearts are back"));
    await waitFor(() => expect(sets).toEqual([{ hearts: true }]));
    expect(await sw("Hearts are back")).toHaveAttribute("aria-checked", "true");
    await user.selectOptions(screen.getByLabelText("Study reminder time"), "1200");
    await waitFor(() => expect(sets).toEqual([{ hearts: true }, { study_minute: 1200 }]));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("puts a switch back and says so when the save fails", async () => {
    const { client } = fakeClient({ failSet: true });
    const user = userEvent.setup();
    render(<NotificationsSetting client={client} />);
    const streak = await sw("Streak reminder");
    await user.click(streak);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save that");
    expect(streak).toHaveAttribute("aria-checked", "true");
  });

  it("puts the study time back when its save fails", async () => {
    const { client } = fakeClient({ failSet: true });
    const user = userEvent.setup();
    render(<NotificationsSetting client={client} />);
    await sw("Friends");
    const picker = screen.getByLabelText("Study reminder time");
    await user.selectOptions(picker, "540");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(picker).toHaveValue("1080");
  });

  it("offers a retry when the preferences cannot be read, without showing fake switches", async () => {
    let fail = true;
    const { client } = fakeClient({ failGet: () => fail });
    const user = userEvent.setup();
    render(<NotificationsSetting client={client} />);
    expect(
      await screen.findByText("Couldn't load your notification settings."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
    fail = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await sw("Streak reminder")).toBeInTheDocument();
  });

  it("labels the study times in 12-hour form, 8:00 am to 9:00 pm", async () => {
    const { client } = fakeClient();
    render(<NotificationsSetting client={client} />);
    await sw("Friends");
    const labels = screen.getAllByRole("option").map((o) => o.textContent);
    expect(labels[0]).toBe("8:00 am");
    expect(labels).toContain("12:00 pm");
    expect(labels).toContain("12:15 pm");
    expect(labels[labels.length - 1]).toBe("9:00 pm");
  });
});
