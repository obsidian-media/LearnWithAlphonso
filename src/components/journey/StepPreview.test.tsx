// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import fixtures from "../../../tests/fixtures/journey-api.json";
import copy from "../../../tests/fixtures/journey-copy.json";
import { parseJourneyState, type JourneyStepOut } from "@/lib/journey-api";
import { StepPreview } from "./StepPreview";

type Name = Exclude<keyof typeof fixtures, "_about" | "appConfig" | "startStep" | "errors">;
const steps = (name: Name): JourneyStepOut[] => {
  const s = parseJourneyState(fixtures[name]);
  if (!s?.journey) throw new Error(`fixture ${name} has no journey`);
  return s.journey.steps;
};
const step = (name: Name, key: string) => {
  const s = steps(name).find((x) => x.key === key);
  if (!s) throw new Error(`no step ${key} in ${name}`);
  return s;
};

describe("StepPreview: a step that has not been started", () => {
  it("shows the note, who you talk to, the three stage goals, the first phrases with meanings and the variety line", () => {
    const s = step("active_dated", "clinic");
    const { container } = render(<StepPreview step={s} variety="fr-CA" lang="fr-FR" />);
    expect(screen.getByText(s.preview!.note)).toBeInTheDocument();
    expect(
      screen.getByText(copy.step_talking_to.replace("{role}", s.preview!.counterpart)),
    ).toBeInTheDocument();
    // The tutor on this surface is labelled an AI.
    expect(container.querySelector("[data-ai-label]")).not.toBeNull();
    for (const goal of s.preview!.stageGoals) expect(container).toHaveTextContent(goal);
    for (const p of s.preview!.phrases) {
      expect(screen.getByText(p.text)).toBeInTheDocument();
      expect(screen.getByText(p.meaning)).toBeInTheDocument();
    }
    expect(screen.getByText(copy.step_phrases_heading)).toBeInTheDocument();
    expect(container).toHaveTextContent(copy.variety_fr_ca);
    expect(container).toHaveTextContent(copy.step_variety_note);
    // The phrases are spoken in the course language.
    expect(screen.getByText(s.preview!.phrases[0].text)).toHaveAttribute("lang", "fr-FR");
  });

  it("says Spanish from Spain for the Spain journey's variety, and nothing for a variety it does not know", () => {
    const s = step("active_dated", "clinic");
    const { container, rerender } = render(<StepPreview step={s} variety="es-ES" />);
    expect(container).toHaveTextContent(copy.variety_es_es);
    rerender(<StepPreview step={s} variety="xx-XX" />);
    expect(container).not.toHaveTextContent(copy.step_variety_note);
    expect(container).toHaveTextContent(s.preview!.note);
  });

  it("is shown the same for the free step, a Pro step (Pro false) and when Pro is unknown: it never gates a preview", () => {
    for (const name of ["free_pro_false", "pro_null"] as const) {
      for (const s of steps(name).filter((x) => x.kind === "rehearsal" && x.preview)) {
        const { container, unmount } = render(<StepPreview step={s} variety="fr-CA" />);
        expect(container).toHaveTextContent(s.preview!.note);
        expect(container.textContent).not.toMatch(/Pro|unlock|locked/i);
        unmount();
      }
    }
  });

  it("shows nothing once its rehearsal exists (the one action is Continue), and nothing for done or skipped steps", () => {
    expect(
      render(<StepPreview step={step("active_dated", "counter")} variety="fr-CA" />).container,
    ).toBeEmptyDOMElement();
    expect(
      render(<StepPreview step={step("complete", "place")} variety="fr-CA" />).container,
    ).toBeEmptyDOMElement();
    expect(
      render(<StepPreview step={step("complete", "clinic")} variety="fr-CA" />).container,
    ).toBeEmptyDOMElement();
  });

  it("a step whose rehearsal was deleted (rehearsalId back to null) shows the preview again, not another step", () => {
    const gone = { ...step("active_dated", "counter"), rehearsalId: null };
    // The server sends a preview for a step with no rehearsal; with none to show, the preview renders nothing rather
    // than another step's content.
    const { container } = render(<StepPreview step={gone} variety="fr-CA" />);
    expect(container).toBeEmptyDOMElement();
    const withPreview = { ...gone, preview: step("active_dated", "clinic").preview };
    const again = render(<StepPreview step={withPreview} variety="fr-CA" />);
    expect(again.container).toHaveTextContent(withPreview.preview!.note);
  });

  it("a lesson step shows its three lessons and how many are done", () => {
    const s = step("active_dated", "chat");
    const { container } = render(<StepPreview step={s} variety="fr-CA" />);
    expect(container).toHaveTextContent(copy.step_lessons_heading);
    expect(container).toHaveTextContent(
      copy.step_lessons_progress.replace("{n}", String(s.lessons!.done)),
    );
    expect(container.querySelector("[data-step-preview='rehearsal']")).toBeNull();
  });

  it("contains no fake urgency and no readiness number", () => {
    const { container } = render(
      <StepPreview step={step("active_dated", "clinic")} variety="fr-CA" />,
    );
    expect(container.textContent).not.toMatch(/limited|hurry|only \d|countdown|\d+\s?%|ready/i);
  });
});
