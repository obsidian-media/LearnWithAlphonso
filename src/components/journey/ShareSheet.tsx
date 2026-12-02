import { useId, useMemo, useRef, useState } from "react";
import {
  createJourneyShare,
  revokeJourneyShare,
  type JourneyOut,
  type Result,
} from "@/lib/journey-api";
import { sharePreview, type ShareInclude } from "@/lib/journey-share-preview";
import { validShareLabel, SHARE_LABEL_MAX } from "@/lib/journey-share";
import { DsSwitch } from "../ds/Blocks";
import { dsButtonClass } from "../ds/buttons";
import { Modal } from "../Modal";
import { errorText, journeyText } from "./journey-text";

const SHEET =
  "w-full max-w-md rounded-t-3xl bg-ds-surface px-5 pb-8 pt-6 sm:rounded-3xl max-h-[92dvh] overflow-y-auto";
const CARD = "rounded-2xl border border-ds-line bg-ds-card p-3.5";

/** The longest the sheet waits on the server before it says so. A press must never wait forever behind a hung call. */
const WAIT_MS = 15_000;
const TIMED_OUT = Symbol("timed out");
function bounded<T>(work: Promise<T>, ms = WAIT_MS): Promise<T | typeof TIMED_OUT> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(TIMED_OUT), ms);
    work.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

const dayText = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/**
 * "Share your progress": a preview of exactly what a teacher, mentor or recruiter would see, three switches (stages,
 * phrases, dates; dates start OFF), a label, and the link.
 *
 * The link is shown ONCE, in the answer to "Create link" (the server keeps only its hash). It lives in this component's
 * state for as long as the sheet is open and nowhere else: not in storage, not in the URL, not in the page's data. After a
 * reload the screen only knows a link exists (label and lapse date), so the sheet offers "New link" (which replaces it)
 * and "Stop sharing".
 *
 * `refetch` re-reads the journey after a change. A failed write shows the error words and changes nothing; a link is
 * never shown as made, or as stopped, unless the server said so.
 */
