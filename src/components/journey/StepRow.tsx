import { forwardRef } from "react";
import type { JourneyStepOut } from "@/lib/journey-api";
import { shortDay } from "@/lib/rehearsal-dates";
import { journeyText, statusLine } from "./journey-text";

export type StepChip = "free" | "pro" | null;

const CHIP = "rounded-full px-2.5 py-0.5 ds-type-caption font-bold";

/**
 * One row of "Your steps, in order". The button's name is its words: the title, then where it stands ("Done",
 * "2 of 3 stages done", "Practise from Thu 3 Dec"), so a screen reader never depends on the tick or the colour.
 * `chip` is decided by the caller from the three-valued Pro read: it is null while Pro is unknown.
 */
export const StepRow = forwardRef<
  HTMLButtonElement,
  {
    step: JourneyStepOut;
    chip: StepChip;
    selected: boolean;
    panelId: string;
    onSelect: () => void;
  }
>(function StepRow({ step, chip, selected, panelId, onSelect }, ref) {
  const done = step.status === "done";
  return (
    <button
      ref={ref}
      type="button"
      onClick={onSelect}
      aria-expanded={selected}
      aria-controls={panelId}
      aria-current={step.status === "current" ? "step" : undefined}
      data-step-key={step.key}
      className={`flex min-h-11 w-full gap-3 rounded-2xl border-2 bg-ds-card p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-choice ${
        selected || step.status === "current" ? "border-ds-choice" : "border-ds-line"
      }`}
    >
      <span
        aria-hidden="true"
        className={`grid size-[30px] shrink-0 place-items-center rounded-full border-2 ds-type-footnote font-extrabold ${
          done
            ? "border-ds-right bg-ds-right text-ds-on-right"
            : step.status === "current"
              ? "border-ds-choice bg-ds-choice-tint text-ds-choice"
              : "border-ds-line bg-ds-sunk text-ds-ink-soft"
        }`}
      >
        {done ? "✓" : step.position}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block ds-type-footnote font-bold text-ds-ink">{step.title}</span>
        <span className="block ds-type-caption text-ds-ink-soft">
          {statusLine(step)}
          {step.around ? (
            <>
              {" · "}
              {journeyText("status_real_thing", { date: shortDay(step.around) })}
            </>
          ) : null}
        </span>
        <span className="mt-1.5 flex flex-wrap gap-1.5">
          <span className={`${CHIP} bg-ds-choice-tint text-ds-choice`}>
            {journeyText(step.kind === "lesson" ? "tag_lesson" : "tag_rehearsal")}
          </span>
          {chip === "pro" ? (
            <span className={`${CHIP} bg-ds-action-tint text-ds-action-text`}>
              {journeyText("chip_pro")}
            </span>
          ) : null}
          {chip === "free" ? (
            <span className={`${CHIP} bg-ds-right-tint text-ds-right-ink`}>
              {journeyText("chip_free")}
            </span>
          ) : null}
        </span>
      </span>
    </button>
  );
});
