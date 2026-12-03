// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixtures from "../../../tests/fixtures/journey-api.json";
import copy from "../../../tests/fixtures/journey-copy.json";
import { parseJourneyState, type JourneyState } from "@/lib/journey-api";

vi.mock("@/lib/auth-headers", () => ({ authHeaders: async () => ({}) }));
const api = vi.hoisted(() => ({
  createJourneyShare: vi.fn(),
  revokeJourneyShare: vi.fn(),
}));
vi.mock("@/lib/journey-api", async (orig) => ({
  ...(await orig<typeof import("@/lib/journey-api")>()),
  ...api,
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("../WebPaywall", () => ({ WebPaywallSheet: () => <p>pro paywall</p> }));

const { JourneyScreen } = await import("./JourneyScreen");

type Name = "active_dated" | "share_active" | "pro_null";
const stateOf = (name: Name): JourneyState => {
  const s = parseJourneyState(fixtures[name]);
  if (!s) throw new Error(`fixture ${name} does not parse`);
  return s;
};
const refetch = vi.fn(async () => {});
const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-aBcDe";
const URL_ONCE = `https://learnwithalphonso.com/j/${TOKEN}`;

function show(name: Name | null, status: "ready" | "error" = "ready") {
  return render(
    <JourneyScreen
      course="fr"
      status={status}
      state={name ? stateOf(name) : null}
      refetch={refetch}
      step={null}
    />,
  );
}
const openSheet = async () => {
  await userEvent.click(screen.getByRole("button", { name: copy.home_share }));
  return screen.getByRole("dialog");
};
const sw = (sheet: HTMLElement, name: string) => within(sheet).getByRole("switch", { name });

const original = { share: Object.getOwnPropertyDescriptor(navigator, "share") };
beforeEach(() => {
  vi.clearAllMocks();
  refetch.mockResolvedValue(undefined);
  api.createJourneyShare.mockResolvedValue({
    ok: true,
    value: { url: URL_ONCE, expiresAt: "2026-12-31T12:00:00.000Z" },
  });
  api.revokeJourneyShare.mockResolvedValue({ ok: true, value: stateOf("active_dated") });
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn(async () => {}) },
  });
});
afterEach(() => {
  if (original.share) Object.defineProperty(navigator, "share", original.share);
  else delete (navigator as unknown as Record<string, unknown>).share;
});

describe("the Share entry and the sheet's words", () => {
  it("is on the journey home, and the sheet carries the standing lines", async () => {
    show("active_dated");
    const sheet = await openSheet();
    expect(within(sheet).getByRole("heading", { name: copy.share_title })).toBeInTheDocument();
    for (const k of ["share_intro", "share_anyone", "share_lapse", "share_never_included"] as const)
      expect(within(sheet).getByText(copy[k])).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: copy.share_create })).toBeEnabled();
    // Nothing to stop yet: no link exists.
    expect(within(sheet).queryByRole("button", { name: copy.share_stop })).toBeNull();
  });

  it("defaults: stages on, phrases on, dates OFF", async () => {
    show("active_dated");
    const sheet = await openSheet();
    expect(sw(sheet, copy.share_include_stages)).toHaveAttribute("aria-checked", "true");
    expect(sw(sheet, copy.share_include_phrases)).toHaveAttribute("aria-checked", "true");
    expect(sw(sheet, copy.share_include_dates)).toHaveAttribute("aria-checked", "false");
  });

  it("an error read shows the retry and no Share entry: an unknown share state is never 'not shared'", () => {
    show(null, "error");
    expect(screen.getByText(copy.error_load)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: copy.home_share })).toBeNull();
    expect(screen.queryByRole("button", { name: copy.share_create })).toBeNull();
    expect(screen.getByRole("button", { name: copy.retry })).toBeInTheDocument();
  });
});

