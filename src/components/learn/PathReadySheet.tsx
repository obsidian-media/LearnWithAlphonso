import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import type { Course } from "@/data/courses";
import { Modal } from "@/components/Modal";
import { dsButtonClass } from "@/components/ds/buttons";
import { saveGoal } from "@/lib/learning-goal-client";
import type { PathLoad } from "@/lib/learning-path-client";
import { useOptionalAiConsent } from "@/lib/ai-consent-context";
import { useNamePromptBlocking, useNamePromptHeld } from "@/lib/name-prompt-gate";
import { useProgress } from "@/lib/progress";

/**
 * "Your path is ready", once. The suggested goal (what it was built from, and the two ways to answer it) used to be a
 * card at the top of Learn until it was accepted; it is now a sheet that opens the first time Learn is seen with a
 * suggested goal, and then stays out of the way. "Looks good" saves the goal; "Change target" opens the planner; closing
 * it any other way is a "later". Whichever way it is answered, this device remembers (per course), so it does not come
 * back on the next visit. The suggestion itself is not lost: My path (/path) still offers it.
 */
const seenKey = (course: Course) => `lwa.pathReadySeen.v1.${course}`;

function readSeen(course: Course): boolean {
  try {
    return localStorage.getItem(seenKey(course)) === "1";
  } catch {
    return false;
  }
}
function writeSeen(course: Course): void {
  try {
    localStorage.setItem(seenKey(course), "1");
  } catch {
    // Private mode: the sheet may open again on the next visit; harmless.
  }
}

export function PathReadySheet({
  course,
  path: { state, reload },
}: {
  course: Course;
  /** Learn's one read of the path (passed down, so the page does not fetch it twice). */
  path: { state: PathLoad; reload: () => void | Promise<void> };
}) {
  const [closedFor, setClosedFor] = useState<Course | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const titleId = useId();
  // Never two modals: the name prompt (and the first run's own screens, which hold it back) go first, and a brand
  // new learner has just met the app, so the sheet waits until they have finished a lesson.
  const nameBlocking = useNamePromptBlocking();
  const nameHeld = useNamePromptHeld();
  // The AI consent sheet is a modal too: it goes first when it is open or asked for.
  const consentOpen = useOptionalAiConsent()?.sheetOpen ?? false;
  const hasLesson = useProgress((s) => s.hydrated && s.completedLessons.length > 0);
  if (!hasLesson || nameBlocking || nameHeld || consentOpen) return null;
  if (state.kind !== "ready" || !state.path.goal.suggested) return null;
  if (closedFor === course || readSeen(course)) return null;
  const path = state.path;

  const close = () => {
    writeSeen(course);
    setClosedFor(course);
  };
  async function accept() {
    setSaving(true);
    setFailed(false);
    try {
      await saveGoal(course, path.progress.targetLevel, path.progress.targetDate);
      void reload();
      close();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      labelledBy={titleId}
      onEscape={close}
      onBackdrop={close}
      className="relative grid max-h-[92dvh] w-full max-w-[430px] gap-2 overflow-y-auto rounded-t-[28px] bg-ds-surface px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-3 text-ds-ink shadow-[var(--ds-shadow-sheet)] outline-none sm:rounded-[28px]"
    >
      <span aria-hidden="true" className="mx-auto mb-1 block h-1.5 w-10 rounded-full bg-ds-line" />
      <span className="ds-type-overline text-ds-right-ink">Your path is ready</span>
      <h2 id={titleId} className="font-display text-2xl font-extrabold">
        {path.goalLabel}
      </h2>
      <p className="text-sm text-ds-ink-soft">{path.goal.built}</p>
      <div className="mt-3 grid gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => void accept()}
          className={dsButtonClass("primary", { full: true })}
        >
          Looks good
        </button>
        <Link
          to="/path/build"
          onClick={close}
          className={dsButtonClass("secondary", { full: true })}
        >
          Change target
        </Link>
      </div>
      {failed ? (
        <p role="alert" className="text-xs font-medium text-ds-wrong-ink">
          Couldn&apos;t save that. Try again.
        </p>
      ) : null}
    </Modal>
  );
}
