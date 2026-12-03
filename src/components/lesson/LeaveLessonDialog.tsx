import { DsButton } from "@/components/ds/Blocks";
import { LESSON_LEAVE_COPY, type LeaveCopy } from "../../lib/lesson-leave-copy";
import { Modal } from "../Modal";

/**
 * "Leave this lesson?": asked when the learner closes a lesson they have already answered questions in, so one stray
 * tap on the X does not throw the run away. Escape and the backdrop both mean "keep going" (the safe answer).
 * The placement test asks the same way with its own words (`copy`).
 */
export function LeaveLessonDialog({
  onStay,
  onLeave,
  copy = LESSON_LEAVE_COPY,
}: {
  onStay: () => void;
  onLeave: () => void;
  copy?: LeaveCopy;
}) {
  return (
    <Modal
      labelledBy="leave-lesson-title"
      describedBy="leave-lesson-body"
      onEscape={onStay}
      onBackdrop={onStay}
      className="relative grid max-h-[92dvh] w-full max-w-[430px] gap-3 overflow-y-auto rounded-t-[28px] bg-ds-surface px-5 pb-6 pt-5 shadow-[var(--ds-shadow-sheet)] outline-none sm:rounded-[28px]"
    >
      <h2 id="leave-lesson-title" className="ds-type-title text-ds-ink">
        {copy.title}
      </h2>
      <p id="leave-lesson-body" className="ds-type-body text-ds-ink-soft">
        {copy.body}
      </p>
      <DsButton full onClick={onStay}>
        {copy.stay}
      </DsButton>
      <DsButton variant="secondary" full onClick={onLeave}>
        {copy.leave}
      </DsButton>
    </Modal>
  );
}
