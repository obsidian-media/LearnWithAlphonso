import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { DsIcon } from "@/components/ds/DsIcon";
import { roomSrcForUnit } from "@/lib/lesson-stage";

/**
 * Learn's one hero ("Up next"): the learner's next lesson on its unit's painted room, with Alphonso waving, a big gold
 * Start button and, when something is due, a "+ N to review" chip. It stands in for what used to be five cards (the
 * map's hero, Today, Path ready and Fix): the lesson to do, and the way into review. The kicker opens "My path".
 *
 * Starting a lesson is the same move the map's start sheet makes: a link to the lesson, or the hearts dialog when the
 * learner is out of hearts.
 */
export function LearnHero({
  unitNumber,
  unitId,
  unitTitle,
  lessonId,
  lessonTitle,
  lessonSubtitle,
  reviewCount,
  reviewLessonId,
  reviewsDue,
  blocked,
  onBlocked,
}: {
  /** The unit's place in the course (1-based). */
  unitNumber: number;
  unitId: string;
  unitTitle: string;
  lessonId: string;
  lessonTitle: string;
  lessonSubtitle: string;
  /** Things to review now (due reviews plus weak-spot fixes); the chip shows only when this is above 0. */
  reviewCount: number;
  /**
   * With nothing due, the chip opens this weak-spot refresher lesson instead of Review. Left out (or with reviews due),
   * the chip opens /review.
   */
  reviewLessonId?: string | null;
  /** Reviews are due (so the chip opens Review whatever the weak-spot list holds). */
  reviewsDue: boolean;
  /** Out of hearts: Start opens the hearts dialog instead of the lesson. */
  blocked: boolean;
  onBlocked: () => void;
}) {
  const hero = useRef<HTMLElement | null>(null);
  const bg = useRef<HTMLDivElement | null>(null);

  // The hero compresses a little as the page scrolls (transform and opacity only), unless the learner asked for less motion.
  useEffect(() => {
    const el = hero.current;
    const back = bg.current;
    if (!el || !back || typeof window === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const apply = () => {
      frame = 0;
      const p = Math.min(1, Math.max(0, window.scrollY / 220));
      el.style.transform = `translateY(${(p * 16).toFixed(2)}px) scale(${(1 - 0.08 * p).toFixed(4)})`;
      el.style.opacity = (1 - 0.35 * p).toFixed(3);
      back.style.transform = `translateY(${(p * -14).toFixed(2)}px) scale(${(1 + 0.06 * p).toFixed(4)})`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // Reviews due open Review; with only weak-spot fixes left, the chip opens the first refresher lesson.
  const reviewTarget =
    reviewsDue || !reviewLessonId
      ? ({ to: "/review" } as const)
      : ({ to: "/lesson/$id", params: { id: reviewLessonId } } as const);

  const startClass =
    "la-shine relative flex min-h-14 w-full items-center justify-center gap-2 overflow-hidden rounded-[18px] bg-ds-action font-display text-xl font-extrabold tracking-[0.01em] text-ds-on-action shadow-[0_5px_0_var(--c-action-edge)] transition-transform duration-[var(--ds-duration-press)] active:translate-y-1 active:shadow-[0_1px_0_var(--c-action-edge)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-on-hero-kick";

  return (
    <section
      ref={hero}
      aria-label="Up next"
      data-learn-hero=""
      className="la-hero-in relative min-h-[262px] origin-top overflow-hidden rounded-[26px] bg-ds-hero-b text-ds-on-hero shadow-[var(--ds-shadow-floating)]"
    >
      <div
        ref={bg}
        aria-hidden="true"
        className="absolute -inset-2 origin-top bg-cover bg-[position:50%_0]"
        style={{ backgroundImage: `url(${roomSrcForUnit(unitId)})` }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(100deg,color-mix(in_srgb,var(--c-hero-a)_94%,transparent)_0%,color-mix(in_srgb,var(--c-hero-a)_80%,transparent)_48%,color-mix(in_srgb,var(--c-hero-b)_62%,transparent)_100%)] after:absolute after:inset-0 after:bg-[linear-gradient(180deg,transparent_45%,color-mix(in_srgb,var(--c-hero-b)_70%,transparent))] after:content-['']"
      />
      <div className="relative z-[2] grid max-w-[63%] content-start gap-2 px-4 pb-4 pt-[18px]">
        <div className="grid gap-0.5">
          <Link
            to="/path"
            className="ds-type-overline font-extrabold uppercase leading-snug text-ds-on-hero-kick underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-on-hero-kick"
          >
            Up next · Unit {unitNumber} · {unitTitle}
          </Link>
          <h2 className="mt-0.5 break-words font-display ds-type-numeral-x-l font-extrabold leading-[1.05] text-ds-on-hero">
            {lessonTitle}
          </h2>
          {lessonSubtitle ? (
            <p className="text-sm font-semibold text-ds-on-hero-soft">{lessonSubtitle}</p>
          ) : null}
        </div>
        {blocked ? (
          <button
            type="button"
            onClick={onBlocked}
            aria-label={`Start ${lessonTitle} (out of hearts)`}
            className={startClass}
          >
            <DsIcon name="play" className="size-5" />
            Start
          </button>
        ) : (
          <Link
            to="/lesson/$id"
            params={{ id: lessonId }}
            aria-label={`Start ${lessonTitle}`}
            className={startClass}
          >
            <DsIcon name="play" className="size-5" />
            Start
          </Link>
        )}
        {reviewCount > 0 ? (
          <Link
            {...reviewTarget}
            data-review-chip=""
            aria-label={`${reviewCount} to review`}
            className="inline-flex min-h-[34px] items-center gap-1.5 justify-self-start rounded-[14px] border-2 border-ds-on-hero/35 bg-ds-on-hero/15 py-[3px] pl-3 pr-2.5 ds-type-footnote font-extrabold text-ds-on-hero focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-on-hero-kick"
          >
            <span aria-hidden="true">+</span>
            <b
              aria-hidden="true"
              className="la-badge-in tnum inline-grid h-5 min-w-5 place-items-center rounded-[10px] bg-ds-action px-1.5 text-xs leading-none text-ds-on-action"
            >
              {reviewCount}
            </b>
            <span aria-hidden="true">to review</span>
            <span aria-hidden="true" className="opacity-80">
              ›
            </span>
          </Link>
        ) : null}
      </div>
      <div
        aria-hidden="true"
        className="la-fig pointer-events-none absolute bottom-0 right-1 z-[1] h-[214px] w-32"
      >
        <img
          src="/figures/alphonso-waving.webp"
          alt=""
          draggable={false}
          className="absolute bottom-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2"
        />
      </div>
    </section>
  );
}
