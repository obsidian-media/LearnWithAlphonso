import type { JourneyOut } from "./journey-api";
import { buildShareView, type JourneyShareView } from "./journey-share";
import { findJourneyTemplate } from "./journey-templates";

export type ShareInclude = { stages: boolean; phrases: boolean; dates: boolean };

/**
 * What a viewer would see right now, for the share sheet's preview. It runs the SAME pure function the public page uses
 * (`buildShareView`) over the journey the screen already holds, so the preview cannot say anything the page will not (and
 * the other way round): same fixed text, same five-phrase cap, dates only when switched on, stages or the total. Null for a
 * template this build no longer has (nothing is guessed).
 */
export function sharePreview(
  journey: JourneyOut,
  label: string,
  include: ShareInclude,
): JourneyShareView | null {
  const template = findJourneyTemplate(journey.templateId);
  if (!template) return null;
  return buildShareView(
    {
      label,
      template_id: journey.templateId,
      anchor_date: include.dates ? journey.anchorDate : null,
      include_stages: include.stages,
      include_phrases: include.phrases,
      steps: journey.steps
        .filter((s) => s.kind === "rehearsal")
        .map((s) => ({
          key: s.key,
          stages_done: s.stagesDone,
          // A step counts as started once it has a rehearsal, has stages, or is done (the server reads the same facts).
          started: s.rehearsalId !== null || s.stagesDone > 0 || s.status === "done",
        })),
    },
    template,
  );
}
