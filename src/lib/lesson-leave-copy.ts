/**
 * What the "Leave this lesson?" and "Leave the placement test?" confirmations say, and the out-of-hearts "Not now".
 * The iPhone and Android apps carry the same words (LessonLeaveCopy.swift, LessonLeaveCopy.kt);
 * tests/fixtures/lesson-leave-copy.json is the one copy every platform's test reads, so they cannot drift.
 */
export interface LeaveCopy {
  title: string;
  body: string;
  stay: string;
  leave: string;
}

export const LESSON_LEAVE_COPY: LeaveCopy = {
  title: "Leave this lesson?",
  body: "You will lose your progress in this lesson. Anything you got wrong still comes back in Review.",
  stay: "Keep going",
  leave: "Leave lesson",
};

export const PLACEMENT_LEAVE_COPY: LeaveCopy = {
  title: "Leave the placement test?",
  body: "Your answers so far will not be saved. You can take the test later from Learn.",
  stay: "Keep going",
  leave: "Leave test",
};

export const OUT_OF_HEARTS_NOT_NOW = "Not now";
