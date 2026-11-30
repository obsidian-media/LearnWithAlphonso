// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import fixtures from "../../../tests/fixtures/journey-api.json";
import copy from "../../../tests/fixtures/journey-copy.json";

// The signed-in account, mutable so a test can switch accounts. The real hook sends this token to /api/app-config.
const account: { id: string | null; token: string | null } = { id: "u1", token: "tok-u1" };
vi.mock("@/lib/auth-headers", () => ({
  authHeaders: async () => (account.token ? { Authorization: `Bearer ${account.token}` } : {}),
  currentUserId: async () => account.id,
}));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => vi.fn(),
  Navigate: ({ to }: { to: string }) => <p data-redirect={to}>redirect</p>,
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
// The shell draws the tab bar and stats; this test is about the route.
vi.mock("../../components/AppShell", () => ({
  MobileFrame: ({ children, panel }: { children: React.ReactNode; panel?: unknown }) => (
    <div data-frame="" data-panel={String(panel)}>
      {children}
    </div>
  ),
}));

const { Route } = await import("./journey");
const { useProgress } = await import("../../lib/progress");
const { resetJourneysFlagCache } = await import("../../lib/use-journeys-flag");

const search: { current: { step?: string } } = { current: {} };
// @ts-expect-error -- the router-bound hook needs a RouterProvider this test does not set up.
Route.useSearch = () => search.current;
const Page = Route.options.component as () => React.ReactNode;

type Call = { url: string; auth: string | null };
const calls: Call[] = [];
const authOf = (init?: RequestInit) => {
  const h = (init?.headers ?? {}) as Record<string, string>;
  return h.Authorization ?? null;
};
/**
 * The server like the real one: `features.journeys` is computed only for a signed-in caller (a request without the
 * Authorization header reads as off, whatever the account's switch is). `flagFor` is per token.
 */
function serve(opts: {
  flagFor?: Record<string, unknown>;
  journey?: unknown;
  flagFails?: boolean;
}) {
  calls.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const auth = authOf(init);
      calls.push({ url, auth });
      if (url === "/api/app-config") {
        if (opts.flagFails) throw new Error("offline");
        const token = auth?.replace("Bearer ", "") ?? null;
        const flag = token ? (opts.flagFor ?? {})[token] : undefined;
        return new Response(JSON.stringify({ features: { rehearsals: true, journeys: flag } }));
      }
      return new Response(JSON.stringify(opts.journey ?? fixtures.active_dated));
    }),
  );
}
const journeyCalls = () => calls.filter((c) => c.url.startsWith("/api/journey")).map((c) => c.url);
const configCalls = () => calls.filter((c) => c.url === "/api/app-config");

beforeEach(() => {
  resetJourneysFlagCache();
  account.id = "u1";
  account.token = "tok-u1";
  search.current = {};
  useProgress.getState().reset();
  useProgress.setState({ course: "fr" });
});
afterEach(() => vi.unstubAllGlobals());