describe("the preview is what the page will show", () => {
  it("steps with stage counts and phrases by default; the date appears only when its switch is on", async () => {
    show("active_dated");
    const sheet = await openSheet();
    const preview = sheet.querySelector("[data-share-preview]") as HTMLElement;
    expect(within(preview).getByText(/is working on: Moving to Québec/)).toBeInTheDocument();
    expect(within(preview).getByText("Visit a service counter")).toBeInTheDocument();
    expect(within(preview).getByText(copy.share_phrases_heading)).toBeInTheDocument();
    expect(preview.textContent).not.toMatch(/Date:/);
    await userEvent.click(sw(sheet, copy.share_include_dates));
    expect(preview.textContent).toMatch(/Date: \d{1,2} \w+ \d{4}/);
  });

  it("stages off shows only the total; phrases off drops the phrases", async () => {
    show("active_dated");
    const sheet = await openSheet();
    const preview = sheet.querySelector("[data-share-preview]") as HTMLElement;
    await userEvent.click(sw(sheet, copy.share_include_stages));
    expect(within(preview).queryByText("Visit a service counter")).toBeNull();
    expect(preview.textContent).toMatch(/\d+ practice stages finished in \d+ of \d+ steps/);
    await userEvent.click(sw(sheet, copy.share_include_phrases));
    expect(within(preview).queryByText(copy.share_phrases_heading)).toBeNull();
  });

  it("shows at most five phrases", async () => {
    show("active_dated");
    const sheet = await openSheet();
    const preview = sheet.querySelector("[data-share-preview]") as HTMLElement;
    expect(preview.querySelectorAll("ul li").length).toBeLessThanOrEqual(5);
  });

  it("the label shows as typed, empty shows 'A learner', and a '<' is refused with no link made", async () => {
    show("active_dated");
    const sheet = await openSheet();
    const preview = sheet.querySelector("[data-share-preview]") as HTMLElement;
    expect(preview.textContent).toContain(`${copy.share_default_label} is working on:`);
    const input = within(sheet).getByLabelText(copy.share_label_title);
    await userEvent.type(input, "Sam");
    expect(preview.textContent).toContain("Sam is working on:");
    await userEvent.clear(input);
    await userEvent.type(input, "<b>");
    expect(within(sheet).getByRole("alert")).toHaveTextContent(copy.error_invalid_label);
    expect(within(sheet).getByRole("button", { name: copy.share_create })).toBeDisabled();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_create }));
    expect(api.createJourneyShare).not.toHaveBeenCalled();
    // A real name with an apostrophe is fine, and shows literally.
    await userEvent.clear(input);
    await userEvent.type(input, "O'Neil");
    expect(preview.textContent).toContain("O'Neil is working on:");
    expect(within(sheet).getByRole("button", { name: copy.share_create })).toBeEnabled();
  });
});

describe("creating, replacing and stopping", () => {
  it("create sends the chosen label and switches, then shows the link once and copies it", async () => {
    show("active_dated");
    const sheet = await openSheet();
    await userEvent.type(within(sheet).getByLabelText(copy.share_label_title), "Sam");
    await userEvent.click(sw(sheet, copy.share_include_dates));
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_create }));
    expect(api.createJourneyShare).toHaveBeenCalledWith(
      expect.any(String),
      "Sam",
      { stages: true, phrases: true, dates: true },
      expect.any(AbortSignal),
    );
    const link = await within(sheet).findByText(URL_ONCE);
    expect(link).toHaveAttribute("data-share-url");
    expect(within(sheet).getByText(copy.share_once)).toBeInTheDocument();
    expect(refetch).toHaveBeenCalled();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_copy }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(URL_ONCE);
    await waitFor(() =>
      expect(within(sheet).getByRole("status")).toHaveTextContent(copy.share_copied),
    );
  });

  it("the link is kept nowhere: closing and reopening the sheet shows no link, and no storage holds it", async () => {
    show("active_dated");
    let sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_create }));
    await within(sheet).findByText(URL_ONCE);
    await userEvent.click(within(sheet).getByRole("button", { name: copy.pick_not_now }));
    expect(screen.queryByRole("dialog")).toBeNull();
    sheet = await openSheet();
    expect(within(sheet).queryByText(URL_ONCE)).toBeNull();
    for (const store of [window.localStorage, window.sessionStorage]) {
      expect(JSON.stringify({ ...store })).not.toContain(TOKEN);
    }
    expect(window.location.href).not.toContain(TOKEN);
    expect(document.cookie).not.toContain(TOKEN);
  });

  it("after a reload (a link exists, the address is not known) it offers New link and Stop sharing, never a link", async () => {
    show("share_active");
    const sheet = await openSheet();
    expect(
      within(sheet).getByText(/You have a link until \d{1,2} \w+ \d{4}\. For your safety/),
    ).toBeInTheDocument();
    expect(sheet.querySelector("[data-share-link]")).toBeNull();
    expect(within(sheet).queryByRole("button", { name: copy.share_create })).toBeNull();
    expect(within(sheet).getByRole("button", { name: copy.share_new_link })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: copy.share_stop })).toBeInTheDocument();
    expect(within(sheet).getByText(copy.share_stop_note)).toBeInTheDocument();
    // The existing link's label and switches come back into the sheet.
    expect(within(sheet).getByLabelText(copy.share_label_title)).toHaveValue("Mum");
  });

  it("New link replaces: it creates again with the current choices and shows the new address once", async () => {
    show("share_active");
    const sheet = await openSheet();
    await userEvent.click(sw(sheet, copy.share_include_stages));
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_new_link }));
    expect(api.createJourneyShare).toHaveBeenCalledWith(
      expect.any(String),
      "Mum",
      { stages: false, phrases: true, dates: false },
      expect.any(AbortSignal),
    );
    expect(await within(sheet).findByText(URL_ONCE)).toBeInTheDocument();
  });

  it("Stop sharing revokes, forgets the address and re-reads the journey", async () => {
    show("active_dated");
    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_create }));
    await within(sheet).findByText(URL_ONCE);
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_stop }));
    expect(api.revokeJourneyShare).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(within(sheet).queryByText(URL_ONCE)).toBeNull());
    expect(refetch.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("a failed create shows the error words and no link; a refused name says so", async () => {
    api.createJourneyShare.mockResolvedValueOnce({ ok: false, error: "blocked_text" });
    show("active_dated");
    const sheet = await openSheet();
    await userEvent.type(within(sheet).getByLabelText(copy.share_label_title), "Sam");
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_create }));
    expect(await within(sheet).findByText(copy.error_blocked_text)).toBeInTheDocument();
    expect(sheet.querySelector("[data-share-link]")).toBeNull();
    expect(refetch).not.toHaveBeenCalled();
  });

  it("a failed stop does not pretend the link is gone", async () => {
    api.revokeJourneyShare.mockResolvedValueOnce({ ok: false, error: "retry" });
    show("share_active");
    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_stop }));
    expect(await within(sheet).findByText(copy.error_retry)).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: copy.share_stop })).toBeInTheDocument();
    expect(refetch).not.toHaveBeenCalled();
  });
});

