import { createFileRoute } from "@tanstack/react-router";
import { MobileFrame } from "../../components/AppShell";
import { AiConsentGate } from "../../components/AiConsentGate";
import { RehearsePage } from "../../components/rehearsal/RehearsePage";
import { useProgress } from "../../lib/progress";
import { isRehearsalId } from "../../lib/rehearsal-rules";

export const Route = createFileRoute("/_authenticated/rehearse")({
  component: RehearseRoute,
  // `id` opens that rehearsal's plan (the pinned item and the Learn card link here); anything else is the list.
  validateSearch: (search: Record<string, unknown>): { id?: string } =>
    typeof search.id === "string" && isRehearsalId(search.id) ? { id: search.id } : {},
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
  const { id } = Route.useSearch();
  return (
    <MobileFrame>
      <AiConsentGate backTo="/learn">
        {/* Keyed by course and id: switching course shows that course's rehearsals, a link opens its plan. */}
        <RehearsePage key={`${course}:${id ?? ""}`} course={course} initialId={id ?? null} />
      </AiConsentGate>
    </MobileFrame>
  );
}
