import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { JourneyAvailable } from "@/lib/journey-api";
import { AiLabel } from "../AiLabel";
import { JourneyDateSheet } from "./JourneyDateSheet";
import { journeyText, varietyBadge, varietyLabel } from "./journey-text";

/**
 * Pick a journey. The learner's choice is held by the template's ID, never by position ("the first one"), and the
 * date sheet opens for that template. A failed start comes back as text to show in the sheet.
 */
export function JourneyPick({
  available,
  today,
  pro,
  onStart,
}: {
  available: JourneyAvailable[];
  /** Pro as the server read it. The free-step line shows only when the learner is KNOWN not to be Pro: unknown is never free. */
  pro: boolean | null;
  /** The learner's today. Before a journey exists the server has no day to give, so the screen passes the device's calendar day. */
  today: string;
  onStart: (templateId: string, anchorDate: string | null) => Promise<string | null>;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = available.find((a) => a.id === picked) ?? null;

  return (
    <div data-journey-pick="" className="px-4 pb-8 pt-4">
      <section className="flex items-end gap-3 overflow-hidden rounded-3xl bg-ds-hero p-4 text-ds-on-hero">
        <div className="min-w-0 flex-1">
          <h1 className="font-display ds-type-title font-extrabold">{journeyText("pick_title")}</h1>
          <p className="mt-1.5 ds-type-footnote text-ds-on-hero-soft">
            {journeyText("pick_blurb")}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-2 ds-type-caption text-ds-on-hero-soft">
            <AiLabel />
            <span>{journeyText("ai_label")}</span>
          </p>
        </div>
        <img
          src="/mascots/alphonso-welcome-door.webp"
          alt=""
          width={120}
          height={150}
          className="h-[130px] w-auto max-w-[36%] shrink-0 object-contain"
        />
      </section>

      <h2 className="mt-5 font-display ds-type-headline font-extrabold text-ds-ink">
        {journeyText("pick_heading")}
      </h2>
      <p className="mt-0.5 ds-type-footnote text-ds-ink-soft">{journeyText("pick_heading_hint")}</p>

      <ul className="mt-3 flex flex-col gap-3">
        {available.map((a) => {
          const variety = varietyLabel(a.variety);
          const badge = varietyBadge(a.variety);
          return (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => setPicked(a.id)}
                className="flex min-h-11 w-full gap-3 rounded-2xl border-2 border-ds-line bg-ds-card p-3.5 text-left hover:border-ds-choice focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-choice"
              >
                {badge ? (
                  <span
                    aria-hidden="true"
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-ds-choice-tint font-display ds-type-footnote font-extrabold text-ds-choice"
                  >
                    {badge}
                  </span>
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block font-display ds-type-headline font-extrabold text-ds-ink">
                    {a.title}
                  </span>
                  <span className="mt-0.5 block ds-type-footnote text-ds-ink-soft">{a.blurb}</span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-ds-choice-tint px-2.5 py-0.5 ds-type-caption font-bold text-ds-choice">
                      {journeyText("pick_steps_count", { n: a.steps })}
                    </span>
                    {variety ? (
                      <span className="rounded-full bg-ds-choice-tint px-2.5 py-0.5 ds-type-caption font-bold text-ds-choice">
                        {variety}
                      </span>
                    ) : null}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        <li>
          <Link
            to="/rehearse"
            className="block min-h-11 rounded-2xl border-2 border-dashed border-ds-line bg-ds-card p-3.5 ds-type-footnote font-semibold text-ds-brand"
          >
            <span className="block font-bold">{journeyText("pick_something_else")}</span>
            <span className="mt-0.5 block font-normal text-ds-ink-soft">
              {journeyText("pick_something_else_hint")}
            </span>
          </Link>
        </li>
      </ul>

      {pro === false && available.some((a) => a.firstStepFree === true) ? (
        <p className="mt-4 ds-type-footnote text-ds-ink-soft">{journeyText("pick_free_line")}</p>
      ) : null}
      <p className="mt-2 ds-type-footnote text-ds-ink-soft">{journeyText("home_no_advice")}</p>

      {chosen ? (
        <JourneyDateSheet
          title={chosen.title}
          dateLabel={chosen.dateLabel}
          today={today}
          initialDate={null}
          submitLabel={journeyText("date_plan_button")}
          onSubmit={(d) => onStart(chosen.id, d)}
          onClose={() => setPicked(null)}
        />
      ) : null}
    </div>
  );
}
