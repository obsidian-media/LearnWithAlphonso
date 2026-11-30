import { useId, useState } from "react";
import { dsButtonClass } from "../ds/buttons";
import { Modal } from "../Modal";
import { journeyText } from "./journey-text";

const SHEET =
  "w-full max-w-md rounded-t-3xl bg-ds-surface px-5 pb-8 pt-6 sm:rounded-3xl max-h-[92dvh] overflow-y-auto";

/** A plain confirm sheet for the two things that end a journey. `onConfirm` answers the error text to show, or null once done. */
export function JourneyConfirm({
  title,
  body,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  title: string;
  body?: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<string | null>;
  onClose: () => void;
}) {
  const uid = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const e = await onConfirm();
    setBusy(false);
    if (e) setError(e);
  }

  return (
    <Modal labelledBy={`${uid}-t`} onEscape={onClose} onBackdrop={onClose} className={SHEET}>
      <div data-journey-confirm="">
        <h2 id={`${uid}-t`} className="font-display ds-type-title font-semibold text-ds-ink">
          {title}
        </h2>
        {body ? <p className="mt-2 ds-type-footnote text-ds-ink-soft">{body}</p> : null}
        {error ? (
          <p role="alert" className="mt-3 ds-type-footnote font-semibold text-ds-wrong-ink">
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void go()}
            className={dsButtonClass(danger ? "danger" : "primary", { full: true })}
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            onClick={onClose}
            className={dsButtonClass("secondary", { full: true })}
          >
            {journeyText("pick_not_now")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
