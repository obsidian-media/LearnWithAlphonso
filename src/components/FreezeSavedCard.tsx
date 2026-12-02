import { useEffect, useState } from "react";
import { browserToday } from "../lib/streak-display";
import { useProgress } from "../lib/progress";
import {
  FREEZE_SAVED_DONE,
  FREEZE_SAVED_KICKER,
  FREEZE_SAVED_TITLE,
  freezeSavedBody,
  readFreezeSavedSeen,
  shouldShowFreezeSaved,
  writeFreezeSavedSeen,
  zeroFreezesLine,
} from "../lib/streak-freeze-copy";
import { useShownStreak } from "../lib/use-shown-streak";
import { DsButton } from "./ds/Blocks";

/**
 * "Your freeze saved your streak": Alphonso cheering, shown once on the Learn page after the server recorded a spend
 * (user_progress.freeze_saved_on). It stays until "Nice" is tapped, then this device remembers that day, so it shows
 * again only for a later spend. Nothing is guessed here: no recorded spend, no card.
 */
export function FreezeSavedCard() {
  const userId = useProgress((s) => s.userId);
  const hydrated = useProgress((s) => s.hydrated);
  const freezes = useProgress((s) => s.streakFreezes);
  const shown = useShownStreak();
  const [seen, setSeen] = useState<string | null>(() =>
    userId ? readFreezeSavedSeen(userId) : null,
  );
  const [savedOn, setSavedOn] = useState<string | null>(null);
  // Read afresh on every visit to Learn: a lesson finished a moment ago may have spent the freeze. A failed read is no card.
  useEffect(() => {
    if (!hydrated || !userId) return;
    let alive = true;
    void import("../lib/freeze-saved.functions")
      .then((m) => m.getFreezeSavedOn())
      .then((r) => {
        if (alive) setSavedOn(r.savedOn);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [hydrated, userId]);
  if (
    !hydrated ||
    !userId ||
    !shouldShowFreezeSaved(savedOn, seen ?? readFreezeSavedSeen(userId))
  ) {
    return null;
  }
  const savedDay = savedOn as string;
  return (
    <section
      data-freeze-saved=""
      aria-label={FREEZE_SAVED_TITLE}
      className="mb-4 flex items-center gap-2.5 overflow-hidden rounded-[18px] bg-gradient-to-br from-ds-hero-a to-ds-hero-b py-3 pl-3.5 pr-2 text-ds-on-hero"
    >
      <div className="min-w-0 flex-1">
        <p className="ds-type-overline text-ds-on-hero-kick">{FREEZE_SAVED_KICKER}</p>
        <h2 className="ds-type-headline font-extrabold">{FREEZE_SAVED_TITLE}</h2>
        <p className="ds-type-footnote mt-1 opacity-90">
          {freezeSavedBody({
            savedToday: savedDay === browserToday(),
            streak: shown.streak,
            freezes,
          })}
        </p>
        <DsButton
          small
          className="mt-2"
          onClick={() => {
            writeFreezeSavedSeen(userId, savedDay);
            setSeen(savedDay);
          }}
        >
          {FREEZE_SAVED_DONE}
        </DsButton>
      </div>
      <img
        src="/mascots/alphonso-levelup-cheer.webp"
        alt=""
        width={92}
        height={92}
        decoding="async"
        draggable={false}
        className="-my-2 size-[92px] flex-none object-contain"
      />
    </section>
  );
}

/**
 * Under the streak card when the learner holds no freeze: when the next one comes (the next multiple of 10 above the
 * shown streak, as the server earns them). Nothing while any freeze is held, or before the progress has loaded.
 */
export function ZeroFreezesLine({ className = "" }: { className?: string }) {
  const hydrated = useProgress((s) => s.hydrated);
  const freezes = useProgress((s) => s.streakFreezes);
  const shown = useShownStreak();
  if (!hydrated || freezes > 0) return null;
  return (
    <p data-zero-freezes="" className={`ds-type-footnote text-ds-ink-soft ${className}`}>
      {zeroFreezesLine(shown.streak)}
    </p>
  );
}
