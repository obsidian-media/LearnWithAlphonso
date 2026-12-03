import { Link, Navigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Course } from "@/data/course-meta";
import {
  fetchPresets,
  fetchRehearsals,
  type RehearsalError,
  type RehearsalState,
  type RehearsalSummary,
} from "@/lib/rehearsal-api";
import { LazyJourneyBanner } from "./journey-lazy";
import { fetchRehearsalsWithJourneysLazy } from "@/lib/journey-read";
import { useJourneysFlag } from "@/lib/use-journeys-flag";
import { REHEARSAL_ERROR_TEXT } from "@/lib/rehearsal-copy";
import { localToday, shortDay } from "@/lib/rehearsal-dates";
import { addGate, isProLapsed } from "@/lib/rehearsal-gate";
import type { PresetSummary } from "@/lib/rehearsal-presets";
import { EVENT_KIND_LABELS } from "@/lib/rehearsal-rules";
import { useProStatus } from "@/lib/use-pro-status";
import { ActiveRehearsal } from "./ActiveRehearsal";
import { HowDidItGo } from "./HowDidItGo";
import { RehearsalIntakeForm } from "./RehearsalIntakeForm";
import { RehearsalList } from "./RehearsalList";
import { RehearsalPaywallSheet, type GateReason } from "./RehearsalPaywallSheet";
import { Phrasebook } from "./Phrasebook";
import { PresetPreview } from "./PresetPreview";
import { QuickStartPicker } from "./QuickStartPicker";

/**
 * Rehearsals. With none going: the quick-start picker (eight ready-made situations; "Something else" leads to the
 * intake, and with no presets offered the intake comes first), or, for a learner who is not Pro and has used the free
 * rehearsal, their finished rehearsals (still readable) and the Pro sheet. With one or more going: THE LIST, in the
 * server's order, with Past and an Add row; a card opens that rehearsal's plan ("How did it go?" once its event day
 * has passed; Adjust re-opens the four questions). Add is checked locally first (addGate) and again by the server,
 * so a stale answer still ends at the right sheet. The page is behind the server flag REHEARSALS_ENABLED: while it is
 * off, the API answers "not_enabled" and the learner sees a plain "not available".
 */
