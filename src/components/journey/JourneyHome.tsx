import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  deleteJourney,
  endJourney,
  setJourneyDate,
  skipJourneyStep,
  startJourneyStep,
  unskipJourneyStep,
  type JourneyOut,
  type JourneyState,
  type JourneyStepOut,
} from "@/lib/journey-api";
import { localeForCourse } from "@/data/course-meta";
import { showChips, stepLocked } from "@/lib/journey-access";
import { daysToGo, longDay } from "@/lib/rehearsal-dates";
import { AiLabel } from "../AiLabel";
import { RehearsalPaywallSheet } from "../rehearsal/RehearsalPaywallSheet";
import { BackPill } from "../ds/Blocks";
import { dsButtonClass } from "../ds/buttons";
import { JourneyConfirm } from "./JourneyConfirm";
import { JourneyDateSheet } from "./JourneyDateSheet";
import type { JourneyPaywallReason } from "./JourneyPaywallSheet";
import { NextToday } from "./NextToday";
import { StepAction } from "./StepAction";
import { ShareSheet } from "./ShareSheet";
import { StepPreview } from "./StepPreview";
import { StepRow, type StepChip } from "./StepRow";
import { errorText, journeyText, varietyLabel } from "./journey-text";

const CARD = "rounded-2xl border border-ds-line bg-ds-card p-3.5";
const LINK_BTN =
  "inline-flex min-h-11 items-center rounded-full px-3 ds-type-footnote font-bold text-ds-brand underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-choice";

type Sheet = "date" | "end" | "delete" | "share" | null;

/**
 * The Journey home: where the learner stands in one journey. Everything it shows (status, dates, access, which step
 * is next) is what the server said; this screen derives none of it. `pinnedStep` is a step KEY from the link that
 * brought the learner here: that step opens, and a key that is not in the journey opens the home and nothing else.
 *
 * Two columns from 768 (steps left; Next today and progress right), one column below.
 */