describe("the link is copy-only", () => {
  it("has a copy button and no send button, even where the browser can share", async () => {
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    show("active_dated");
    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_create }));
    await within(sheet).findByText(URL_ONCE);
    expect(within(sheet).getByRole("button", { name: copy.share_copy })).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: /send link/i })).toBeNull();
    expect(share).not.toHaveBeenCalled();
  });

  it("shows the address where it cannot be selected or copied by hand", async () => {
    show("active_dated");
    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_create }));
    const address = await within(sheet).findByText(URL_ONCE);
    expect(address.tagName).not.toBe("INPUT");
    expect(address.getAttribute("style")).toContain("user-select: none");
    const copyEvent = new Event("copy", { bubbles: true, cancelable: true });
    address.dispatchEvent(copyEvent);
    expect(copyEvent.defaultPrevented).toBe(true);
  });

  it("says so when the browser refuses the clipboard, and never falls back to selecting the address", async () => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn(async () => Promise.reject(new Error("denied"))) },
    });
    show("active_dated");
    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_create }));
    await within(sheet).findByText(URL_ONCE);
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_copy }));
    expect(await within(sheet).findByText(copy.error_retry)).toBeInTheDocument();
  });
});

describe("a slow or failing refresh never holds the buttons down", () => {
  const makeLink = async () => {
    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_create }));
    await within(sheet).findByText(URL_ONCE);
    return sheet;
  };

  it("Stop sharing sends its request when the refresh after Create never answers", async () => {
    refetch.mockImplementation(() => new Promise<void>(() => {}));
    show("active_dated");
    const sheet = await makeLink();
    const stop = within(sheet).getByRole("button", { name: copy.share_stop });
    expect(stop).toBeEnabled();
    await userEvent.click(stop);
    expect(api.revokeJourneyShare).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(within(sheet).queryByText(URL_ONCE)).toBeNull());
  });

  it("Stop sharing sends its request when the refresh after Create throws", async () => {
    refetch.mockRejectedValue(new Error("boom"));
    show("active_dated");
    const sheet = await makeLink();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_stop }));
    expect(api.revokeJourneyShare).toHaveBeenCalledTimes(1);
  });

  it("after a stop the sheet no longer offers Stop, even when the refresh brings back the old state", async () => {
    refetch.mockImplementation(() => new Promise<void>(() => {}));
    show("share_active");
    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_stop }));
    await waitFor(() =>
      expect(within(sheet).queryByRole("button", { name: copy.share_stop })).toBeNull(),
    );
    expect(within(sheet).getByRole("button", { name: copy.share_create })).toBeEnabled();
    expect(sheet.querySelector("[data-share-active]")).toBeNull();
  });

  it("a request that never answers ends in the error words and frees the buttons", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      api.revokeJourneyShare.mockImplementation(() => new Promise(() => {}));
      show("share_active");
      const sheet = await openSheet();
      const stop = within(sheet).getByRole("button", { name: copy.share_stop });
      await userEvent.click(stop);
      expect(stop).toBeDisabled();
      await vi.advanceTimersByTimeAsync(16_000);
      expect(await within(sheet).findByText(copy.error_retry)).toBeInTheDocument();
      expect(within(sheet).getByRole("button", { name: copy.share_stop })).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a request that throws shows the error words and frees the buttons", async () => {
    api.revokeJourneyShare.mockRejectedValueOnce(new Error("boom"));
    show("share_active");
    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_stop }));
    expect(await within(sheet).findByText(copy.error_retry)).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: copy.share_stop })).toBeEnabled();
  });

  const rerenderWith = (view: ReturnType<typeof show>, state: JourneyState) =>
    view.rerender(
      <JourneyScreen course="fr" status="ready" state={state} refetch={refetch} step={null} />,
    );

  it("a Create that times out says so, never shows a late address, and re-reads so a link that was made shows Stop", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let late: (v: unknown) => void = () => {};
      api.createJourneyShare.mockImplementation(
        (_id: string, _l: string, _i: unknown, signal: AbortSignal) =>
          new Promise((resolve) => {
            late = resolve;
            expect(signal.aborted).toBe(false);
          }),
      );
      const view = show("active_dated");
      const sheet = await openSheet();
      await userEvent.click(within(sheet).getByRole("button", { name: copy.share_create }));
      await vi.advanceTimersByTimeAsync(16_000);
      expect(await within(sheet).findByText(copy.error_retry)).toBeInTheDocument();
      expect(refetch).toHaveBeenCalled();
      // The server did make it after all, and the answer arrives late: the address is not shown.
      late({ ok: true, value: { url: URL_ONCE, expiresAt: "2026-12-31T12:00:00.000Z" } });
      await vi.advanceTimersByTimeAsync(100);
      expect(within(sheet).queryByText(URL_ONCE)).toBeNull();
      // The re-read brings the journey with its link: Stop is offered.
      rerenderWith(view, stateOf("share_active"));
      expect(within(sheet).getByRole("button", { name: copy.share_stop })).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a Create that throws says so and re-reads the journey", async () => {
    api.createJourneyShare.mockRejectedValueOnce(new Error("boom"));
    show("active_dated");
    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_create }));
    expect(await within(sheet).findByText(copy.error_retry)).toBeInTheDocument();
    await waitFor(() => expect(refetch).toHaveBeenCalled());
    expect(sheet.querySelector("[data-share-link]")).toBeNull();
    expect(within(sheet).getByRole("button", { name: copy.share_create })).toBeEnabled();
  });

  it("a timed-out request is aborted", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let seen: AbortSignal | undefined;
      api.revokeJourneyShare.mockImplementation((_id: string, signal: AbortSignal) => {
        seen = signal;
        return new Promise(() => {});
      });
      show("share_active");
      const sheet = await openSheet();
      await userEvent.click(within(sheet).getByRole("button", { name: copy.share_stop }));
      await vi.advanceTimersByTimeAsync(16_000);
      expect(seen?.aborted).toBe(true);
      expect(refetch).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a stale re-read after a confirmed stop does not re-offer Stop, but a different link (another device) does", async () => {
    const view = show("share_active");
    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: copy.share_stop }));
    await waitFor(() =>
      expect(within(sheet).queryByRole("button", { name: copy.share_stop })).toBeNull(),
    );
    // The same old link comes back from a stale read: still stopped.
    rerenderWith(view, stateOf("share_active"));
    expect(within(sheet).queryByRole("button", { name: copy.share_stop })).toBeNull();
    // A link with another lapse moment is a new link: Stop shows.
    const other = stateOf("share_active");
    other.journey!.share!.expiresAt = "2027-01-15T10:00:00.000Z";
    rerenderWith(view, other);
    expect(within(sheet).getByRole("button", { name: copy.share_stop })).toBeInTheDocument();
  });
});
