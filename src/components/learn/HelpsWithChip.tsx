import type { Course } from "@/data/course-meta";
import type { JourneyState } from "@/lib/journey-api";
import { JourneyLink } from "./JourneyLink";
import { journeyText } from "./journey-learn-copy";

/**
 * "Helps with: Bank account" on a unit, for a unit id the server lists in `helpsWith`. It only adds a chip: the unit
 * list and its order are never changed. Renders nothing when journeys are off, the state is unknown, the journey is in
 * another course, or the unit is not listed.
 */
export function HelpsWithChip({
  unitId,
  course,
  state,
}: {
  unitId: string;
  course: Course;
  state: JourneyState | null;
}) {
  if (!state || !state.enabled) return null;
  const j = state.journey;
  if (!j || j.course !== course) return null;
  const titles = j.helpsWith[unitId];
  if (!titles || titles.length === 0) return null;
  // Pin the step by key: the first listed title's step, never "the next one".
  const step = j.steps.find((s) => s.title === titles[0]);
  return (
    <div className="px-3.5 pb-2">
      <JourneyLink
        step={step?.key}
        className="inline-flex min-h-11 items-center rounded-full bg-ds-action-tint px-3 ds-type-footnote font-bold text-ds-action-text [overflow-wrap:anywhere]"
      >
        {journeyText("unit_helps_with", { step: titles.join(", ") })}
      </JourneyLink>
    </div>
  );
}
