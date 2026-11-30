import { createFileRoute, Navigate } from "@tanstack/react-router";
import { MobileFrame } from "../../components/AppShell";
import { JourneyScreen } from "../../components/journey/JourneyScreen";
import type { Course } from "../../data/course-meta";
import { useJourney } from "../../lib/use-journey";
import { useJourneysFlag } from "../../lib/use-journeys-flag";
import { useProgress } from "../../lib/progress";

/** A step key as the journey templates write them: short, lower-case, no spaces. Anything else is not a key. */
const STEP_KEY = /^[a-z0-9][a-z0-9_-]{0,39}$/;

export const Route = createFileRoute("/_authenticated/journey")({
  component: JourneyRoute,
  // `step` pins the step to open BY KEY (the Learn card and chips link here). Anything else is the journey home; an
  // unknown key is handled by the screen (it opens the home, never "the first step").
  validateSearch: (search: Record<string, unknown>): { step?: string } =>
    typeof search.step === "string" && STEP_KEY.test(search.step) ? { step: search.step } : {},
  head: () => ({ meta: [{ title: "Your journey — Alphonso" }] }),
});

function Loaded({
  course,
  step,
  enabled,
}: {
  course: Course;
  step: string | null;
  enabled: boolean;
}) {
  // `enabled` is this account's switch: until it says yes there is no /api/journey request, and the screen shows its skeleton.
  const j = useJourney(course, { enabled });
  return <JourneyScreen course={course} {...j} step={step} />;
}

function JourneyRoute() {
  const course = useProgress((s) => s.course);
  const { step } = Route.useSearch();
  const flag = useJourneysFlag({ settle: true });
  return (
    // No right panel: the Journey home draws its own two columns.
    <MobileFrame panel={null}>
      {flag.on === false ? (
        // Journeys are off for this account (or the switch could not be read): back to Learn, nothing requested.
        <Navigate to="/learn" replace />
      ) : (
        // Keyed by account and course: a different account or course is a different journey read. While the switch
        // is still loading (null) the screen shows its skeleton and nothing is requested.
        <Loaded
          key={`${flag.userId ?? ""}:${course}`}
          course={course}
          step={step ?? null}
          enabled={flag.on === true}
        />
      )}
    </MobileFrame>
  );
}
