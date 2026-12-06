import { useEffect, useRef, useState } from "react";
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

/** How long the toast stays before it leaves on its own (and counts as seen). */
const TOAST_MS = 7000;

/**
 * "Your freeze saved your streak", as a toast on Learn: Alphonso cheering, shown once after the server recorded a spend
 * (user_progress.freeze_saved_on). It leaves after a few seconds or on "Nice", and then this device remembers that day
 * (the same record the old card used), so it shows again only for a later spend. Nothing is guessed here: no recorded
 * spend, no toast.
 */
export function FreezeSavedToast() {
  const userId = useProgress((s) => s.userId);
  const hydrated = useProgress((s) => s.hydrated);
  const freezes = useProgress((s) => s.streakFreezes);
  const shown = useShownStreak();
  const [seen, setSeen] = useState<string | null>(() =>
    userId ? readFreezeSavedSeen(userId) : null,
  );
  const [savedOn, setSavedOn] = useState<string | null>(null);
  // Read afresh on every visit to Learn: a lesson finished a moment ago may have spent the freeze. A failed read is no toast.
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
  const visible =
    hydrated &&
    Boolean(userId) &&
    shouldShowFreezeSaved(savedOn, seen ?? readFreezeSavedSeen(userId!));
  const dismiss = () => {
    if (!userId || !savedOn) return;
    writeFreezeSavedSeen(userId, savedOn);
    setSeen(savedOn);
  };
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;
  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => dismissRef.current(), TOAST_MS);
    return () => clearTimeout(t);
  }, [visible]);
  if (!visible) return null;
  const savedDay = savedOn as string;
  return (
    <div
      data-freeze-saved=""
      role="status"
      aria-label={FREEZE_SAVED_TITLE}
      className="la-toast-in fixed inset-x-3 top-16 z-40 mx-auto flex max-w-[406px] items-center gap-2.5 rounded-[18px] border-2 border-ds-choice bg-ds-card py-2.5 pl-3.5 pr-2 text-ds-ink shadow-[var(--ds-shadow-floating)]"
    >
      <img
        src="/icons3d/snowflake.png"
        alt=""
        width={30}
        height={30}
        className="size-[30px] flex-none"
      />
      <div className="min-w-0 flex-1">
        <p className="ds-type-overline text-ds-action-text">{FREEZE_SAVED_KICKER}</p>
        <h2 className="ds-type-headline font-extrabold">{FREEZE_SAVED_TITLE}</h2>
        <p className="ds-type-footnote mt-0.5 text-ds-ink-soft">
          {freezeSavedBody({
            savedToday: savedDay === browserToday(),
            streak: shown.streak,
            freezes,
          })}
        </p>
      </div>
      <DsButton small onClick={dismiss}>
        {FREEZE_SAVED_DONE}
      </DsButton>
      <img
        src="/mascots/alphonso-levelup-cheer.webp"
        alt=""
        width={56}
        height={56}
        decoding="async"
        draggable={false}
        className="-my-2 size-14 flex-none object-contain"
      />
    </div>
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