export function RehearsePage({
  course,
  today = localToday(),
  initialId = null,
  fromStep = null,
}: {
  course: Course;
  today?: string;
  /** Open this rehearsal's plan straight away (the pinned item and the Learn card link here). Ignored once it is gone. */
  initialId?: string | null;
  /**
   * The journey step KEY the link came from (a journey step's Continue link carries it). With journeys on, a plan that
   * is gone sends the learner back to that step of its journey, never to the list or to another rehearsal.
   */
  fromStep?: string | null;
}) {
  const [state, setState] = useState<RehearsalState | null>(null);
  const [error, setError] = useState<RehearsalError | null>(null);
  const [openId, setOpenId] = useState<string | null>(initialId);
  const [adding, setAdding] = useState(false);
  const [gate, setGate] = useState<{ reason: GateReason; inUse: boolean } | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const [sheet, setSheet] = useState(true);
  const [phrases, setPhrases] = useState(false);
  const [cameBack, setCameBack] = useState(false);
  // The quick-starts (empty when the server has none, which shows the four questions straight away), the one being
  // previewed, and whether the learner chose "Something else".
  const [presets, setPresets] = useState<PresetSummary[]>([]);
  const [picked, setPicked] = useState<PresetSummary | null>(null);
  const [elseChosen, setElseChosen] = useState(false);
  const pro = useProStatus();
  // Journeys: the rehearsal read leaves journey steps out unless `?v=4` is asked for, which this page does ONLY once the
  // account's switch says yes. Off or unknown, the read, the list and every screen below are the ordinary ones.
  const journeys = useJourneysFlag({ settle: true });
  const journeysOn = journeys.on === true;
  const journeysOnRef = useRef(false);
  journeysOnRef.current = journeysOn;
  // Whether `state` came from the read that includes journey rows (a missing plan can only be called gone then).
  const [journeyRead, setJourneyRead] = useState(false);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  // The newest read owns the state: a plain read that lands after the journey-aware one must not drop journey rows.
  const reads = useRef(0);

  const load = useCallback(async () => {
    const mine = ++reads.current;
    const withJourneys = journeysOnRef.current;
    setError(null);
    setAdjusting(false);
    setPhrases(false);
    const [result, quick] = await Promise.all([
      withJourneys ? fetchRehearsalsWithJourneysLazy(course) : fetchRehearsals(course),
      fetchPresets(course),
    ]);
    setPresets(quick.ok ? quick.value : []);
    setPicked(null);
    setElseChosen(false);
    if (mine !== reads.current) return;
    if (result.ok) {
      setState(result.value);
      setJourneyRead(withJourneys);
    } else
      setError(result.error in REHEARSAL_ERROR_TEXT ? (result.error as RehearsalError) : "retry");
  }, [course]);

  useEffect(() => {
    setState(null);
    setJourneyRead(false);
    void load();
  }, [load]);

  // The switch said yes after the ordinary read was already under way: read again WITH journey rows, in place (no
  // "Loading", nothing of the learner's screen reset). A failed second read falls back to the full load and its error.
  useEffect(() => {
    if (!journeysOn) return;
    const mine = ++reads.current;
    void fetchRehearsalsWithJourneysLazy(course).then((r) => {
      if (mine !== reads.current) return;
      if (r.ok) {
        setState(r.value);
        setJourneyRead(true);
      } else void load();
    });
  }, [journeysOn, course, load]);

  if (leaveTo) return <Navigate to="/journey" search={{ step: leaveTo }} replace />;
  if (error) {
    return (
      <div className="flex flex-col gap-4 px-5 py-8">
        <h1 className="font-display ds-type-title font-semibold text-ds-ink">Rehearse</h1>
        <p role="alert" className="ds-type-footnote text-ds-ink">
          {REHEARSAL_ERROR_TEXT[error]}
        </p>
        {error === "not_enabled" ? (
          <Link
            to="/learn"
            className="inline-flex min-h-11 items-center self-start ds-type-footnote font-semibold text-ds-brand"
          >
            Back to Learn
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-11 self-start rounded-full border border-ds-line px-4 ds-type-footnote font-semibold text-ds-ink"
          >
            Try again
          </button>
        )}
      </div>
    );
  }
  if (!state) {
    return (
      <p role="status" className="px-5 py-8 ds-type-footnote text-ds-ink-soft">
        Loading…
      </p>
    );
  }

  const { actives } = state;
  // A journey step is never one of the learner's own rehearsals: the add gates and the "lapsed" banner count only these.
  const ordinary = actives.filter((a) => !a.rehearsal.journey);
  // Opening a plan, or leaving one, starts clean: Adjust, the phrasebook and its focus belong to ONE rehearsal.
  const openPlan = (id: string | null) => {
    setOpenId(id);
    setAdjusting(false);
    setPhrases(false);
    setCameBack(false);
  };
  // A refusal the add flow got back from the server (a race, a stale plan): the same sheets, chosen by its answer.
  const refused = (e: RehearsalError) => {
    if (e === "paywall") setGate({ reason: "free_used", inUse: ordinary.length > 0 });
    else if (e === "pro_needed") setGate({ reason: "pro_needed", inUse: true });
    else if (e === "limit_reached") setGate({ reason: "limit_reached", inUse: false });
  };
  const gateSheet = gate && (
    <RehearsalPaywallSheet
      done={state.history[0] ?? null}
      reason={gate.reason}
      inUse={gate.inUse}
      max={state.maxActivePro}
      onClose={() => setGate(null)}
    />
  );
  const onAdd = () => {
    const g = addGate({
      pro: pro.state,
      actives: ordinary,
      freeAvailable: state.freeAvailable,
      max: state.maxActivePro,
      justPaid: pro.justPaid,
    });
    if (g.kind === "open") setAdding(true);
    else setGate({ reason: g.reason, inUse: g.inUse });
  };

  // The add flow: the picker, a preview, or the four questions. Reached with nothing going, or from the Add row.
  const addFlow = (
    <>
      {actives.length > 0 && (
        <BackToList
          onClick={() => {
            setAdding(false);
            setPicked(null);
            setElseChosen(false);
          }}
        />
      )}
      {presets.length === 0 || elseChosen ? (
        <RehearsalIntakeForm
          course={course}
          today={today}
          onPaywall={refused}
          onCreated={async (created) => {
            await load();
            setAdding(false);
            openPlan(created.id);
          }}
        />
      ) : picked ? (
        <PresetPreview
          course={course}
          preset={picked}
          today={today}
          onBack={() => setPicked(null)}
          onPaywall={refused}
          onCreated={async (created, personalise) => {
            await load();
            setAdding(false);
            openPlan(created.id);
            // Personalise is the same four questions as Adjust, opened on the rehearsal just made.
            if (personalise) setAdjusting(true);
          }}
        />
      ) : (
        <QuickStartPicker
          presets={presets}
          freeAvailable={state.freeAvailable}
          onPick={setPicked}
          onSomethingElse={() => setElseChosen(true)}
        />
      )}
    </>
  );

  if (actives.length > 0) {
    if (adding)
      return (
        <>
          {addFlow}
          {gateSheet}
        </>
      );
    const open = actives.find((a) => a.rehearsal.id === openId) ?? null;
    // A link from a journey step whose plan is gone goes back to that step, never to the list or another plan.
    if (!open && openId && fromStep && journeysOn && journeyRead)
      return <Navigate to="/journey" search={{ step: fromStep }} replace />;
    if (!open && openId && fromStep && !journeyRead && journeys.on !== false)
      return (
        <p role="status" className="px-5 py-8 ds-type-footnote text-ds-ink-soft">
          Loading…
        </p>
      );
    if (!open)
      return (
        <>
          <RehearsalList
            state={state}
            isPro={pro.state === "pro"}
            lapsed={isProLapsed(pro.state, ordinary, pro.justPaid)}
            today={today}
            onOpen={openPlan}
            onAdd={onAdd}
          />
          {gateSheet}
        </>
      );
    const rehearsal = open.rehearsal;
    // A journey step has its banner and "Back to journey"; the list's back link is for the learner's own rehearsals.
    const back = rehearsal.journey ? (
      <LazyJourneyBanner journey={rehearsal.journey} />
    ) : (
      <BackToList onClick={() => openPlan(null)} />
    );
    if (adjusting)
      return (
        <>
          {back}
          <RehearsalIntakeForm
            course={course}
            existing={rehearsal}
            today={today}
            onCreated={() => void load()}
            onCancel={() => setAdjusting(false)}
          />
        </>
      );
    if (rehearsal.eventDate && today > rehearsal.eventDate)
      return (
        <>
          {back}
          <HowDidItGo
            rehearsal={rehearsal}
            nextStage={open.nextStage}
            today={today}
            onDone={() => void load()}
          />
        </>
      );
    if (phrases && open.progress?.warmup === "done")
      return (
        <Phrasebook
          rehearsal={rehearsal}
          onBack={() => {
            setPhrases(false);
            setCameBack(true);
          }}
        />
      );
    return (
      <>
        {rehearsal.journey ? null : back}
        <ActiveRehearsal
          rehearsal={rehearsal}
          progress={open.progress}
          nextStage={open.nextStage}
          hectorAvailable={state.hectorAvailable}
          hardModeDone={open.hardModeDone}
          today={today}
          onAdjust={() => setAdjusting(true)}
          onOpenPhrases={() => {
            setCameBack(false);
            setPhrases(true);
          }}
          restoreFocus={cameBack}
          onDeleted={() => {
            // A deleted journey step goes back to its journey (the step, by key), not to the list.
            if (rehearsal.journey) {
              setLeaveTo(rehearsal.journey.stepKey);
              return;
            }
            openPlan(null);
            void load();
          }}
        />
      </>
    );
  }

  // No rehearsal. The free one is still there, or the learner is Pro: the intake.
  const needsPro = !state.freeAvailable;
  if (!needsPro || pro.state === "pro")
    return (
      <>
        {addFlow}
        {gateSheet}
      </>
    );
  if (pro.state === "loading")
    return (
      <p role="status" className="px-5 py-8 ds-type-footnote text-ds-ink-soft">
        Loading…
      </p>
    );
  if (pro.state === "error")
    return (
      <p role="alert" className="px-5 py-8 ds-type-footnote text-ds-ink">
        {REHEARSAL_ERROR_TEXT.retry}
      </p>
    );
  const last = state.history[0] ?? null;
  return (
    <>
      <FinishedRehearsals history={state.history} />
      {sheet && <RehearsalPaywallSheet done={last} onClose={() => setSheet(false)} />}
    </>
  );
}

