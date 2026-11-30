import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AiLabel } from "@/components/AiLabel";
import { JourneyBanner, JourneyFooterNote } from "@/components/journey/JourneyBanner";
import { journeyText } from "@/components/journey/journey-text";
import { StagePartnerSheet } from "./StagePartnerSheet";
import { deleteRehearsal, type Rehearsal } from "@/lib/rehearsal-api";
import { daysToGoText, localToday, shortDay } from "@/lib/rehearsal-dates";
import {
  EVENT_KIND_LABELS,
  STAGES,
  STAGE_BLURBS,
  STAGE_LABELS,
  STAGE_MINUTES,
  type Stage,
  type StageProgress,
} from "@/lib/rehearsal-rules";

/**
 * "Your rehearsal plan": the event, its date, the three stages as rows (a tick for a done one, which can be repeated)
 * and ONE primary button, the server's next stage. Adjust and Delete are quiet. Alphonso is always labelled an AI and
 * nothing here is a score.
 */
export function ActiveRehearsal({
  rehearsal,
  progress,
  nextStage,
  hectorAvailable = null,
  hardModeDone = false,
  onDeleted,
  onAdjust,
  onOpenPhrases,
  restoreFocus = false,
  today = localToday(),
}: {
  /** Opens the phrasebook; the button shows only once the warm-up (stage 1) is done. */
  onOpenPhrases?: () => void;
  /** Back from the phrasebook: focus returns to its entry row. */
  restoreFocus?: boolean;
  rehearsal: Rehearsal;
  progress: StageProgress | null;
  nextStage: Stage | null;
  /** Hector (Pro) for this learner: true Pro, false not Pro, null could not tell. */
  hectorAvailable?: boolean | null;
  /** The rehearsal has a finished hard-mode run. */
  hardModeDone?: boolean;
  onDeleted: () => void;
  onAdjust: () => void;
  today?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // The stage whose partner is being chosen: every start asks "Alphonso or Hector?" first (Alphonso is the main button).
  const [choosing, setChoosing] = useState<Stage | null>(null);
  const next = nextStage ?? "warmup";
  const phrasesRow = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (restoreFocus) phrasesRow.current?.focus();
  }, [restoreFocus]);

  async function remove() {
    setBusy(true);
    setFailed(false);
    const result = await deleteRehearsal(rehearsal.id);
    setBusy(false);
    if (result.ok) onDeleted();
    else setFailed(true);
  }

  // A journey step: the banner and "Back to journey" come from THIS rehearsal's own `journey` field, its date is the
  // journey's (changed on the journey, never here), and Adjust is not offered.
  const journey = rehearsal.journey ?? null;
  return (
    <>
      {journey ? <JourneyBanner journey={journey} /> : null}
      <section className="flex flex-col gap-5 px-5 py-6" aria-label="Your rehearsal plan">
        <div className="rounded-3xl bg-ds-hero px-5 py-5 text-ds-on-hero">
          <p className="ds-type-caption font-semibold uppercase tracking-wide text-ds-on-hero-kick">
            Your rehearsal plan
          </p>
          <h1 className="mt-1 font-display ds-type-title font-semibold">
            {EVENT_KIND_LABELS[rehearsal.eventKind]}
          </h1>
          <p className="mt-1 ds-type-footnote text-ds-on-hero-soft">
            {rehearsal.eventDate
              ? `${shortDay(rehearsal.eventDate)} · ${daysToGoText(rehearsal.eventDate, today)}`
              : "Date not set yet"}
            {journey ? ` · ${journeyText("date_from_journey")}` : ""}
          </p>
          <p className="mt-2 ds-type-footnote text-ds-on-hero-soft">With {rehearsal.counterpart}</p>
        </div>

        <ol className="flex flex-col gap-3">
          {STAGES.map((stage, i) => {
            const done = progress?.[stage] === "done";
            const isNext = stage === next;
            return (
              <li
                key={stage}
                className={`flex items-center gap-3 rounded-2xl border p-4 ${
                  done ? "border-ds-right bg-ds-right-tint" : "border-ds-line bg-ds-card"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-8 shrink-0 place-items-center rounded-full ds-type-footnote font-semibold ${
                    done ? "bg-ds-right text-ds-on-right" : "bg-ds-sunk text-ds-ink"
                  }`}
                >
                  {done ? "✓" : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="ds-type-headline font-semibold text-ds-ink">
                    {STAGE_LABELS[stage]}
                  </h2>
                  <p className="ds-type-caption text-ds-ink-soft">
                    {done
                      ? "Done · you can repeat it"
                      : `${STAGE_BLURBS[stage]} · about ${STAGE_MINUTES[stage]} min`}
                  </p>
                  {stage === "hard_moments" && hardModeDone && (
                    <p className="ds-type-caption font-semibold text-ds-right-ink">
                      Hard mode done
                    </p>
                  )}
                </div>
                {isNext && !done && (
                  <span className="rounded-full bg-ds-choice-tint px-2 py-0.5 ds-type-caption font-semibold text-ds-brand">
                    Next
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setChoosing(stage)}
                  aria-label={`${done ? "Repeat" : "Start"} ${STAGE_LABELS[stage]}`}
                  className="rounded-full border border-ds-line px-3 py-1.5 ds-type-footnote font-semibold text-ds-ink"
                >
                  {done ? "Repeat" : "Start"}
                </button>
              </li>
            );
          })}
        </ol>

        {progress?.warmup === "done" && onOpenPhrases && rehearsal.brief.keyPhrases.length > 0 && (
          <button
            ref={phrasesRow}
            type="button"
            onClick={onOpenPhrases}
            className="flex min-h-11 items-center gap-3 rounded-2xl border border-ds-line bg-ds-card p-4 text-left"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ds-sunk text-ds-brand">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5zM4 5.5v16" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block ds-type-headline font-semibold text-ds-ink">Your phrases</span>
              <span className="block ds-type-caption text-ds-ink-soft">
                {rehearsal.brief.keyPhrases.length} phrases · tap to hear, say them
              </span>
            </span>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 text-ds-ink-soft"
              aria-hidden="true"
            >
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        )}

        <button
          type="button"
          onClick={() => setChoosing(next)}
          className="rounded-full bg-ds-brand px-5 py-3 text-center font-semibold text-ds-card"
        >
          Next: {STAGE_LABELS[next]}
        </button>
        {choosing && (
          <StagePartnerSheet
            rehearsalId={rehearsal.id}
            stage={choosing}
            hectorAvailable={hectorAvailable}
            onClose={() => setChoosing(null)}
          />
        )}

        <p className="flex items-start gap-2 ds-type-caption text-ds-ink-soft">
          <AiLabel className="mt-0.5" />
          <span>
            Alphonso is an AI. He remembers what happened on each run and opens the next one with
            it. There is no readiness score.
          </span>
        </p>

        {journey ? <JourneyFooterNote /> : null}

        {failed && (
          <p role="alert" className="ds-type-footnote text-ds-wrong-ink">
            We could not delete it. Please try again.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-4">
          {journey ? (
            <Link
              to="/journey"
              search={{ step: journey.stepKey }}
              className="ds-type-footnote font-semibold text-ds-ink-soft underline"
            >
              {journeyText("date_change_journey")}
            </Link>
          ) : (
            <button
              type="button"
              onClick={onAdjust}
              className="ds-type-footnote font-semibold text-ds-ink-soft underline"
            >
              Adjust
            </button>
          )}
          {confirming ? (
            <>
              {journey ? (
                <p className="basis-full ds-type-caption text-ds-ink-soft">
                  {journeyText("step_delete_confirm")}
                </p>
              ) : null}
              <button
                type="button"
                disabled={busy}
                onClick={() => void remove()}
                className="rounded-full border border-ds-wrong px-4 py-2 ds-type-footnote font-semibold text-ds-wrong-ink disabled:opacity-50"
              >
                Yes, delete it
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="ds-type-footnote text-ds-ink-soft"
              >
                Keep it
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="ds-type-footnote text-ds-ink-soft underline"
            >
              Delete this rehearsal
            </button>
          )}
        </div>
      </section>
    </>
  );
}