export function ShareSheet({
  journey,
  refetch,
  onClose,
}: {
  journey: JourneyOut;
  refetch: () => Promise<void>;
  onClose: () => void;
}) {
  const uid = useId();
  const existing = journey.share;
  const [label, setLabel] = useState(existing?.label ?? "");
  const [include, setInclude] = useState<ShareInclude>(
    existing?.include ?? { stages: true, phrases: true, dates: false },
  );
  const [made, setMade] = useState<{ url: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Links the server confirmed stopped, by their lapse moment: a refresh that still brings one back (a stale read) never
  // re-offers Stop, while a DIFFERENT link (made on another device later) has another lapse moment and shows.
  const [stoppedLapses, setStoppedLapses] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement | null>(null);

  const labelCheck = validShareLabel(label);
  const view = useMemo(
    () => sharePreview(journey, labelCheck.ok ? labelCheck.value : "", include),
    [journey, label, include], // eslint-disable-line react-hooks/exhaustive-deps -- labelCheck is derived from label
  );
  const knownLink = existing && !stoppedLapses.includes(existing.expiresAt) ? existing : null;
  const lapse = made?.expiresAt ?? knownLink?.expiresAt ?? null;
  const hasLink = made !== null || knownLink !== null;
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  /** Re-reads the journey in the background. A slow, failed or thrown refresh never holds a button down. */
  function refresh() {
    void bounded(Promise.resolve().then(refetch)).catch(() => {});
  }

  /** One write: the buttons are held only for the server's own answer (bounded), never for the refresh after it. */
  async function write<V>(
    send: (signal: AbortSignal) => Promise<Result<V>>,
  ): Promise<{ value: V } | null> {
    setBusy(true);
    setError(null);
    const abort = new AbortController();
    try {
      const r = await bounded(send(abort.signal));
      if (r === TIMED_OUT) {
        // Unknown outcome: the server may have done it. Stop waiting, drop any late answer (a link address that arrives
        // after the learner was told "failed" is never shown), and re-read so a link that WAS made shows up with Stop.
        abort.abort();
        setError(errorText("failed"));
        refresh();
        return null;
      }
      if (!r.ok) {
        setError(errorText(r.error));
        // "failed" is a dropped connection or an unreadable answer: the server may still have done it.
        if (r.error === "failed") refresh();
        return null;
      }
      return { value: r.value };
    } catch {
      setError(errorText("failed"));
      refresh();
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    if (busy || !labelCheck.ok) return;
    setCopied(false);
    const r = await write((signal) =>
      createJourneyShare(journey.id, labelCheck.value, include, signal),
    );
    if (!r) return;
    setMade(r.value);
    refresh();
  }

  async function stop() {
    if (busy) return;
    const r = await write((signal) => revokeJourneyShare(journey.id, signal));
    if (!r) return;
    // The link is gone: forget the address as well.
    const gone = [made?.expiresAt, existing?.expiresAt].filter((x): x is string => !!x);
    setMade(null);
    setStoppedLapses((cur) => [...cur, ...gone]);
    setCopied(false);
    refresh();
  }

  async function copy() {
    if (!made) return;
    try {
      await navigator.clipboard.writeText(made.url);
      setCopied(true);
    } catch {
      // No clipboard permission: select the address so the learner can copy it by hand.
      field.current?.focus();
      field.current?.select();
    }
  }

  async function send() {
    if (!made || !canNativeShare) return;
    try {
      await navigator.share({ url: made.url, title: journeyText("share_title") });
    } catch {
      // Dismissed, or not allowed: the copy button is still there.
    }
  }

  return (
    <Modal labelledBy={`${uid}-t`} onEscape={onClose} onBackdrop={onClose} className={SHEET}>
      <div data-share-sheet="">
        <h2 id={`${uid}-t`} className="font-display ds-type-title font-semibold text-ds-ink">
          {journeyText("share_title")}
        </h2>
        <p className="mt-1 ds-type-footnote text-ds-ink-soft">{journeyText("share_intro")}</p>

        <section data-share-preview="" className={`mt-3 ${CARD}`} aria-labelledby={`${uid}-pv`}>
          <p
            id={`${uid}-pv`}
            className="ds-type-overline font-bold uppercase tracking-wide text-ds-ink-soft"
          >
            {journeyText("share_preview_heading")}
          </p>
          {view ? (
            <>
              <h3 className="mt-1 font-display ds-type-headline font-extrabold text-ds-ink">
                {journeyText("share_view_working_on", {
                  label: view.label,
                  title: view.title,
                })}
              </h3>
              {view.date ? (
                <p className="mt-1 ds-type-footnote text-ds-ink-soft">
                  {journeyText("share_view_date", { date: dayText(view.date) })}
                </p>
              ) : null}
              {view.steps ? (
                <ol className="mt-2">
                  {view.steps.map((s) => (
                    <li
                      key={s.title}
                      className="flex items-center gap-2 border-t border-ds-line py-1.5 first:border-t-0"
                    >
                      <span
                        role="img"
                        aria-label={journeyText("share_view_stage_count", { n: s.stagesDone })}
                        className="flex gap-1"
                      >
                        {[1, 2, 3].map((n) => (
                          <i
                            key={n}
                            className={`size-2.5 rounded-full ${
                              s.stagesDone >= n ? "bg-ds-right" : "bg-ds-line"
                            }`}
                          />
                        ))}
                      </span>
                      <span className="min-w-0 flex-1 ds-type-footnote text-ds-ink">{s.title}</span>
                      <span className="ds-type-footnote text-ds-ink-soft">
                        {journeyText("share_view_stage_count", { n: s.stagesDone })}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : view.total ? (
                <p className="mt-2 ds-type-footnote text-ds-ink">
                  {journeyText("share_view_total", {
                    stages: view.total.stagesDone,
                    steps: view.total.stepsTouched,
                    total: view.total.stepsTotal,
                  })}
                </p>
              ) : null}
              {view.phrases.length > 0 ? (
                <div className="mt-2">
                  <p className="ds-type-footnote font-bold text-ds-ink">
                    {journeyText("share_phrases_heading")}
                  </p>
                  <ul>
                    {view.phrases.map((p) => (
                      <li key={p} className="ds-type-footnote text-ds-ink-soft">
                        {p}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 ds-type-overline text-ds-ink-soft">
                    {journeyText("share_phrases_note")}
                  </p>
                </div>
              ) : null}
            </>
          ) : (
            <p className="mt-1 ds-type-footnote text-ds-ink-soft">{errorText("failed")}</p>
          )}
        </section>

        <section className={`mt-3 ${CARD}`} aria-labelledby={`${uid}-ch`}>
          <h3 id={`${uid}-ch`} className="font-display ds-type-headline font-extrabold text-ds-ink">
            {journeyText("share_choose")}
          </h3>
          <label className="mt-2 block">
            <span className="ds-type-footnote font-semibold text-ds-ink">
              {journeyText("share_label_title")}
            </span>
            <input
              type="text"
              value={label}
              maxLength={SHARE_LABEL_MAX}
              autoComplete="off"
              aria-invalid={!labelCheck.ok}
              aria-describedby={`${uid}-lh`}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-2xl border border-ds-line bg-ds-card px-3 text-ds-ink"
            />
          </label>
          <p
            id={`${uid}-lh`}
            role={labelCheck.ok ? undefined : "alert"}
            className={`mt-1 ds-type-footnote ${
              labelCheck.ok ? "text-ds-ink-soft" : "font-semibold text-ds-wrong-ink"
            }`}
          >
            {labelCheck.ok ? journeyText("share_label_hint") : errorText("invalid_label")}
          </p>
          {(
            [
              ["stages", "share_include_stages"],
              ["phrases", "share_include_phrases"],
              ["dates", "share_include_dates"],
            ] as const
          ).map(([k, copyKey]) => (
            <div key={k} className="mt-2 flex items-center justify-between gap-3">
              <span className="ds-type-footnote text-ds-ink">{journeyText(copyKey)}</span>
              <DsSwitch
                on={include[k]}
                label={journeyText(copyKey)}
                onChange={(next) => setInclude((cur) => ({ ...cur, [k]: next }))}
              />
            </div>
          ))}
        </section>

        <p className="mt-3 rounded-xl bg-ds-choice-tint px-3 py-2 ds-type-footnote text-ds-ink-soft">
          {journeyText("share_never_included")}
        </p>
        <p className="mt-2 ds-type-footnote text-ds-ink-soft">{journeyText("share_anyone")}</p>
        <p className="mt-1 ds-type-footnote text-ds-ink-soft">{journeyText("share_lapse")}</p>

        {made ? (
          <div data-share-link="" className="mt-3">
            <label className="block">
              <span className="sr-only">{journeyText("share_copy")}</span>
              <input
                ref={field}
                readOnly
                value={made.url}
                onFocus={(e) => e.currentTarget.select()}
                className="min-h-12 w-full rounded-2xl border border-ds-line bg-ds-sunk px-3 ds-type-footnote text-ds-ink"
              />
            </label>
            <p className="mt-1 ds-type-footnote text-ds-ink-soft">{journeyText("share_once")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void copy()}
                className={dsButtonClass("primary", { small: true })}
              >
                {journeyText("share_copy")}
              </button>
              {canNativeShare ? (
                <button
                  type="button"
                  onClick={() => void send()}
                  className={dsButtonClass("secondary", { small: true })}
                >
                  {journeyText("share_send")}
                </button>
              ) : null}
            </div>
            <p role="status" className="mt-1 ds-type-footnote font-semibold text-ds-right-ink">
              {copied ? journeyText("share_copied") : ""}
            </p>
          </div>
        ) : null}

        {knownLink && !made && lapse ? (
          <p data-share-active="" className="mt-3 ds-type-footnote font-semibold text-ds-ink">
            {journeyText("share_active", { date: dayText(lapse) })}
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="mt-3 ds-type-footnote font-semibold text-ds-wrong-ink">
            {error}
          </p>
        ) : null}

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            disabled={busy || !labelCheck.ok || !view}
            onClick={() => void create()}
            className={dsButtonClass("primary", { full: true })}
          >
            {journeyText(hasLink ? "share_new_link" : "share_create")}
          </button>
          {hasLink ? (
            <button
              type="button"
              disabled={busy}
              aria-busy={busy}
              onClick={() => void stop()}
              className={dsButtonClass("danger", { full: true })}
            >
              {journeyText("share_stop")}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className={dsButtonClass("secondary", { full: true })}
          >
            {journeyText("pick_not_now")}
          </button>
        </div>
        {hasLink ? (
          <p className="mt-2 ds-type-footnote text-ds-ink-soft">{journeyText("share_stop_note")}</p>
        ) : null}
      </div>
    </Modal>
  );
}