/** The way back from a plan or the add flow to the list. */
function BackToList({ onClick }: { onClick: () => void }) {
  return (
    <div className="px-5 pt-4">
      <button
        type="button"
        onClick={onClick}
        className="min-h-11 ds-type-footnote font-semibold text-ds-brand"
      >
        ‹ Your rehearsals
      </button>
    </div>
  );
}

/** The learner's finished rehearsals, read-only: the plan and run history stay readable after the free one. */
function FinishedRehearsals({ history }: { history: RehearsalSummary[] }) {
  return (
    <section className="flex flex-col gap-4 px-5 py-6" aria-label="Your rehearsals">
      <h1 className="font-display ds-type-title font-semibold text-ds-ink">Your rehearsals</h1>
      {history.length === 0 ? (
        <p className="ds-type-footnote text-ds-ink-soft">Nothing here yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {history.map((h) => (
            <li key={h.id} className="rounded-2xl border border-ds-line bg-ds-card p-4">
              <p className="ds-type-headline font-semibold text-ds-ink">
                {EVENT_KIND_LABELS[h.eventKind]}
              </p>
              <p className="ds-type-caption text-ds-ink-soft">
                {h.eventDate ? `${shortDay(h.eventDate)} · ` : ""}
                {h.stagesDone} of 3 stages · {h.runs} {h.runs === 1 ? "run" : "runs"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
