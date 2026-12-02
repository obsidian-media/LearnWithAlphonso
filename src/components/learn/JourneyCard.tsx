import { useState } from "react";
import { COURSES, type Course } from "@/data/course-meta";
import type { UseJourney } from "@/lib/use-journey";
import { JourneyLink } from "./JourneyLink";
import { journeyText } from "./journey-learn-copy";
import { dismissalKey, dismissOffer, offerHidden } from "./journey-offer-dismissal";

const CARD =
  "my-3 rounded-2xl border-2 border-ds-line bg-ds-card px-3.5 py-3 text-ds-ink [overflow-wrap:anywhere]";
const LINK =
  "inline-flex min-h-11 items-center rounded-full bg-ds-action px-4 ds-type-footnote font-bold text-ds-on-action";

const courseLabel = (id: Course) => COURSES.find((c) => c.id === id)?.label ?? id;

/**
 * The "Your journey" slot on Learn, under the rehearsal rail card. One of: the active journey, a switch-course note,
 * the dismissible offer, a quiet retry, or nothing. It is absent while journeys are off for the account (`enabled`
 * false: the server then returns no templates, and a journey it still holds is not shown) and absent while loading.
 * A failed read is a retry here, never the offer: "could not read" is not "no journey".
 */
export function JourneyCard({
  course,
  userId,
  status,
  state,
  onRetry,
}: {
  course: Course;
  /** The signed-in account: the offer's "Not now" is remembered per account and course. */
  userId: string | null;
  status: UseJourney["status"];
  state: UseJourney["state"];
  onRetry: () => void;
}) {
  const storageKey = dismissalKey(userId ?? "unknown", course);
  // The key dismissed in this visit: another account or course is another key, so the card resets itself.
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  if (status === "loading") return null;
  if (status === "error" || !state) {
    return (
      <div
        className="my-2 flex items-center gap-2 ds-type-footnote text-ds-ink-soft"
        data-journey-error=""
      >
        <span>{journeyText("error_load")}</span>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-11 rounded-full px-3 font-semibold text-ds-brand underline"
        >
          {journeyText("retry")}
        </button>
      </div>
    );
  }
  if (!state.enabled) return null;

  const j = state.journey;
  if (j && j.course === course) {
    const next = j.next.stepKey ? j.steps.find((s) => s.key === j.next.stepKey) : undefined;
    return (
      <section
        className={CARD}
        aria-label={journeyText("card_label_active")}
        data-journey-card="active"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 flex-1 font-display text-base font-extrabold">
            {journeyText("card_title", {
              title: j.title,
              done: j.progress.done,
              total: j.progress.total,
            })}
          </h2>
          {j.draft && (
            <span className="rounded-full bg-ds-sunk px-2 py-0.5 ds-type-overline text-ds-ink-soft">
              {journeyText("card_draft")}
            </span>
          )}
        </div>
        {j.next.state === "complete" ? (
          <p className="mt-1 ds-type-footnote text-ds-ink-soft">
            {journeyText("home_complete_title")}. {journeyText("home_complete_body")}
          </p>
        ) : (
          <p className="mt-1 ds-type-footnote text-ds-ink-soft">
            {next ? `${next.title}. ` : ""}
            {j.next.state === "not_due" ? journeyText("home_nothing_due") : ""}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <JourneyLink step={next?.key} className={LINK}>
            {j.next.state === "due" ? journeyText("home_continue") : journeyText("strip_all_steps")}
          </JourneyLink>
          <span className="ds-type-footnote text-ds-ink-soft">{journeyText("ai_label")}</span>
        </div>
      </section>
    );
  }

  const other = j ?? state.otherCourseJourney;
  if (other) {
    const label = courseLabel(other.course);
    return (
      <p className={`${CARD} ds-type-footnote`} data-journey-card="other-course">
        {journeyText("card_other_course", { course: label })}
      </p>
    );
  }

  if (state.available.length === 0 || dismissedKey === storageKey || offerHidden(storageKey))
    return null;
  return (
    <section
      className={CARD}
      aria-label={journeyText("card_label_offer")}
      data-journey-card="offer"
    >
      <h2 className="font-display text-base font-extrabold">
        <JourneyLink className="block min-h-11 underline decoration-ds-line underline-offset-4">
          {journeyText("card_offer")}
        </JourneyLink>
      </h2>
      <p className="ds-type-footnote text-ds-ink-soft">{journeyText("pick_free_line")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <JourneyLink className={LINK}>{journeyText("card_offer_action")}</JourneyLink>
        <button
          type="button"
          onClick={() => {
            dismissOffer(storageKey);
            setDismissedKey(storageKey);
          }}
          className="min-h-11 rounded-full px-3 ds-type-footnote font-semibold text-ds-ink-soft"
        >
          {journeyText("pick_not_now")}
        </button>
      </div>
    </section>
  );
}
