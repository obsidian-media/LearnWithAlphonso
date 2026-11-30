// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import fixtures from "../../../tests/fixtures/journey-api.json";
import copy from "../../../tests/fixtures/journey-copy.json";

vi.mock("@/lib/auth-headers", () => ({ authHeaders: async () => ({}) }));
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
const { _resetJourneysFlagCache } = await import("../../lib/use-journeys-flag");
const { useProgress } = await import("../../lib/progress");

const search: { current: { step?: string } } = { current: {} };
// @ts-expect-error -- the router-bound hook needs a RouterProvider this test does not set up.
Route.useSearch = () => search.current;
const Page = Route.options.component as () => React.ReactNode;

const calls: string[] = [];
function serve(opts: { flag: unknown; journey?: unknown; flagFails?: boolean }) {
  calls.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      calls.push(url);
      if (url === "/api/app-config") {
        if (opts.flagFails) throw new Error("offline");
        return new Response(
          JSON.stringify({ features: { rehearsals: true, journeys: opts.flag } }),
        );
      }
      return new Response(JSON.stringify(opts.journey ?? fixtures.active_dated));
    }),
  );
}
const journeyCalls = () => calls.filter((c) => c.startsWith("/api/journey"));

beforeEach(() => {
  _resetJourneysFlagCache();
  search.current = {};
  useProgress.getState().reset();
  useProgress.setState({ course: "fr" });
});
afterEach(() => vi.unstubAllGlobals());

describe("the /journey route", () => {
  it("flag off: goes back to Learn and never asks for the journey state", async () => {
    serve({ flag: false });
    render(<Page />);
    await waitFor(() => expect(document.querySelector("[data-redirect]")).not.toBeNull());
    expect(document.querySelector("[data-redirect]")).toHaveAttribute("data-redirect", "/learn");
    expect(journeyCalls()).toEqual([]);
    expect(screen.queryByText(copy.error_load)).toBeNull();
    expect(screen.queryByRole("button", { name: copy.retry })).toBeNull();
  });

  it("flag missing or unreadable reads as off, not as an error", async () => {
    for (const s of [{ flag: undefined }, { flag: "true" }, { flag: true, flagFails: true }]) {
      _resetJourneysFlagCache();
      serve(s);
      const { unmount } = render(<Page />);
      await waitFor(() => expect(document.querySelector("[data-redirect]")).not.toBeNull());
      expect(journeyCalls()).toEqual([]);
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
    serve({ flag: true });
    render(<Page />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Moving to Québec" }),
    ).toBeInTheDocument();
    expect(journeyCalls()).toEqual(["/api/journey?course=fr"]);
    expect(document.querySelector("[data-frame]")).toHaveAttribute("data-panel", "null");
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
    serve({ flag: true });
    search.current = { step: "clinic" };
    const first = render(<Page />);
    const row = await screen.findByRole("button", { name: /Book a clinic appointment/ });
    expect(row).toHaveAttribute("aria-expanded", "true");
    first.unmount();

    _resetJourneysFlagCache();
    serve({ flag: true });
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
