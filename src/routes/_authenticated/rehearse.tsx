import { createFileRoute } from "@tanstack/react-router";
import { MobileFrame } from "../../components/AppShell";
import { AiConsentGate } from "../../components/AiConsentGate";
import { RehearsePage } from "../../components/rehearsal/RehearsePage";
import { useProgress } from "../../lib/progress";
import { isRehearsalId } from "../../lib/rehearsal-rules";

/** A journey step key as the journey templates write them: short, lower-case, no spaces. Anything else is not a key. */
const STEP_KEY = /^[a-z0-9][a-z0-9_-]{0,39}$/;

export const Route = createFileRoute("/_authenticated/rehearse")({
  component: RehearseRoute,
  // `id` opens that rehearsal's plan (the pinned item and the Learn card link here); anything else is the list. `step` is
  // the journey step KEY a journey link came from: it only matters (and only when journeys are on) if that plan is gone.
  validateSearch: (search: Record<string, unknown>): { id?: string; step?: string } => {
    const out: { id?: string; step?: string } = {};
    if (typeof search.id === "string" && isRehearsalId(search.id)) out.id = search.id;
    if (out.id && typeof search.step === "string" && STEP_KEY.test(search.step))
      out.step = search.step;
    return out;
  },
  head: () => ({
    meta: [
      { title: "Rehearse a real conversation — Alphonso" },
      {
        name: "description",
        content: "Practise a real upcoming conversation with Alphonso in three short stages.",
      },
    ],
  }),
});

function RehearseRoute() {
  const course = useProgress((s) => s.course);
  const { id, step } = Route.useSearch();
  return (
    <MobileFrame>
      <AiConsentGate backTo="/learn">
        {/* Keyed by course and id: switching course shows that course's rehearsals, a link opens its plan. */}
        <RehearsePage
          key={`${course}:${id ?? ""}`}
          course={course}
          initialId={id ?? null}
          fromStep={step ?? null}
        />
      </AiConsentGate>
    </MobileFrame>
  );
}
