import type { ReactNode } from "react";

/**
 * The lesson's frame: the app column on the palette's surface. It follows the theme, Royal night included. Round 6
 * kept lessons light (`.ds-light`) because each room is a lit painting; that is reversed. Owner, 2026-12-02: "lesson
 * should follow the theme and go dark also", and "Approve" on the Royal light vs Royal night mock. In night the
 * room paintings are dimmed (--lesson-room-filter) and Alphonso gets a faint rim light (--lesson-rim), both set in
 * styles.css. Meadow has no night, so a Meadow learner sees the light lesson as before.
 */
export function LessonScreen({ children }: { children: ReactNode }) {
  return (
    <div
      data-lesson-screen=""
      className="min-h-dvh bg-ds-sunk font-[family-name:var(--ds-font-body)] text-ds-ink"
    >
      <main
        id="main-content"
        className="mx-auto flex min-h-dvh max-w-[430px] flex-col bg-ds-surface md:max-w-[640px]"
      >
        {children}
      </main>
    </div>
  );
}
