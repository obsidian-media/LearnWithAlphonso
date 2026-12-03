import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { MobileFrame } from "../../components/AppShell";
import { ForYouRail } from "../../components/learn/ForYouRail";
import { RehearsalHero, useHeroPinned } from "../../components/learn/PinnedRehearsal";
import { RehearsalFirstRunLine } from "../../components/learn/RehearsalFirstRunLine";
import { PathCards } from "../../components/learn/PathCards";
import { JourneyCard } from "../../components/learn/JourneyCard";
import { SituationsStrip } from "../../components/learn/SituationsStrip";
import { HelpsWithChip } from "../../components/learn/HelpsWithChip";
import { useJourney } from "../../lib/use-journey";
import { useJourneysFlag } from "../../lib/use-journeys-flag";
import { HeartsModal } from "../../components/HeartsModal";
import { LEVELS, type Level } from "../../data/curriculum";
import { COURSES, getCourse } from "../../data/courses";
import { useProgress } from "../../lib/progress";
import { useServerFn } from "@tanstack/react-start";
import {
  setCefrLevel,
  fetchProgress,
  restoreHeartsRemote,
  buyHeartWithXpRemote,
} from "../../lib/sync.functions";
import { fetchDueReviews } from "../../lib/review.functions";
import { XP_HEART_COST } from "../../lib/hearts";
import {
  currentUnitOf,
  foldLearn,
  limitAhead,
  runLabel,
  type FoldUnit,
} from "../../lib/learn-fold";
import { learnMap, type MapUnit } from "../../lib/learn-map";
import { lessonsInLearningOrder } from "../../lib/lesson-unlock";
import { vocabForLesson } from "../../data/vocab";
import { RefreshError } from "../../components/ds/RefreshError";
import { FreezeSavedCard, ZeroFreezesLine } from "../../components/FreezeSavedCard";
import { LearnMap } from "../../components/LearnMap";
import { PlacementOfferCard } from "../../components/PlacementOffer";
import {
  dismissOffer,
  isOfferDismissed,
  placementOffer,
  readFirstRunLevel,
} from "../../lib/placement-offer";

/** How long Learn waits for the learner's progress before it offers to try again. */
const PROGRESS_SLOW_MS = 10_000;

