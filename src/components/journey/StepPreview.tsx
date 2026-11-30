import type { JourneyStepOut } from "@/lib/journey-api";
import { STAGES, STAGE_LABELS } from "@/lib/rehearsal-rules";
import { AiLabel } from "../AiLabel";
import { journeyText, varietyLabel } from "./journey-text";

/** How many of a step's phrases the preview shows (the rest arrive with the rehearsal itself). */
const PHRASES_SHOWN = 3;

/**
 * What a step holds before it is started. A rehearsal step that has no rehearsal yet shows the server's `preview`: the
 * step's note, who the learner will talk to, the three stage goals and the first phrases with their plain-English
 * meanings, and says which variety of the language it is practised in. A lesson step shows its three lessons' progress.
 * Anything else (a finished or skipped step, or a step whose rehearsal is open) shows nothing: the one action is
 * Continue. Words come from the server's preview and the shared journey copy; nothing is derived here.
 */
export function StepPreview({
  step,
  variety,
  lang,
}: {
  step: JourneyStepOut;
  variety: string;
  /** The language tag of the phrases (the journey's course), so a screen reader says them in that language. */
  lang?: string;
}) {
  if (step.status === "done" || step.status === "skipped") return null;

  if (step.kind === "lesson") {
    if (!step.lessons) return null;
    return (
      <div
        data-step-preview="lesson"
        className="flex flex-col gap-1 rounded-2xl border border-ds-line bg-ds-card p-3.5"
      >
        <h3 className="ds-type-headline font-extrabold text-ds-ink">
          {journeyText("step_lessons_heading")}
        </h3>
        <p className="ds-type-footnote text-ds-ink-soft">
          {journeyText("step_lessons_progress", { n: step.lessons.done })}
        </p>
      </div>
    );
  }

  const p = step.rehearsalId === null ? step.preview : null;
  if (!p) return null;
  const label = varietyLabel(variety);
  return (
    <div
      data-step-preview="rehearsal"
      className="flex flex-col gap-3 rounded-2xl border border-ds-line bg-ds-card p-3.5"
    >
      <div>
        <p className="ds-type-footnote text-ds-ink">{p.note}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2 ds-type-footnote text-ds-ink-soft">
          <span>{journeyText("step_talking_to", { role: p.counterpart })}</span>
          <AiLabel />
        </p>
      </div>

      {p.stageGoals.length > 0 ? (
        <ol className="flex flex-col gap-1.5">
          {p.stageGoals.slice(0, STAGES.length).map((goal, i) => (
            <li key={STAGES[i]} className="ds-type-footnote text-ds-ink">
              <b>{STAGE_LABELS[STAGES[i]]}</b>
              <span className="text-ds-ink-soft">{`: ${goal}`}</span>
            </li>
          ))}
        </ol>
      ) : null}

      {p.phrases.length > 0 ? (
        <div>
          <h3 className="ds-type-footnote font-extrabold text-ds-ink">
            {journeyText("step_phrases_heading")}
          </h3>
          <ul className="mt-1 flex flex-col gap-1.5">
            {p.phrases.slice(0, PHRASES_SHOWN).map((ph) => (
              <li key={ph.text} className="ds-type-footnote">
                <span lang={lang} className="font-semibold text-ds-ink">
                  {ph.text}
                </span>
                <span className="block text-ds-ink-soft">{ph.meaning}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {label ? (
        <p className="ds-type-caption text-ds-ink-soft">
          <b className="text-ds-choice">{label}.</b> {journeyText("step_variety_note")}
        </p>
      ) : null}
    </div>
  );
}