export function JourneyHome({
  state,
  journey,
  pinnedStep,
  refetch,
}: {
  state: JourneyState;
  journey: JourneyOut;
  pinnedStep: string | null;
  refetch: () => Promise<void>;
}) {
  const uid = useId();
  const navigate = useNavigate();
  const chips = showChips(state);
  const pinned = pinnedStep && journey.steps.some((s) => s.key === pinnedStep) ? pinnedStep : null;
  const [selected, setSelected] = useState<string | null>(pinned);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [paywall, setPaywall] = useState<JourneyPaywallReason | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const rows = useRef(new Map<string, HTMLButtonElement>());

  // A link that pins a step opens it, and puts focus on its row so the learner (and a screen reader) lands there.
  useEffect(() => {
    setSelected(pinned);
    if (!pinned) return;
    const row = rows.current.get(pinned);
    row?.focus();
    row?.scrollIntoView?.({ block: "center" });
  }, [pinned]);

  const chipFor = (s: JourneyStepOut): StepChip => {
    if (!chips) return null;
    if (stepLocked(state, s)) return "pro";
    return s.access === "free" ? "free" : null;
  };

  async function start(step: JourneyStepOut) {
    if (busy) return;
    setBusy(true);
    setNote(null);
    const r = await startJourneyStep(journey.id, step.key);
    setBusy(false);
    if (r.ok) {
      void navigate({ to: "/rehearse", search: { id: r.value.rehearsal.id, step: step.key } });
      return;
    }
    if (r.error === "paywall_journey_pro") return setPaywall("journey_pro");
    if (r.error === "paywall_journey_free_used") return setPaywall("journey_free_used");
    if (r.error === "step_already_open" && step.rehearsalId) {
      void navigate({ to: "/rehearse", search: { id: step.rehearsalId, step: step.key } });
      return;
    }
    setNote(errorText(r.error));
    if (r.error === "step_already_open") await refetch();
  }

  async function skip(step: JourneyStepOut) {
    if (busy) return;
    setBusy(true);
    setNote(null);
    const r = await (step.status === "skipped"
      ? unskipJourneyStep(journey.id, step.key)
      : skipJourneyStep(journey.id, step.key));
    setBusy(false);
    if (r.ok) await refetch();
    else setNote(errorText(r.error));
  }

  const dateSet = journey.anchorDate !== null;
  const days = journey.anchorDate ? daysToGo(journey.anchorDate, journey.today) : null;
  const variety = varietyLabel(journey.variety);
  const total = journey.progress.total;

  return (
    <div data-journey-home="" className="px-4 pb-10 pt-3">
      <BackPill to="/learn" label="Back to Learn">
        Learn
      </BackPill>

      <header className="mt-2">
        <h1 className="font-display ds-type-title font-extrabold text-ds-ink">{journey.title}</h1>
        <p className="mt-1.5 flex flex-wrap items-center gap-2 ds-type-caption text-ds-ink-soft">
          {variety ? (
            <span className="rounded-full bg-ds-choice-tint px-2.5 py-0.5 font-bold text-ds-choice">
              {variety}
            </span>
          ) : null}
          <AiLabel />
          <span>{journeyText("ai_label")}</span>
          <button
            type="button"
            data-share-open=""
            onClick={() => setSheet("share")}
            className={`${LINK_BTN} ml-auto`}
          >
            {journeyText("home_share")}
          </button>
        </p>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2">
          <p className="ds-type-footnote text-ds-ink-soft">
            {dateSet ? (
              <>
                {journey.dateLabel}: <b className="text-ds-ink">{longDay(journey.anchorDate!)}</b>
                {days !== null && days >= 0 ? (
                  <>
                    {" · "}
                    {days === 0
                      ? journeyText("date_today")
                      : days === 1
                        ? journeyText("date_one_day_from_now")
                        : journeyText("date_days_from_now", { n: days })}
                  </>
                ) : null}
              </>
            ) : (
              journeyText("date_not_set", { label: journey.dateLabel })
            )}
          </p>
          <button type="button" onClick={() => setSheet("date")} className={LINK_BTN}>
            {journeyText(dateSet ? "date_change" : "date_add")}
          </button>
        </div>
        {journey.compressed ? (
          <p className="mt-2 rounded-xl bg-ds-sunk px-3 py-2 ds-type-footnote text-ds-ink-soft">
            {journeyText("date_compressed")}
          </p>
        ) : null}
      </header>

      {note ? (
        <p role="alert" className="mt-3 ds-type-footnote font-semibold text-ds-wrong-ink">
          {note}
        </p>
      ) : null}

      <div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,320px)] md:items-start">
        <div className="flex flex-col gap-3 md:col-start-2 md:row-start-1">
          <NextToday journey={journey} busy={busy} onStart={(s) => void start(s)} />
          <section
            className={CARD}
            aria-label={journeyText("home_progress", { done: journey.progress.done, total })}
          >
            <div
              role="img"
              aria-label={journeyText("home_progress", { done: journey.progress.done, total })}
              className="flex gap-1"
            >
              {journey.steps.map((s) => (
                <i
                  key={s.key}
                  className={`h-2 flex-1 rounded ${
                    s.status === "done"
                      ? "bg-ds-right"
                      : s.stagesDone > 0 || (s.lessons?.done ?? 0) > 0
                        ? "bg-ds-action"
                        : "bg-ds-line"
                  }`}
                />
              ))}
            </div>
            <p className="mt-2 ds-type-footnote text-ds-ink-soft">
              <b className="text-ds-ink">
                {journeyText("home_progress", { done: journey.progress.done, total })}
              </b>
            </p>
          </section>
        </div>

        <section className="md:col-start-1 md:row-start-1" aria-labelledby={`${uid}-steps`}>
          <h2
            id={`${uid}-steps`}
            className="font-display ds-type-headline font-extrabold text-ds-ink"
          >
            {journeyText("home_steps_heading")}
          </h2>
          <ol className="mt-2 flex flex-col gap-2.5">
            {journey.steps.map((s) => {
              const open = selected === s.key;
              const panel = `${uid}-p-${s.key}`;
              return (
                <li key={s.key}>
                  <StepRow
                    ref={(el) => {
                      if (el) rows.current.set(s.key, el);
                      else rows.current.delete(s.key);
                    }}
                    step={s}
                    chip={chipFor(s)}
                    selected={open}
                    panelId={panel}
                    onSelect={() => setSelected(open ? null : s.key)}
                  />
                  {open ? (
                    <div id={panel} className="mt-2 flex flex-col gap-3 pl-1">
                      <StepPreview
                        step={s}
                        variety={journey.variety}
                        lang={localeForCourse(journey.course)}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <StepAction
                          step={s}
                          early={!s.due && s.rehearsalId === null}
                          busy={busy}
                          onStart={(x) => void start(x)}
                          className={dsButtonClass("primary", { small: true })}
                        />
                        {s.status !== "done" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void skip(s)}
                            className={LINK_BTN}
                          >
                            {journeyText(s.status === "skipped" ? "step_undo" : "step_skip")}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <p className="mt-5 ds-type-footnote text-ds-ink-soft">{journeyText("home_no_advice")}</p>
      <p className="mt-1 ds-type-footnote text-ds-ink-soft">
        {journeyText("home_footer_no_scores")}
      </p>

      <footer className="mt-4 flex flex-wrap gap-x-2 border-t border-ds-line pt-2">
        <button type="button" onClick={() => setSheet("end")} className={LINK_BTN}>
          {journeyText("end_action")}
        </button>
        <button type="button" onClick={() => setSheet("delete")} className={LINK_BTN}>
          {journeyText("delete_action")}
        </button>
      </footer>

      {sheet === "date" ? (
        <JourneyDateSheet
          title={journeyText("date_change_journey")}
          dateLabel={journey.dateLabel}
          today={journey.today}
          initialDate={journey.anchorDate}
          compressed={journey.compressed}
          submitLabel={journeyText("date_change")}
          onClose={() => setSheet(null)}
          onSubmit={async (d) => {
            const r = await setJourneyDate(journey.id, d);
            if (!r.ok) return errorText(r.error);
            setSheet(null);
            await refetch();
            return null;
          }}
        />
      ) : null}
      {sheet === "share" ? (
        <ShareSheet journey={journey} refetch={refetch} onClose={() => setSheet(null)} />
      ) : null}
      {sheet === "end" ? (
        <JourneyConfirm
          title={journeyText("end_action")}
          body={journeyText("end_confirm")}
          confirmLabel={journeyText("end_and_start")}
          onClose={() => setSheet(null)}
          onConfirm={async () => {
            const r = await endJourney(journey.id);
            if (!r.ok) return errorText(r.error);
            setSheet(null);
            await refetch();
            return null;
          }}
        />
      ) : null}
      {sheet === "delete" ? (
        <JourneyConfirm
          title={journeyText("delete_action")}
          confirmLabel={journeyText("delete_action")}
          danger
          onClose={() => setSheet(null)}
          onConfirm={async () => {
            const r = await deleteJourney(journey.id);
            if (!r.ok) return errorText(r.error);
            setSheet(null);
            await refetch();
            return null;
          }}
        />
      ) : null}
      {paywall ? (
        <RehearsalPaywallSheet
          done={null}
          reason={paywall}
          journeyTitle={journey.title}
          onClose={() => setPaywall(null)}
        />
      ) : null}
    </div>
  );
}
