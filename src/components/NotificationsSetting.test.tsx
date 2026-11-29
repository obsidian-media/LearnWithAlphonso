// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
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

  /** A client whose set calls wait until the test settles them, in any order. */
  function deferredClient() {
    const pendingSets: {
      patch: Partial<Row>;
      settle: (ok: boolean, row?: Partial<Row>) => void;
    }[] = [];
    const client = {
      rpc: vi.fn((fn: string, args?: { _patch?: Partial<Row> }) => {
        if (fn === "get_my_notification_prefs") {
          return Promise.resolve({ data: [DEFAULT_PREFS_ROW], error: null });
        }
        return new Promise((resolve) => {
          pendingSets.push({
            patch: args?._patch ?? {},
            settle: (ok, row) =>
              resolve(
                ok
                  ? { data: [{ ...DEFAULT_PREFS_ROW, ...args?._patch, ...row }], error: null }
                  : { data: null, error: { message: "offline" } },
              ),
          });
        });
      }),
    } as unknown as PrefsRpcClient & { rpc: ReturnType<typeof vi.fn> };
    return { client, pendingSets };
  }

  it("blocks a second change to a control while its own save is pending", async () => {
    const { client, pendingSets } = deferredClient();
    const user = userEvent.setup();
    render(<NotificationsSetting client={client} />);
    const streak = await sw("Streak reminder");
    await user.click(streak);
    expect(streak).toHaveAttribute("aria-disabled", "true");
    await user.click(streak);
    expect(pendingSets).toHaveLength(1);
    await act(async () => pendingSets[0].settle(false));
    expect(streak).not.toHaveAttribute("aria-disabled", "true");
    expect(streak).toHaveAttribute("aria-checked", "true");
  });

  it("keeps keyboard focus on a switch while its save is pending and after it lands", async () => {
    const { client, pendingSets } = deferredClient();
    const user = userEvent.setup();
    render(<NotificationsSetting client={client} />);
    const streak = await sw("Streak reminder");
    streak.focus();
    await user.keyboard(" ");
    expect(pendingSets).toHaveLength(1);
    // A natively disabled button drops focus to <body>; the switch must stay focused so Tab order is not lost.
    // jsdom does not blur a control that becomes disabled (browsers do), so pin the cause as well as the symptom.
    expect(streak).not.toBeDisabled();
    expect(streak).toHaveFocus();
    await act(async () => pendingSets[0].settle(true));
    expect(streak).toHaveFocus();
    expect(streak).toHaveAttribute("aria-checked", "false");
  });

  it("keeps focus on the study-time picker while its save is pending", async () => {
    const { client, pendingSets } = deferredClient();
    const user = userEvent.setup();
    render(<NotificationsSetting client={client} />);
    await sw("Streak reminder");
    const picker = screen.getByLabelText("Study reminder time");
    picker.focus();
    await user.selectOptions(picker, "1080");
    await user.selectOptions(picker, "540");
    expect(pendingSets.length).toBeGreaterThan(0);
    expect(picker).not.toBeDisabled();
    expect(picker).toHaveFocus();
  });

  it("dims the study-time picker and ignores a change while its save is pending", async () => {
    const { client, pendingSets } = deferredClient();
    const user = userEvent.setup();
    render(<NotificationsSetting client={client} />);
    await sw("Streak reminder");
    const picker = screen.getByLabelText("Study reminder time");
    await user.selectOptions(picker, "540");
    expect(pendingSets).toHaveLength(1);
    expect(picker).toHaveAttribute("aria-disabled", "true");
    expect(picker.className).toContain("aria-disabled:opacity-60");
    await user.selectOptions(picker, "600");
    expect(pendingSets).toHaveLength(1);
    expect(picker).toHaveValue("540");
  });

  it("rolls both controls back when two saves fail, in either order", async () => {
    const { client, pendingSets } = deferredClient();
    const user = userEvent.setup();
    render(<NotificationsSetting client={client} />);
    const streak = await sw("Streak reminder");
    const friends = await sw("Friends");
    await user.click(streak);
    await user.click(friends);
    expect(pendingSets).toHaveLength(2);
    await act(async () => pendingSets[1].settle(false));
    await act(async () => pendingSets[0].settle(false));
    expect(streak).toHaveAttribute("aria-checked", "true");
    expect(friends).toHaveAttribute("aria-checked", "true");
  });

  it("keeps a change that succeeded when another that finished later fails", async () => {
    const { client, pendingSets } = deferredClient();
    const user = userEvent.setup();
    render(<NotificationsSetting client={client} />);
    const streak = await sw("Streak reminder");
    const friends = await sw("Friends");
    await user.click(streak);
    await user.click(friends);
    await act(async () => pendingSets[1].settle(true));
    await act(async () => pendingSets[0].settle(false));
    expect(friends).toHaveAttribute("aria-checked", "false");
    expect(streak).toHaveAttribute("aria-checked", "true");
  });

  it("shows what the server saved, not what was asked for", async () => {
    const { client, pendingSets } = deferredClient();
    const user = userEvent.setup();
    render(<NotificationsSetting client={client} />);
    await sw("Friends");
    await user.selectOptions(screen.getByLabelText("Study reminder time"), "540");
    await act(async () => pendingSets[0].settle(true, { study_minute: 555 }));
    expect(screen.getByLabelText("Study reminder time")).toHaveValue("555");
  });

  it("explains Friends and the phone permission", async () => {
    const { client } = fakeClient();
    render(<NotificationsSetting client={client} />);
    await sw("Friends");
    expect(screen.getByText(/Gift, duel, nudge and leaderboard/)).toBeInTheDocument();
    expect(screen.getByText(/phone's own notification permission/)).toBeInTheDocument();
    expect(screen.getByText("Replies from support are always sent.")).toBeInTheDocument();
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