describe("the /journey route", () => {
  it("asks app-config WITH the learner's token: the switch is per account and the server reads it from that header", async () => {
    serve({ flagFor: { "tok-u1": true } });
    render(<Page />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Moving to Québec" }),
    ).toBeInTheDocument();
    expect(configCalls().length).toBeGreaterThan(0);
    for (const c of configCalls()) expect(c.auth).toBe("Bearer tok-u1");
  });

  it("flag off: goes back to Learn and never asks for the journey state", async () => {
    serve({ flagFor: { "tok-u1": false } });
    render(<Page />);
    await waitFor(() => expect(document.querySelector("[data-redirect]")).not.toBeNull());
    expect(document.querySelector("[data-redirect]")).toHaveAttribute("data-redirect", "/learn");
    expect(journeyCalls()).toEqual([]);
    expect(document.querySelector("[data-journey-skeleton]")).toBeNull();
    expect(screen.queryByText(copy.error_load)).toBeNull();
    expect(screen.queryByRole("button", { name: copy.retry })).toBeNull();
    expect(screen.queryByText(copy.pick_title)).toBeNull();
  });

  it("flag missing or unreadable reads as off, not as an error", async () => {
    for (const s of [
      { flagFor: {} },
      { flagFor: { "tok-u1": "true" } },
      { flagFor: { "tok-u1": true }, flagFails: true },
    ]) {
      serve(s);
      const { unmount } = render(<Page />);
      await waitFor(() => expect(document.querySelector("[data-redirect]")).not.toBeNull());
      expect(journeyCalls()).toEqual([]);
      expect(screen.queryByText(copy.error_load)).toBeNull();
      unmount();
    }
  });

  it("while the flag is unknown it is a skeleton and asks for nothing about journeys", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );
    render(<Page />);
    expect(document.querySelector("[data-journey-skeleton]")).not.toBeNull();
    expect(document.querySelector("[data-redirect]")).toBeNull();
  });

  it("flag on: reads this course's journey and draws the home, with no right panel", async () => {
    serve({ flagFor: { "tok-u1": true } });
    render(<Page />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Moving to Québec" }),
    ).toBeInTheDocument();
    expect(journeyCalls()).toEqual(["/api/journey?course=fr"]);
    expect(document.querySelector("[data-frame]")).toHaveAttribute("data-panel", "null");
  });

  it("an account switch: the next account's answer decides, and the last account's journey is gone", async () => {
    serve({ flagFor: { "tok-u1": true, "tok-u2": false } });
    const first = render(<Page />);
    await screen.findByRole("heading", { level: 1, name: "Moving to Québec" });
    first.unmount();

    // Another account signs in on the same page session: it is asked with ITS token and it has journeys off.
    account.id = "u2";
    account.token = "tok-u2";
    serve({ flagFor: { "tok-u1": true, "tok-u2": false } });
    render(<Page />);
    await waitFor(() => expect(document.querySelector("[data-redirect]")).not.toBeNull());
    for (const c of configCalls()) expect(c.auth).toBe("Bearer tok-u2");
    expect(journeyCalls()).toEqual([]);
    expect(screen.queryByRole("heading", { level: 1, name: "Moving to Québec" })).toBeNull();
  });

  it("flag on, read fails: a retry, not the pick list", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url === "/api/app-config"
          ? new Response(JSON.stringify({ features: { journeys: true } }))
          : new Response("{}", { status: 500 }),
      ),
    );
    render(<Page />);
    expect(await screen.findByRole("button", { name: copy.retry })).toBeInTheDocument();
    expect(screen.queryByText(copy.pick_title)).toBeNull();
  });

  it("?step=<key> opens that step by key; an unknown key opens the home only", async () => {
    serve({ flagFor: { "tok-u1": true } });
    search.current = { step: "clinic" };
    const first = render(<Page />);
    const row = await screen.findByRole("button", { name: /Book a clinic appointment/ });
    expect(row).toHaveAttribute("aria-expanded", "true");
    first.unmount();

    serve({ flagFor: { "tok-u1": true } });
    search.current = { step: "zzz" };
    render(<Page />);
    await screen.findByRole("button", { name: /Book a clinic appointment/ });
    expect(document.querySelectorAll('[aria-expanded="true"]')).toHaveLength(0);
  });

  it("declares `step` so /journey?step=<key> survives, and drops anything that is not a key", () => {
    const v = Route.options.validateSearch as (s: Record<string, unknown>) => { step?: string };
    expect(v({ step: "clinic" })).toEqual({ step: "clinic" });
    expect(v({ step: "first-day_2" })).toEqual({ step: "first-day_2" });
    expect(v({})).toEqual({});
    for (const bad of [["a"], 5, "", "Has Space", "../x", "a".repeat(41), null])
      expect(v({ step: bad })).toEqual({});
  });
});
