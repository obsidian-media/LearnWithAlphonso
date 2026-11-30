import { useState } from "react";
import { gateCopy, paywallSummary } from "@/lib/rehearsal-copy";
import { MAX_ACTIVE_PRO, type EventKind } from "@/lib/rehearsal-rules";
import type { JourneyPaywallReason } from "../journey/JourneyPaywallSheet";
import { LazyJourneyPaywallSheet } from "./journey-lazy";
import { Modal } from "../Modal";
import { WebPaywallSheet } from "../WebPaywall";

/** Why the learner is stopped. The same three words the server answers with (402 free_used / pro_needed, 409 limit_reached). */
export type GateReason = "free_used" | "pro_needed" | "limit_reached" | JourneyPaywallReason;

const SHEET = "w-full max-w-md rounded-t-3xl bg-ds-surface px-5 pb-8 pt-6 sm:rounded-3xl";
const PRIMARY = "flex-1 rounded-full bg-ds-brand px-5 py-3 font-semibold text-ds-card";
const SECONDARY = "flex-1 rounded-full border border-ds-line px-5 py-3 font-semibold text-ds-ink";

/**
 * The sheet in front of a rehearsal the learner cannot start, one variant per `reason`:
 * - free_used, nothing going: the spent free rehearsal, naming what they already did (the original sheet);
 * - free_used with `inUse`: the one free rehearsal is still going, so a second needs Pro;
 * - pro_needed: not Pro (a lapsed Pro) with rehearsals going; what they have keeps working;
 * - limit_reached: Pro at `max` active: make room. Pro only, and one button; free learners never see it.
 * - journey_pro / journey_free_used: a journey step the server refused with a 402 (its two reasons); the journey sheet,
 *   named for the journey (`journeyTitle`).
 * "See Pro" opens the existing Pro paywall (the same purchase flow as everywhere); the store shows the price.
 */
export function RehearsalPaywallSheet({
  done,
  onClose,
  reason = "free_used",
  inUse = false,
  max = MAX_ACTIVE_PRO,
  journeyTitle = "",
}: {
  done: { eventKind: EventKind; runs: number; stagesDone: number; corrections: number } | null;
  onClose: () => void;
  reason?: GateReason;
  /** free_used only: the free rehearsal is still going (not finished), so say "in use" rather than "used". */
  inUse?: boolean;
  /** limit_reached and pro_needed: how many Pro may hold (the server's `maxActivePro`). */
  max?: number;
  /** journey_pro only: the journey's title, named in "the rest of {title} is part of Pro". */
  journeyTitle?: string;
}) {
  const [pro, setPro] = useState(false);

  if (reason === "journey_pro" || reason === "journey_free_used")
    return <LazyJourneyPaywallSheet reason={reason} title={journeyTitle} onClose={onClose} />;

  if (pro) return <WebPaywallSheet source="rehearsal_entry" onClose={onClose} />;

  if (reason === "limit_reached") {
    const c = gateCopy.cap(max);
    return (
      <Modal
        labelledBy="rehearsal-pro-title"
        onEscape={onClose}
        onBackdrop={onClose}
        className={SHEET}
      >
        <div>
          <p className="ds-type-caption font-semibold uppercase tracking-wide text-ds-ink-soft">
            {c.tag}
          </p>
          <h2
            id="rehearsal-pro-title"
            className="mt-1 font-display ds-type-title font-semibold text-ds-ink"
          >
            {c.title}
          </h2>
          <p className="mt-2 ds-type-footnote text-ds-ink-soft">{c.body}</p>
          <div className="mt-5 flex">
            <button type="button" onClick={onClose} className={PRIMARY}>
              Got it
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  const variant =
    reason === "pro_needed" ? gateCopy.proNeeded(max) : inUse ? gateCopy.freeInUse : null;
  return (
    <Modal
      labelledBy="rehearsal-pro-title"
      onEscape={onClose}
      onBackdrop={onClose}
      className={SHEET}
    >
      <div>
        {variant ? (
          <>
            <p className="ds-type-caption font-semibold uppercase tracking-wide text-ds-ink-soft">
              {variant.tag}
            </p>
            <h2
              id="rehearsal-pro-title"
              className="mt-1 font-display ds-type-title font-semibold text-ds-ink"
            >
              {variant.title}
            </h2>
            <p className="mt-2 ds-type-footnote text-ds-ink-soft">{variant.body}</p>
            <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 ds-type-footnote text-ds-ink">
              {variant.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <h2
              id="rehearsal-pro-title"
              className="font-display ds-type-title font-semibold text-ds-ink"
            >
              Rehearsals are part of Pro
            </h2>
            <p className="mt-1 ds-type-headline font-semibold text-ds-ink">
              You have used your free rehearsal
            </p>
            <p className="mt-2 ds-type-footnote text-ds-ink-soft">{paywallSummary(done)}</p>
            <ul className="mt-3 flex flex-col gap-1.5 ds-type-footnote text-ds-ink">
              <li>Your plan and run history stay readable.</li>
              <li>Recaps and Alphonso&apos;s memory stay free.</li>
            </ul>
          </>
        )}
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={() => setPro(true)} className={PRIMARY}>
            See Pro
          </button>
          <button type="button" onClick={onClose} className={SECONDARY}>
            Not now
          </button>
        </div>
        <p className="mt-3 ds-type-caption text-ds-ink-soft">
          The price is shown by the store before you pay. You can cancel any time in your store
          settings.
        </p>
      </div>
    </Modal>
  );
}
