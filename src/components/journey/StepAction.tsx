import { Link } from "@tanstack/react-router";
import type { JourneyStepOut } from "@/lib/journey-api";
import { dsButtonClass } from "../ds/buttons";
import { journeyText } from "./journey-text";

/**
 * The one thing a step offers: Continue (its rehearsal is open: the link carries that rehearsal's own id), Open lesson,
 * or Start (the request pins the step by key; the server decides whether the learner may). Start is never disabled by
 * the client's own read of Pro, so an unknown Pro state cannot lock anyone out. Nothing at all for a finished or
 * skipped step.
 */
export function StepAction({
  step,
  early = false,
  busy,
  onStart,
  className,
}: {
  step: JourneyStepOut;
  /** Start is offered before its practice date: "Start early". */
  early?: boolean;
  busy: boolean;
  onStart: (step: JourneyStepOut) => void;
  className?: string;
}) {
  const cls = className ?? dsButtonClass("primary");
  if (step.status === "done" || step.status === "skipped") return null;

  if (step.kind === "lesson") {
    const id = step.lessons?.nextLessonId;
    return id ? (
      <Link to="/lesson/$id" params={{ id }} className={cls}>
        {journeyText("step_open_lesson")}
      </Link>
    ) : null;
  }
  if (step.rehearsalId) {
    return (
      <Link to="/rehearse" search={{ id: step.rehearsalId, step: step.key }} className={cls}>
        {journeyText("home_continue")}
      </Link>
    );
  }
  return (
    <button type="button" disabled={busy} onClick={() => onStart(step)} className={cls}>
      {journeyText(early ? "home_start_early" : "step_start")}
    </button>
  );
}
