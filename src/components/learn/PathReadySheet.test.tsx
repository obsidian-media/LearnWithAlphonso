// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import fixtures from "../../lib/learning-path.fixtures.json";
import type { LearningPath } from "../../lib/path-plan";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});
const saveGoal = vi.fn();
vi.mock("../../lib/learning-goal-client", () => ({ saveGoal }));
const consent = vi.hoisted(() => ({ open: false }));
vi.mock("../../lib/ai-consent-context", () => ({
  useOptionalAiConsent: () => ({ sheetOpen: consent.open }),
}));
const usePathMock = vi.fn();
vi.mock("../../lib/learning-path-client", () => ({ usePath: usePathMock }));

const { PathReadySheet: Sheet } = await import("./PathReadySheet");
// Learn reads the path once and hands it down; the stand-in does the same.
const PathReadySheet = ({ course }: { course: "en" | "fr" | "es" }) => (
  <Sheet course={course} path={usePathMock()} />
);
const { useProgress } = await import("../../lib/progress");
const { setNamePromptBlocking, holdNamePrompt } = await import("../../lib/name-prompt-gate");

const fx = fixtures as unknown as Record<string, LearningPath>;
const ready = (path: LearningPath, reload = vi.fn()) =>
  usePathMock.mockReturnValue({ state: { kind: "ready", path }, reload });

beforeEach(() => {
  saveGoal.mockReset().mockResolvedValue(undefined);
  usePathMock.mockReset();
  localStorage.clear();
  useProgress.getState().reset();
  // The sheet waits until the learner has finished a lesson.
  useProgress.setState({ hydrated: true, completedLessons: ["a1p1l1"] });
  setNamePromptBlocking(false);
  consent.open = false;
});

describe("the one-time 'Your path is ready' sheet (it was a card on Learn)", () => {
  it("shows nothing until the path is known", () => {
    usePathMock.mockReturnValue({ state: { kind: "loading" }, reload: vi.fn() });
    render(<PathReadySheet course="en" />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a suggested goal opens a sheet with the target, the sentence and both buttons", () => {
    ready(fx.noGoal);
    render(<PathReadySheet course="en" />);
    const sheet = screen.getByRole("dialog", { name: fx.noGoal.goalLabel });
    expect(sheet).toHaveTextContent("Your path is ready");
    expect(sheet).toHaveTextContent("Built from your answers: travel, 10 min a day, placed at A1");
    expect(screen.getByRole("link", { name: "Change target" })).toHaveAttribute(
      "href",
      "/path/build",
    );
  });

  it("'Looks good' saves the suggested goal through the goal endpoint, reloads and closes", async () => {
    const reload = vi.fn();
    ready(fx.noGoal, reload);
    render(<PathReadySheet course="en" />);
    await userEvent.click(screen.getByRole("button", { name: "Looks good" }));
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(saveGoal).toHaveBeenCalledWith(
      "en",
      fx.noGoal.progress.targetLevel,
      fx.noGoal.progress.targetDate,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a failed save says so, keeps the sheet and does not mark it seen", async () => {
    saveGoal.mockRejectedValue(new Error("x"));
    ready(fx.noGoal);
    render(<PathReadySheet course="en" />);
    await userEvent.click(screen.getByRole("button", { name: "Looks good" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't save that");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(localStorage.getItem("lwa.pathReadySeen.v1.en")).toBeNull();
  });

  it("shows ONCE: after any way of closing it (Escape, Change target, Looks good) it does not come back", async () => {
    ready(fx.noGoal);
    const first = render(<PathReadySheet course="en" />);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem("lwa.pathReadySeen.v1.en")).toBe("1");
    first.unmount();
    // The next visit to Learn: the suggestion is still there, the sheet is not.
    render(<PathReadySheet course="en" />);
    expect(screen.queryByRole("dialog")).toBeNull();

    localStorage.clear();
    const change = render(<PathReadySheet course="en" />);
    await userEvent.click(screen.getByRole("link", { name: "Change target" }));
    expect(localStorage.getItem("lwa.pathReadySeen.v1.en")).toBe("1");
    change.unmount();
    render(<PathReadySheet course="en" />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is remembered per course: seen in English, still shown for a suggested French goal", () => {
    localStorage.setItem("lwa.pathReadySeen.v1.en", "1");
    ready(fx.noGoal);
    const en = render(<PathReadySheet course="en" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    en.unmount();
    render(<PathReadySheet course="fr" />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("never over another modal: not while the name prompt is open or held, and not before a first lesson", () => {
    ready(fx.noGoal);
    setNamePromptBlocking(true);
    const open = render(<PathReadySheet course="en" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    // The name prompt closes: the sheet takes its turn.
    act(() => setNamePromptBlocking(false));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    open.unmount();

    const release = holdNamePrompt();
    const held = render(<PathReadySheet course="en" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    release();
    held.unmount();

    useProgress.setState({ completedLessons: [] });
    render(<PathReadySheet course="en" />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("never over the AI consent sheet: hidden while it is open or asked for, shown once it is answered", () => {
    ready(fx.noGoal);
    consent.open = true;
    const view = render(<PathReadySheet course="en" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    consent.open = false;
    view.rerender(<PathReadySheet course="en" />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("a saved goal has no sheet at all", () => {
    ready(fx.behind);
    render(<PathReadySheet course="en" />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