export const Route = createFileRoute("/_authenticated/learn")({
  component: LearnPage,
  head: () => ({
    meta: [
      { title: "Learn — Alphonso" },
      { name: "description", content: "Your English learning path with bite-size lessons." },
      { property: "og:title", content: "Learn — Alphonso" },
      { property: "og:description", content: "Bite-size English lessons that stick." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

/**
 * The one hero: the learner's current unit on its painted room with Alphonso, and a single Continue lesson button
 * (the design-system button) underneath. The scene itself is not a link; the button is the one way in.
 */
/** A slim folded row: name on the left, count and chevron on the right. Tap to open. */
function FoldRowButton({
  open,
  onToggle,
  label,
  count,
  done,
  controls,
}: {
  open: boolean;
  onToggle: () => void;
  label: string;
  count: string;
  done?: boolean;
  controls: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className="flex min-h-11 w-full items-center gap-2 px-3.5 py-2.5 text-left"
    >
      {done && (
        <span aria-hidden="true" className="text-ds-action">
          ✓
        </span>
      )}
      <span className="min-w-0 flex-1 break-words text-sm font-semibold text-ds-ink">{label}</span>
      <span className="tnum shrink-0 text-xs text-ds-ink-soft">{count}</span>
      <span aria-hidden="true" className="text-ds-ink-soft">
        {open ? "▾" : "▸"}
      </span>
    </button>
  );
}

function LessonRow({
  state,
  number,
  lessonId,
  title,
  blocked,
  onBlockedClick,
}: {
  /** `pending`: the learner's progress has not loaded yet, so the row says nothing about done, now or locked. */
  state: "done" | "active" | "locked" | "pending";
  number: number;
  lessonId: string;
  title: string;
  blocked: boolean;
  onBlockedClick: () => void;
}) {
  const badge =
    state === "done" ? (
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-full bg-ds-action text-ds-on-action"
      >
        ✓
      </span>
    ) : state === "locked" ? (
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-full bg-ds-sunk text-ds-ink-soft"
      >
        🔒
      </span>
    ) : (
      <span
        aria-hidden="true"
        className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
          state === "pending" ? "bg-ds-sunk text-ds-ink-soft" : "bg-ds-action text-ds-on-action"
        }`}
      >
        {number}
      </span>
    );
  const inner = (
    <>
      {badge}
      <span className="min-w-0 flex-1 break-words text-sm font-semibold text-ds-ink">{title}</span>
      {state === "active" && (
        <span className="shrink-0 rounded-full bg-ds-brand px-2.5 py-1 text-xs font-bold uppercase tracking-widest text-ds-card">
          Now
        </span>
      )}
    </>
  );
  const cls = "flex min-h-11 items-center gap-3 py-1";
  if (state === "locked")
    return (
      <div role="note" aria-label={`${title} (locked)`} className={`${cls} opacity-70`}>
        {inner}
      </div>
    );
  if (blocked)
    return (
      <button
        type="button"
        onClick={onBlockedClick}
        aria-label={`Start ${title} (out of hearts)`}
        className={`${cls} w-full text-left`}
      >
        {inner}
      </button>
    );
  return (
    <Link to="/lesson/$id" params={{ id: lessonId }} aria-label={`Start ${title}`} className={cls}>
      {inner}
    </Link>
  );
}

function LearnPage() {
  const navigate = useNavigate();
  const completed = useProgress((s) => s.completedLessons);
  const hydrated = useProgress((s) => s.hydrated);
  const level = useProgress((s) => s.cefrLevel) as Level;
  const placementTakenAt = useProgress((s) => s.placementTakenAt);
  const setCefrLevelLocal = useProgress((s) => s.setCefrLevelLocal);
  const course = useProgress((s) => s.course);
  const heroPinned = useHeroPinned(course);
  // Journeys are fetched, shown and retried ONLY when the server's per-account switch is known to be on; while it is
  // unknown or off there is no /api/journey request, no listener and nothing on screen.
  const journeysFlag = useJourneysFlag();
  const journeysOn = journeysFlag.on === true;
  const journey = useJourney(course, { enabled: journeysOn });
  const journeyState = journeysOn ? journey.state : null;
  const setCourse = useProgress((s) => s.setCourse);
  const hydrate = useProgress((s) => s.hydrate);
  const setLoading = useProgress((s) => s.setLoading);
  const hearts = useProgress((s) => s.hearts);
  const heartsRefillAt = useProgress((s) => s.heartsRefillAt);
  const xp = useProgress((s) => s.xp);
  const refillHeartsLocal = useProgress((s) => s.refillHeartsLocal);
  const setHeartsLocal = useProgress((s) => s.setHeartsLocal);
  const spendXpForHeartLocal = useProgress((s) => s.spendXpForHeartLocal);
  const saveLevel = useServerFn(setCefrLevel);
  const loadProgress = useServerFn(fetchProgress);
  const loadDueReviews = useServerFn(fetchDueReviews);
  const restoreHearts = useServerFn(restoreHeartsRemote);
  const buyHeartWithXp = useServerFn(buyHeartWithXpRemote);
  const placed = !hydrated || Boolean(placementTakenAt);
  const curriculum = getCourse(course).curriculum;
  const [firstRunLevel, setFirstRunLevel] = useState<string | null>(null);
  const [offerDismissed, setOfferDismissed] = useState(false);
  useEffect(() => {
    let alive = true;
    setOfferDismissed(isOfferDismissed(course));
    void readFirstRunLevel().then((l) => {
      if (alive) setFirstRunLevel(l);
    });
    return () => {
      alive = false;
    };
  }, [course]);
  // `placed` is true until the progress is loaded, so the card never flashes for a learner who has placed.
  const offerStyle = placementOffer({
    level: firstRunLevel,
    placementTaken: placed,
    dismissed: offerDismissed,
    surface: "learn",
  });
  const outOfHearts = hydrated && hearts <= 0;
  const [showHeartsModal, setShowHeartsModal] = useState(false);
  const [dueCount, setDueCount] = useState(0);
  const [buyHeartError, setBuyHeartError] = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    let alive = true;
    void loadDueReviews({ data: { course } })
      .then((res) => {
        if (alive) setDueCount(res.due.length);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [hydrated, course, loadDueReviews]);

  // Progress that never loads (the request failed) leaves the page in its loading shape for good: after a wait, say so,
  // with one Try again that asks for it once more.
  const [progressSlow, setProgressSlow] = useState(false);
  useEffect(() => {
    if (hydrated) {
      setProgressSlow(false);
      return;
    }
    const t = setTimeout(() => setProgressSlow(true), PROGRESS_SLOW_MS);
    return () => clearTimeout(t);
  }, [hydrated]);
  async function retryProgress() {
    setProgressSlow(false);
    const asked = course;
    try {
      const snap = await loadProgress({ data: { course: asked } });
      if (useProgress.getState().course === asked) hydrate(snap);
    } catch {
      setProgressSlow(true);
    }
  }

  function pick(next: Level) {
    setCefrLevelLocal(next);
    void saveLevel({ data: { level: next, course } }).catch(() => {});
  }

  function handleRefillDue() {
    // A heart came due: show it at once (the same rule the server applies), then take the server's answer, which
    // also carries the clock for the next heart. With at least one heart back the dialog has done its job.
    refillHeartsLocal();
    if (useProgress.getState().hearts > 0) setShowHeartsModal(false);
    void restoreHearts()
      .then((res) => setHeartsLocal(res.hearts, res.heartsRefillAt ?? null))
      .catch(() => {});
  }

  function handleBuyWithXp() {
    // Applied only after the server confirms the purchase (not
    // optimistically) so a failed purchase -- hearts already full, not
    // enough XP -- shows a real reason instead of a silent flicker-then-
    // revert.
    setBuyHeartError(null);
    void buyHeartWithXp({ data: { course } })
      .then((res) => {
        if (res.ok) {
          spendXpForHeartLocal(res.cost);
        } else {
          setBuyHeartError(
            res.reason === "hearts-full" ? "Hearts already full." : "Not enough XP for a heart.",
          );
        }
      })
      .catch(() => {
        setBuyHeartError("Something went wrong — try again.");
      });
  }

  async function switchCourse(next: typeof course) {
    if (next === course) return;
    setCourse(next);
    setLoading(true);
    try {
      const snap = await loadProgress({ data: { course: next } });
      hydrate(snap);
    } finally {
      setLoading(false);
    }
  }

  const completedSet = useMemo(() => new Set(completed), [completed]);
  const units = useMemo(() => curriculum.filter((u) => u.level === level), [curriculum, level]);
  const levelLessons = useMemo(() => units.flatMap((u) => u.lessons), [units]);
  const levelDone = hydrated ? levelLessons.filter((l) => completedSet.has(l.id)).length : 0;
  const pct = levelLessons.length ? Math.round((levelDone / levelLessons.length) * 100) : 0;
  const meta = LEVELS.find((l) => l.id === level)!;
  const firstUndone = levelLessons.find((l) => !completedSet.has(l.id));
  const nextUnit = firstUndone
    ? units.find((u) => u.lessons.some((l) => l.id === firstUndone.id))
    : undefined;
  const levelCompletion = useMemo(() => {
    const map = new Map<Level, boolean>();
    for (const l of LEVELS) {
      map.set(
        l.id,
        curriculum
          .filter((u) => u.level === l.id)
          .flatMap((u) => u.lessons)
          .every((ls) => completedSet.has(ls.id)),
      );
    }
    return map;
  }, [curriculum, completedSet]);

  // The learner's place in the whole course (not just the level on screen).
  // In LEARNING order (band by band): the array interleaves bands, and the server only opens lessons in this order.
  const foldUnits = useMemo<FoldUnit[]>(
    () =>
      lessonsInLearningOrder(curriculum).map((u) => ({
        id: u.id,
        eyebrow: u.eyebrow,
        title: u.title,
        lessonIds: u.lessons.map((l) => l.id),
      })),
    [curriculum],
  );
  const here = useMemo(
    () => (hydrated ? currentUnitOf(foldUnits, completedSet) : null),
    [hydrated, foldUnits, completedSet],
  );
  const hereUnit = here ? curriculum.find((u) => u.id === here.unitId) : undefined;
  // The climbing map is one LEVEL's climb (the level on screen, units in curriculum order, so "Unit N of M" counts
  // the same units as the list). Its next lesson is the course-wide Continue lesson only when the learner's place is
  // in this level; LearnMap then says Continue, and otherwise Start.
  const mapUnits = useMemo<MapUnit[]>(
    () =>
      units.map((u) => ({
        id: u.id,
        title: u.title,
        lessons: u.lessons.map((l) => ({
          id: l.id,
          title: l.title,
          subtitle: l.subtitle,
          questionTypes: l.questions.map((q) => q.type),
          wordCount: vocabForLesson(l.id, course).length,
        })),
      })),
    [units, course],
  );
  const climb = useMemo(
    () => (hydrated ? learnMap(mapUnits, completedSet) : null),
    [hydrated, mapUnits, completedSet],
  );
  const levelFoldUnits = useMemo(
    () => foldUnits.filter((fu) => curriculum.find((u) => u.id === fu.id)?.level === level),
    [foldUnits, curriculum, level],
  );
  const rows = useMemo(
    () =>
      foldLearn(
        hydrated ? levelFoldUnits : levelFoldUnits.map((u) => ({ ...u, lessonIds: [] })),
        completedSet,
      ),
    [hydrated, levelFoldUnits, completedSet],
  );
  const [showAllUnits, setShowAllUnits] = useState(false);
  const shown = useMemo(() => limitAhead(rows, showAllUnits), [rows, showAllUnits]);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [hereVisible, setHereVisible] = useState(true);
  // The journey card is where the learner acts: the floating "Jump to current" pill never sits on top of it.
  const [cardVisible, setCardVisible] = useState(false);
  const cardSlot = useRef<HTMLDivElement | null>(null);
  const hereRef = useRef<HTMLElement | null>(null);
  const pendingJump = useRef(false);
  const toggle = (key: string) =>
    setOpened((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  function scrollToHere() {
    hereRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function jumpToCurrent() {
    if (hereUnit && hereUnit.level !== level) {
      pendingJump.current = true;
      pick(hereUnit.level);
    } else {
      scrollToHere();
    }
  }
  useEffect(() => {
    if (pendingJump.current && hereRef.current) {
      pendingJump.current = false;
      scrollToHere();
    }
  });
  const currentKey = rows.find((r) => r.kind === "unit" && r.state === "current")?.key;
  useEffect(() => {
    const el = hereRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setHereVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [currentKey, level]);
  const journeyCardKey = `${journeysOn}:${journey.status}:${journey.state?.journey?.id ?? ""}`;
  useEffect(() => {
    const card = cardSlot.current?.firstElementChild;
    if (!card || typeof IntersectionObserver === "undefined") {
      setCardVisible(false);
      return;
    }
    const io = new IntersectionObserver(([e]) => setCardVisible(e.isIntersecting));
    io.observe(card);
    return () => io.disconnect();
  }, [journeyCardKey]);

  return (
    <MobileFrame>
      <div className="relative z-10 min-h-dvh bg-ds-surface px-4 pb-24 pt-6">
        <h1 className="mb-4 font-display text-3xl font-extrabold text-ds-ink">Learn</h1>
        <FreezeSavedCard />
        {/* The desktop panel's streak card carries this line itself; everywhere else it sits here. */}
        <ZeroFreezesLine className="-mt-2 mb-4 min-[1024px]:hidden" />
        <div className="mb-4 flex gap-2">
          {COURSES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === course}
              onClick={() => void switchCourse(c.id)}
              className={`min-h-11 flex-1 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition ${
                c.id === course
                  ? "border-ds-brand bg-ds-brand text-ds-card"
                  : "border-ds-line bg-ds-card/90 text-ds-ink-soft hover:bg-ds-sunk"
              }`}
            >
              {c.flag} {c.label}
            </button>
          ))}
        </div>

        {offerStyle !== "none" && (
          <PlacementOfferCard
            style={offerStyle}
            className="mb-4"
            onNotNow={() => {
              dismissOffer(course);
              setOfferDismissed(true);
            }}
          />
        )}

        <SituationsStrip course={course} state={journeyState} />

        {/* On the day of a rehearsed event the 2-minute warm-up TAKES the hero from the lesson map, that day only. */}
        {heroPinned && <RehearsalHero item={heroPinned} />}
        {!heroPinned && climb && (
          <LearnMap
            map={climb}
            greeting={
              climb.next ? "Ready for today's lesson?" : "You reached the top. Nice climbing!"
            }
            continueLessonId={here?.lessonId ?? null}
            blocked={outOfHearts}
            onBlocked={() => setShowHeartsModal(true)}
          />
        )}
        {hydrated && !here && (
          <div
            className="mt-4 rounded-3xl border-2 border-ds-brand bg-ds-sunk p-5 text-center"
            data-learn-finished=""
          >
            <p className="font-display text-xl font-bold text-ds-ink">Course complete</p>
            <p className="mt-1 text-sm text-ds-ink-soft">
              You have finished every unit. Review keeps it fresh.
            </p>
          </div>
        )}

        {!hydrated && progressSlow && (
          <div className="mb-4">
            <RefreshError what="your progress" onRetry={() => void retryProgress()} />
          </div>
        )}
        <RehearsalFirstRunLine course={course} />
        <PathCards course={course} />
        <div className="my-4">
          <ForYouRail course={course} dueCount={dueCount} />
        </div>
        {journeysOn && (
          <div ref={cardSlot}>
            <JourneyCard
              course={course}
              userId={journeysFlag.userId}
              status={journey.status}
              state={journey.state}
              onRetry={() => void journey.refetch()}
            />
          </div>
        )}

        <div className="mb-3 flex items-center justify-between gap-3" data-learn-units-header="">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold text-ds-ink">
              {meta.id} · {meta.name}
            </h2>
            <span className="tnum text-xs font-semibold text-ds-ink-soft">{pct}% complete</span>
          </div>
          <label className="relative shrink-0">
            <span className="sr-only">Select CEFR level</span>
            <select
              value={level}
              onChange={(e) => pick(e.target.value as Level)}
              className="min-h-11 rounded-[14px] border-2 border-b-4 border-ds-line bg-ds-card px-3 font-extrabold text-ds-brand ds-type-footnote"
            >
              {LEVELS.map((l) => {
                const done = hydrated ? (levelCompletion.get(l.id) ?? false) : false;
                return (
                  <option key={l.id} value={l.id}>
                    {done && l.id !== level ? `${l.id} ✓` : l.id}
                  </option>
                );
              })}
            </select>
          </label>
        </div>
        <div
          aria-hidden="true"
          className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-ds-line"
        >
          <motion.div
            className="h-full rounded-full bg-ds-action"
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          />
        </div>

        <div className="grid gap-2" data-learn-list="">
          {shown.rows.map((row) => {
            if (row.kind === "done-run") {
              const id = `fold-${row.key}`;
              const open = opened.has(row.key);
              const first = curriculum.find((u) => u.id === row.unitIds[0])!;
              return (
                <div key={row.key} className="rounded-2xl border border-ds-line bg-ds-card">
                  <FoldRowButton
                    done
                    open={open}
                    controls={id}
                    onToggle={() => toggle(row.key)}
                    label={`${runLabel(row)} · ${first.level} done`}
                    count={`${row.done} / ${row.total}`}
                  />
                  {open && (
                    <div id={id} className="grid gap-1 px-3.5 pb-3">
                      {row.unitIds.map((uid) => {
                        const u = curriculum.find((x) => x.id === uid)!;
                        return (
                          <div key={uid}>
                            <p className="pt-2 text-xs font-bold uppercase tracking-widest text-ds-ink-soft">
                              {u.eyebrow} · {u.title}
                            </p>
                            {u.lessons.map((l, li) => (
                              <LessonRow
                                key={l.id}
                                state="done"
                                number={li + 1}
                                lessonId={l.id}
                                title={l.title}
                                blocked={outOfHearts}
                                onBlockedClick={() => setShowHeartsModal(true)}
                              />
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }
            const unit = curriculum.find((u) => u.id === row.unitId)!;
            const isCurrent = row.state === "current";
            const open = isCurrent ? !opened.has(`closed-${row.key}`) : opened.has(row.key);
            const id = `fold-${row.key}`;
            return (
              <section
                key={row.key}
                ref={isCurrent ? hereRef : undefined}
                aria-label={`${unit.eyebrow}: ${unit.title}`}
                className={`rounded-2xl border bg-ds-card ${isCurrent ? "border-ds-brand" : "border-ds-line"}`}
              >
                <FoldRowButton
                  open={open}
                  controls={id}
                  onToggle={() => toggle(isCurrent ? `closed-${row.key}` : row.key)}
                  label={`${unit.eyebrow} · ${unit.title}`}
                  count={hydrated ? `${row.done} / ${row.total}` : ""}
                />
                <HelpsWithChip unitId={unit.id} course={course} state={journeyState} />
                {open && (
                  <div id={id} className="grid px-3.5 pb-3">
                    <p className="pb-1 text-xs text-ds-ink-soft/80">{unit.description}</p>
                    {unit.lessons.map((lesson, li) => {
                      const isDone = hydrated && completedSet.has(lesson.id);
                      const isActive = hydrated && !isDone && here?.lessonId === lesson.id;
                      const state = isDone
                        ? "done"
                        : isActive
                          ? "active"
                          : hydrated
                            ? "locked"
                            : "pending";
                      return (
                        <LessonRow
                          key={lesson.id}
                          state={state}
                          number={li + 1}
                          lessonId={lesson.id}
                          title={lesson.title}
                          blocked={outOfHearts}
                          onBlockedClick={() => setShowHeartsModal(true)}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
          {shown.hidden > 0 && (
            <button
              type="button"
              onClick={() => setShowAllUnits(true)}
              className="min-h-11 rounded-2xl border border-ds-line bg-ds-card px-4 text-sm font-bold text-ds-ink"
            >
              Show all units in {level} ({shown.hidden} more)
            </button>
          )}
        </div>
      </div>
      {here && !hereVisible && !cardVisible && (
        <button
          type="button"
          onClick={jumpToCurrent}
          aria-label={`Jump to where I am, unit ${here.index}`}
          className="fixed bottom-24 left-1/2 z-20 min-h-11 -translate-x-1/2 rounded-full bg-ds-brand px-5 text-sm font-bold text-ds-card shadow-lg md:sticky md:bottom-6 md:block md:left-auto md:-mb-11 md:ml-6 md:w-fit md:translate-x-0 lg:mx-auto"
        >
          Jump to current ↓
        </button>
      )}
      <HeartsModal
        open={showHeartsModal}
        refillAt={heartsRefillAt}
        xp={xp}
        buyError={buyHeartError}
        onClose={() => {
          setShowHeartsModal(false);
          setBuyHeartError(null);
        }}
        onRefillDue={handleRefillDue}
        onBuyWithXp={handleBuyWithXp}
        onPracticeInstead={() => {
          setShowHeartsModal(false);
          void navigate({ to: "/review" });
        }}
      />
    </MobileFrame>
  );
}
