// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

const { MemoryScreen } = await import("./MemoryScreen");

const actions = {
  onRemoveLine: vi.fn(),
  onRemoveGoal: vi.fn(),
  onAddGoal: vi.fn(),
  onForgetAll: vi.fn(),
  onSpeak: vi.fn(),
  speaking: null,
  onRetry: vi.fn(),
  busy: false,
};

describe("What Alphonso remembers: the page always has its h1", () => {
  it.each(["loading", "error"] as const)("while %s, the heading is still there", (kind) => {
    render(<MemoryScreen view={{ kind }} actions={actions} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "What Alphonso remembers" }),
    ).toBeInTheDocument();
  });
});
