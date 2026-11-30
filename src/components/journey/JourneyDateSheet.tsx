import { useId, useState } from "react";
import { addDaysTo, daysToGo } from "@/lib/rehearsal-dates";
import { JOURNEY_DATE_MAX_DAYS } from "@/lib/journey-rules";
import { dsButtonClass } from "../ds/buttons";
import { Modal } from "../Modal";
import { journeyText } from "./journey-text";

const SHEET =
  "w-full max-w-md rounded-t-3xl bg-ds-surface px-5 pb-8 pt-6 sm:rounded-3xl max-h-[92dvh] overflow-y-auto";

/**
 * "When is the real thing?" The same sheet starts a journey and changes its date. `today` is the learner's local
 * today as the SERVER gave it (the journey's `today`): every "N days from now" starts there, never at the device
 * clock, so the sum matches the plan. `onSubmit` answers with the error text to show, or null once it worked.
 */
export function JourneyDateSheet({
  title,
  dateLabel,
  today,
  initialDate,
  compressed = false,
  submitLabel,
  onSubmit,
  onClose,
}: {
  title: string;
  dateLabel: string;
  today: string;
  initialDate: string | null;
  /** Only when the journey already exists and its plan is squeezed: the calm line, never a warning. */
  compressed?: boolean;
  submitLabel: string;
  onSubmit: (anchorDate: string | null) => Promise<string | null>;
  onClose: () => void;
}) {
  const uid = useId();
  const [hasDate, setHasDate] = useState(true);
  const [date, setDate] = useState(initialDate ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const days = date ? daysToGo(date, today) : null;
  const passed = days !== null && days < 0;
  const tooFar = days !== null && days > JOURNEY_DATE_MAX_DAYS;
  const usable = !hasDate || (date !== "" && !passed && !tooFar);

  async function submit() {
    if (busy || !usable) return;
    setBusy(true);
    setError(null);
    const e = await onSubmit(hasDate ? date : null);
    setBusy(false);
    if (e) setError(e);
  }

  const daysLine =
    days === null || tooFar
      ? null
      : passed
        ? journeyText("date_passed")
        : days === 0
          ? journeyText("date_today")
          : days === 1
            ? journeyText("date_one_day_from_now")
            : journeyText("date_days_from_now", { n: days });

  return (
    <Modal labelledBy={`${uid}-t`} onEscape={onClose} onBackdrop={onClose} className={SHEET}>
      <div data-journey-date-sheet="">
        <h2 id={`${uid}-t`} className="font-display ds-type-title font-semibold text-ds-ink">
          {title}
        </h2>
        <p className="mt-1 ds-type-footnote text-ds-ink-soft">{journeyText("date_intro")}</p>

        <div
          role="group"
          aria-label={journeyText("date_title")}
          className="mt-4 flex rounded-2xl bg-ds-sunk p-1"
        >
          {[
            { on: true, label: journeyText("date_have") },
            { on: false, label: journeyText("date_not_sure") },
          ].map((o) => (
            <button
              key={String(o.on)}
              type="button"
              aria-pressed={hasDate === o.on}
              onClick={() => {
                setHasDate(o.on);
                setError(null);
              }}
              className={`min-h-11 flex-1 rounded-xl px-2 ds-type-footnote font-bold ${
                hasDate === o.on ? "bg-ds-card text-ds-choice shadow-sm" : "text-ds-ink-soft"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>

        {hasDate ? (
          <div className="mt-3">
            <label htmlFor={`${uid}-d`} className="block ds-type-footnote font-bold text-ds-ink">
              {dateLabel}
            </label>
            <input
              id={`${uid}-d`}
              type="date"
              value={date}
              min={today}
              max={addDaysTo(today, JOURNEY_DATE_MAX_DAYS)}
              aria-invalid={passed || tooFar || undefined}
              aria-describedby={daysLine ? `${uid}-n` : undefined}
              onChange={(e) => {
                setDate(e.target.value);
                setError(null);
              }}
              className="mt-1 min-h-12 w-full rounded-2xl border border-ds-line bg-ds-card px-3 text-ds-ink"
            />
            {daysLine ? (
              <p id={`${uid}-n`} className="mt-1.5 ds-type-footnote text-ds-ink-soft">
                {daysLine}
              </p>
            ) : null}
            {compressed ? (
              <p className="mt-2 rounded-xl bg-ds-sunk px-3 py-2 ds-type-footnote text-ds-ink-soft">
                {journeyText("date_compressed")}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="mt-3 rounded-xl bg-ds-sunk px-3 py-2 ds-type-footnote text-ds-ink-soft">
            {journeyText("date_not_sure_note")}
          </p>
        )}

        {error ? (
          <p role="alert" className="mt-3 ds-type-footnote font-semibold text-ds-wrong-ink">
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy || !usable}
            className={dsButtonClass("primary", { full: true })}
          >
            {submitLabel}
          </button>
          <button
            type="button"
            onClick={onClose}
            className={dsButtonClass("secondary", { full: true })}
          >
            {journeyText("pick_not_now")}
          </button>
        </div>
        <p className="mt-3 ds-type-caption text-ds-ink-soft">{journeyText("date_change_later")}</p>
      </div>
    </Modal>
  );
}
