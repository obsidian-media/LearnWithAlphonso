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

function Loaded({ course, step }: { course: Course; step: string | null }) {
  const j = useJourney(course);
  return <JourneyScreen course={course} {...j} step={step} />;
}

function JourneyRoute() {
  const course = useProgress((s) => s.course);
  const { step } = Route.useSearch();
  const flag = useJourneysFlag();
  return (
    // No right panel: the Journey home draws its own two columns.
    <MobileFrame panel={null}>
      {flag === "off" ? (
        // Journeys are off here: nothing journey-related, and no request for the journey state was made.
        <Navigate to="/learn" replace />
      ) : flag === "loading" ? (
        <div
          data-journey-skeleton=""
          aria-busy="true"
          className="animate-pulse space-y-3 px-4 pt-6"
        >
          <div className="h-8 w-2/3 rounded-xl bg-ds-sunk" />
          <div className="h-36 rounded-3xl bg-ds-sunk" />
        </div>
      ) : (
        // Keyed by course: a different course is a different journey read.
        <Loaded key={course} course={course} step={step ?? null} />
      )}
    </MobileFrame>
  );
}
