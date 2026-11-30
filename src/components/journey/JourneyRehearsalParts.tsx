import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { ActiveRehearsal } from "@/lib/rehearsal-api";
import { JourneyBanner, JourneyFooterNote } from "./JourneyBanner";
import { journeyText } from "./journey-text";

/**
 * Everything the rehearsal screens say or draw ONLY for a journey step, in one module. The rehearsal screens load it
 * lazily (see rehearsal/journey-lazy.tsx), so a learner whose journeys are off never downloads it or the journey copy.
 */
export { JourneyBanner, JourneyFooterNote };

/** " · from your journey", after the date on a journey step's plan. */
export function JourneyDateFrom() {
  return <>{` · ${journeyText("date_from_journey")}`}</>;
}

/** The plan's date control for a journey step: the date is the journey's, changed there. */
export function JourneyChangeDateLink({
  stepKey,
  className,
}: {
  stepKey: string;
  className: string;
}) {
  return (
    <Link to="/journey" search={{ step: stepKey }} className={className}>
      {journeyText("date_change_journey")}
    </Link>
  );
}

/** What deleting a step's rehearsal also does. */
export function JourneyDeleteNote() {
  return (
    <p className="basis-full ds-type-caption text-ds-ink-soft">
      {journeyText("step_delete_confirm")}
    </p>
  );
}

/**
 * The Rehearse list's "Your journey" section: at most two cards in journey order (never the server's date order), each
 * tagged with its journey and step, and the way to all steps. `renderCard` is the list's own card.
 */
export function JourneyListSection({
  rows,
  renderCard,
}: {
  rows: ActiveRehearsal[];
  renderCard: (a: ActiveRehearsal, tag: string) => ReactNode;
}) {
  const shown = [...rows]
    .sort((a, b) => a.rehearsal.journey!.position - b.rehearsal.journey!.position)
    .slice(0, 2);
  if (shown.length === 0) return null;
  return (
    <section
      aria-label={journeyText("rehearse_section")}
      data-journey-section=""
      className="flex flex-col gap-2"
    >
      <h2 className="ds-type-headline font-semibold text-ds-ink">
        {journeyText("rehearse_section")}
      </h2>
      <ul className="flex flex-col gap-3">
        {shown.map((a) => {
          const j = a.rehearsal.journey!;
          return renderCard(
            a,
            journeyText("rehearse_tag", { title: j.title, n: j.position, total: j.total }),
          );
        })}
      </ul>
      <Link
        to="/journey"
        className="inline-flex min-h-11 items-center self-start ds-type-footnote font-semibold text-ds-brand underline"
      >
        {journeyText("rehearse_see_all")}
      </Link>
    </section>
  );
}
