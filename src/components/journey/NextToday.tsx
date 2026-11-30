import type { JourneyOut, JourneyStepOut } from "@/lib/journey-api";
import { STAGE_LABELS, STAGES } from "@/lib/rehearsal-rules";
import { shortDay } from "@/lib/rehearsal-dates";
import { AiLabel } from "../AiLabel";
import { dsButtonClass } from "../ds/buttons";
import { StepAction } from "./StepAction";
import { journeyText } from "./journey-text";

const HERO = "flex items-end gap-3 overflow-hidden rounded-3xl bg-ds-hero p-4 text-ds-on-hero";
const KICK = "ds-type-caption font-bold uppercase tracking-wide text-ds-on-hero-kick";
const ART = "h-[130px] w-auto max-w-[38%] shrink-0 object-contain";
const HERO_BTN = `${dsButtonClass("primary")} mt-3`;

/**
 * The "Next today" card. It names the step the SERVER says is next (`journey.next.stepKey`), found by key: when that
 * key is not in the list it draws nothing, never "the first step that is not done". A step the learner has already
 * opened is always Continue; an unopened step that is not due says "Nothing due today" and offers "Start early".
 */
export function NextToday({
  journey,
  busy,
  onStart,
}: {
  journey: JourneyOut;
  busy: boolean;
  onStart: (step: JourneyStepOut) => void;
}) {
  if (journey.next.state === "complete") {
    return (
      <section aria-labelledby="nt-t" data-next-today="complete" className={HERO}>
        <div className="min-w-0 flex-1">
          <h2 id="nt-t" className="font-display ds-type-title font-extrabold">
            {journeyText("home_complete_title")}
          </h2>
          <p className="mt-1 ds-type-footnote text-ds-on-hero-soft">
            {journeyText("home_complete_body")}
          </p>
        </div>
        <img src="/mascots/alphonso-levelup-cheer.webp" alt="" className={ART} />
      </section>
    );
  }

  const step = journey.next.stepKey
    ? (journey.steps.find((s) => s.key === journey.next.stepKey) ?? null)
    : null;
  if (!step) return null;

  const started = step.rehearsalId !== null || step.stagesDone > 0;
  const due = journey.next.state === "due" || started;

  if (!due) {
    return (
      <section aria-labelledby="nt-t" data-next-today="not-due" className={HERO}>
        <div className="min-w-0 flex-1">
          <h2 id="nt-t" className="font-display ds-type-title font-extrabold">
            {journeyText("home_nothing_due")}
          </h2>
          <p className="mt-1 ds-type-footnote text-ds-on-hero-soft">
            {step.from
              ? journeyText("home_not_due", { step: step.title, date: shortDay(step.from) })
              : step.title}
          </p>
          <StepAction step={step} early busy={busy} onStart={onStart} className={HERO_BTN} />
        </div>
        <img src="/mascots/alphonso-reading-book.webp" alt="" className={ART} />
      </section>
    );
  }

  const stage = STAGE_LABELS[STAGES[Math.min(step.stagesDone, 2)]];
  return (
    <section aria-labelledby="nt-t" data-next-today="due" className={HERO}>
      <div className="min-w-0 flex-1">
        <p className={KICK}>{journeyText("home_next_today")}</p>
        <h2 id="nt-t" className="mt-1 font-display ds-type-title font-extrabold">
          {step.title}
        </h2>
        <p className="mt-1 ds-type-footnote text-ds-on-hero-soft">
          {step.kind === "lesson"
            ? journeyText("step_lessons_progress", { n: step.lessons?.done ?? 0 })
            : journeyText("home_stage_line", { n: Math.min(step.stagesDone, 2) + 1, stage })}
        </p>
        <p className="mt-1.5">
          <AiLabel />
        </p>
        <StepAction step={step} busy={busy} onStart={onStart} className={HERO_BTN} />
      </div>
      <img src="/mascots/alphonso-phone-call.webp" alt="" className={ART} />
    </section>
  );
}
