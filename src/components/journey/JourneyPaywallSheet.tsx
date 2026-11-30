import { useId, useState } from "react";
import { dsButtonClass } from "../ds/buttons";
import { Modal } from "../Modal";
import { WebPaywallSheet } from "../WebPaywall";
import { journeyText } from "./journey-text";

/** Why a journey step could not start. The two words the server answers a 402 with. */
export type JourneyPaywallReason = "journey_pro" | "journey_free_used";

const SHEET =
  "w-full max-w-md rounded-t-3xl bg-ds-surface px-5 pb-8 pt-6 sm:rounded-3xl max-h-[92dvh] overflow-y-auto";

/**
 * The sheet in front of a journey step the learner may not start. It opens ONLY because the server answered 402: never
 * from the client's own read of Pro, which can be unknown. "See Pro" opens the existing Pro paywall. No countdown, no
 * "limited": the first step stays theirs.
 */
export function JourneyPaywallSheet({
  reason,
  title,
  onClose,
}: {
  reason: JourneyPaywallReason;
  /** The journey's title, named in the "rest of {title}" line. */
  title: string;
  onClose: () => void;
}) {
  const uid = useId();
  const [pro, setPro] = useState(false);
  if (pro) return <WebPaywallSheet source="rehearsal_entry" onClose={onClose} />;

  return (
    <Modal labelledBy={`${uid}-t`} onEscape={onClose} onBackdrop={onClose} className={SHEET}>
      <div data-journey-paywall={reason}>
        <h2 id={`${uid}-t`} className="font-display ds-type-title font-semibold text-ds-ink">
          {reason === "journey_pro"
            ? journeyText("paywall_journey_pro_title", { title })
            : journeyText("paywall_journey_free_used_title")}
        </h2>
        {reason === "journey_pro" ? (
          <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 ds-type-footnote text-ds-ink">
            <li>{journeyText("paywall_journey_pro_bullet_1")}</li>
            <li>{journeyText("paywall_journey_pro_bullet_2")}</li>
            <li>{journeyText("paywall_journey_pro_bullet_3")}</li>
          </ul>
        ) : null}
        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={() => setPro(true)}
            className={dsButtonClass("primary", { full: true })}
          >
            {journeyText("paywall_see_pro")}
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
