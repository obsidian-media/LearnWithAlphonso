import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { MobileFrame } from "../../components/AppShell";
import { LearnHero } from "../../components/learn/LearnHero";
import { PathReadySheet } from "../../components/learn/PathReadySheet";
import { HelpsWithChip } from "../../components/learn/HelpsWithChip";
import { usePath } from "../../lib/learning-path-client";
import { useJourney } from "../../lib/use-journey";
import { useJourneysFlag } from "../../lib/use-journeys-flag";
import { HeartsModal } from "../../components/HeartsModal";
import { LEVELS, type Level } from "../../data/curriculum";
import { COURSES, getCourse } from "../../data/courses";
import { topicIconSlug } from "../../data/topic-icons";
import { useProgress } from "../../lib/progress";
import { useServerFn } from "@tanstack/react-start";
import {
  setCefrLevel,
  fetchProgress,
  restoreHeartsRemote,
  buyHeartWithXpRemote,
} from "../../lib/sync.functions";
import { fetchDueReviews } from "../../lib/review.functions";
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
import { FreezeSavedToast } from "../../components/FreezeSavedCard";
import { LearnMap } from "../../components/LearnMap";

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
  const userId = useProgress((s) => s.userId);
  // Journeys are fetched, shown and retried ONLY when the server's per-account switch is known to be on; while it is
  // unknown or off there is no /api/journey request, no listener and nothing on screen. (Learn keeps only the small
  // "Helps with" chip on a unit; the journey itself lives in Practice.)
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
  // The placement link is offered only while no placement exists; `hydrated` guards it so it never flashes for a
  // learner who has already placed.
  // Weak spots ("Fix before it sticks") fold into the hero's review chip. The planner's Review item IS the due queue,
  // so only its other items (refresher lessons) add to the count.
  const path = usePath(course);
  const pathState = path.state;
  const fixItems = (pathState.kind === "ready" ? (pathState.path.fix?.items ?? []) : []).filter(
    (i) => i.ref?.kind !== "review",
  );
  const placementOffered = hydrated && !placementTakenAt;
  const curriculum = getCourse(course).curriculum;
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
  const hereLesson = hereUnit?.lessons.find((l) => l.id === here?.lessonId);
  // "Unit N" counts the units of the level the unit is in, exactly like the map's strip ("Unit N of M").
  const hereUnitNumber = hereUnit
    ? curriculum.filter((u) => u.level === hereUnit.level).findIndex((u) => u.id === hereUnit.id) +
      1
    : 0;
  const fixLesson = fixItems.find((i) => i.ref?.kind === "lesson");
  const reviewCount = dueCount + fixItems.length;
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
  // Each lesson's topic as a 3D icon on its node (one shared rule table, src/data/topic-icons.ts).
  const topicIcons = useMemo(() => {
    const out: Record<string, string> = {};
    for (const u of units) for (const l of u.lessons) out[l.id] = topicIconSlug(l, u.title);
    return out;
  }, [units]);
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
  // The current unit is the climbing map above, so the list below is the finished runs and the units still to come.
  const finishedRows = shown.rows.filter((r) => r.kind === "done-run");
  const nextRows = shown.rows.filter((r) => r.kind === "unit" && r.state !== "current");
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) =>
    setOpened((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <MobileFrame>
      <div className="relative z-10 min-h-dvh bg-ds-surface px-4 pb-24 pt-3">
        <h1 className="sr-only">Learn</h1>
        <FreezeSavedToast />
        <PathReadySheet course={course} path={path} />
        {/* The course, as a compact chip row (the stats live in the app's top bar). */}
        <div role="group" aria-label="Course" className="mb-3 flex flex-wrap justify-end gap-1.5">
          {COURSES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === course}
              onClick={() => void switchCourse(c.id)}
              className={`min-h-11 rounded-[14px] border-2 border-b-4 px-3 font-extrabold ds-type-footnote transition ${
                c.id === course
                  ? "border-ds-brand bg-ds-brand text-ds-card"
                  : "border-ds-line bg-ds-card text-ds-ink-soft hover:bg-ds-sunk"
              }`}
            >
              {c.flag} {c.label}
            </button>
          ))}
        </div>

        {!hydrated && progressSlow && (
          <div className="mb-3">
            <RefreshError what="your progress" onRetry={() => void retryProgress()} />
          </div>
        )}

        {/* The one hero: the next lesson, and the way into review. Nothing sits between it and the map. */}
        {here && hereUnit && hereLesson && (
          <LearnHero
            unitNumber={hereUnitNumber}
            unitId={hereUnit.id}
            unitTitle={hereUnit.title}
            lessonId={hereLesson.id}
            lessonTitle={hereLesson.title}
            lessonSubtitle={hereLesson.subtitle}
            reviewCount={reviewCount}
            reviewsDue={dueCount > 0}
            reviewLessonId={fixLesson?.ref?.kind === "lesson" ? fixLesson.ref.id : null}
            blocked={outOfHearts}
            onBlocked={() => setShowHeartsModal(true)}
          />
        )}
        {hydrated && !here && (
          <div
            className="rounded-3xl border-2 border-ds-brand bg-ds-sunk p-5 text-center"
            data-learn-finished=""
          >
            <p className="font-display text-xl font-bold text-ds-ink">Course complete</p>
            <p className="mt-1 text-sm text-ds-ink-soft">
              You have finished every unit. Review keeps it fresh.
            </p>
            <Link
              to="/path"
              className="mt-2 inline-flex min-h-11 items-center font-extrabold text-ds-choice ds-type-footnote"
            >
              My path
            </Link>
          </div>
        )}

        {climb && (
          <div className="mt-3.5">
            <LearnMap
              key={climb.unitId}
              map={climb}
              userId={userId}
              icons={topicIcons}
              continueLessonId={here?.lessonId ?? null}
              blocked={outOfHearts}
              onBlocked={() => setShowHeartsModal(true)}
            />
            {hereUnit && hereUnit.level !== level && (
              <button
                type="button"
                onClick={() => pick(hereUnit.level)}
                className="mt-1 inline-flex min-h-11 items-center font-extrabold text-ds-choice ds-type-footnote"
              >
                Back to your level ({hereUnit.level})
              </button>
            )}
            <HelpsWithChip unitId={climb.unitId} course={course} state={journeyState} />
          </div>
        )}

        <div
          className="mb-3 mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
          data-learn-units-header=""
        >
          <div className="min-w-0">
            <h2 className="font-display text-lg font-extrabold text-ds-ink">Next units</h2>
            <span className="tnum text-xs font-semibold text-ds-ink-soft">
              {meta.id} · {meta.name} · {pct}% complete
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2">
            {placementOffered && (
              <Link
                to="/placement"
                data-placement-link=""
                className="inline-flex min-h-11 items-center gap-1 font-extrabold text-ds-choice ds-type-footnote"
              >
                Take placement <span aria-hidden="true">›</span>
              </Link>
            )}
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
        </div>

        <div className="grid gap-2" data-learn-list="">
          {nextRows.map((row) => {
            if (row.kind !== "unit") return null;
            const unit = curriculum.find((u) => u.id === row.unitId)!;
            const open = opened.has(row.key);
            const id = `fold-${row.key}`;
            return (
              <section
                key={row.key}
                aria-label={`${unit.eyebrow}: ${unit.title}`}
                className="rounded-2xl border border-ds-line bg-ds-card"
              >
                <FoldRowButton
                  open={open}
                  controls={id}
                  onToggle={() => toggle(row.key)}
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
          {finishedRows.map((row) => {
            if (row.kind !== "done-run") return null;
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
          })}
        </div>
      </div>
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
