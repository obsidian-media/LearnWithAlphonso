import { COURSES, type Course } from "@/data/course-meta";
import { startJourney } from "@/lib/journey-api";
import type { UseJourney } from "@/lib/use-journey";
import { localToday } from "@/lib/rehearsal-dates";
import { BackPill } from "../ds/Blocks";
import { dsButtonClass } from "../ds/buttons";
import { JourneyHome } from "./JourneyHome";
import { JourneyPick } from "./JourneyPick";
import { errorText, journeyText } from "./journey-text";

const courseLabel = (id: Course) => COURSES.find((c) => c.id === id)?.label ?? id;

/**
 * The /journey screen for one read of the journey state. Exactly one of:
 *  - a skeleton while the read is loading (never the pick list);
 *  - an error with a retry when the read failed (never "start a journey": a failed read is not "no journey");
 *  - nothing when journeys are off for the account;
 *  - the Journey home for the learner's journey in this course (the step to open comes from `step`, a KEY);
 *  - a note to switch course when their journey is in another one;
 *  - the pick list when they have none and a journey is available.
 */
export function JourneyScreen({
  course,
  status,
  state,
  refetch,
  step,
}: {
  course: Course;
  status: UseJourney["status"];
  state: UseJourney["state"];
  refetch: UseJourney["refetch"];
  step: string | null;
}) {
  if (status === "loading") {
    return (
      <div data-journey-skeleton="" aria-busy="true" className="animate-pulse space-y-3 px-4 pt-6">
        <div className="h-8 w-2/3 rounded-xl border border-ds-line bg-ds-sunk" />
        <div className="h-36 rounded-3xl border border-ds-line bg-ds-sunk" />
        <div className="h-20 rounded-2xl border border-ds-line bg-ds-sunk" />
        <div className="h-20 rounded-2xl border border-ds-line bg-ds-sunk" />
      </div>
    );
  }

  if (status === "error" || !state) {
    return (
      <div data-journey-error="" className="px-4 pt-4">
        <BackPill to="/learn" label="Back to Learn">
          Learn
        </BackPill>
        <p role="alert" className="mt-4 ds-type-footnote text-ds-ink">
          {journeyText("error_load")}
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className={`${dsButtonClass("secondary")} mt-3`}
        >
          {journeyText("retry")}
        </button>
      </div>
    );
  }

  if (!state.enabled) return null;

  const j = state.journey;
  if (j && j.course === course) {
    return <JourneyHome state={state} journey={j} pinnedStep={step} refetch={refetch} />;
  }

  const other = state.otherCourseJourney ?? (j ? { course: j.course, title: j.title } : null);
  if (other) {
    const label = courseLabel(other.course);
    return (
      <div data-journey-other-course="" className="px-4 pt-4">
        <BackPill to="/learn" label="Back to Learn">
          Learn
        </BackPill>
        <p className="mt-4 ds-type-footnote text-ds-ink">
          {journeyText("card_other_course", { course: label })}
        </p>
      </div>
    );
  }

  if (state.available.length === 0) {
    return (
      <div data-journey-none="" className="px-4 pt-4">
        <BackPill to="/learn" label="Back to Learn">
          Learn
        </BackPill>
        <p className="mt-4 ds-type-footnote text-ds-ink">{journeyText("error_unknown_template")}</p>
      </div>
    );
  }

  return (
    <JourneyPick
      available={state.available}
      pro={state.pro}
      today={localToday()}
      onStart={async (templateId, anchorDate) => {
        const r = await startJourney(templateId, anchorDate);
        if (!r.ok) return errorText(r.error);
        await refetch();
        return null;
      }}
    />
  );
}
