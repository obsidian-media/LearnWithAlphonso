import { Link } from "@tanstack/react-router";
import type { RehearsalJourney } from "@/lib/rehearsal-api";
import { journeyText } from "./journey-text";

const LINK =
  "inline-flex min-h-11 items-center rounded-full px-3 ds-type-footnote font-bold text-ds-brand underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-choice";

/**
 * The strip on top of a journey step's plan: which journey and step this rehearsal is, and the way back. It reads the
 * OPEN rehearsal's own `journey` field (never "the first active"), and "Back to journey" pins that step by its key, so
 * the journey home opens on the step the learner came from.
 */
export function JourneyBanner({ journey }: { journey: RehearsalJourney }) {
  return (
    <div
      data-journey-banner=""
      className="mx-5 mt-4 flex flex-wrap items-center justify-between gap-x-3 rounded-xl bg-ds-sunk px-3 py-1"
    >
      <p className="ds-type-footnote font-semibold text-ds-ink">
        {journeyText("banner_step", {
          title: journey.title,
          n: journey.position,
          total: journey.total,
        })}
      </p>
      <Link to="/journey" search={{ step: journey.stepKey }} className={LINK}>
        {journeyText("banner_back")}
      </Link>
    </div>
  );
}

/** The plan's footer line for a journey step: what finishing a stage does, and what is never kept. */
export function JourneyFooterNote() {
  return (
    <p data-journey-footer="" className="ds-type-caption text-ds-ink-soft">
      {journeyText("banner_footer")}
    </p>
  );
}
