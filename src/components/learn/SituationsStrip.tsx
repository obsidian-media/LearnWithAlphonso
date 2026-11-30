import type { Course } from "@/data/course-meta";
import type { JourneyState } from "@/lib/journey-api";
import { JourneyLink } from "./JourneyLink";
import { fromLine, journeyText } from "./journey-learn-copy";

/**
 * "My situations": up to three chips above the Learn map, drawn from the server's `situations` (it already picked the
 * next steps that are not done or skipped). Absent when journeys are off for the account, when the state could not be
 * read (null), when the journey is in another course, and when there are no situations. The map is not touched.
 */
export function SituationsStrip({ course, state }: { course: Course; state: JourneyState | null }) {
  if (!state || !state.enabled) return null;
  const j = state.journey;
  if (!j || j.course !== course) return null;
  const chips = j.situations.slice(0, 3);
  if (chips.length === 0) return null;
  return (
    <section className="my-3" aria-label={journeyText("strip_title")} data-situations-strip="">
      <div className="mb-1 flex items-center gap-2">
        <h2 className="min-w-0 flex-1 font-display text-base font-extrabold text-ds-ink">
          {journeyText("strip_title")}
        </h2>
        <JourneyLink className="inline-flex min-h-11 items-center px-2 ds-type-footnote font-semibold text-ds-brand">
          {journeyText("strip_all_steps")}
        </JourneyLink>
      </div>
      <ul className="m-0 flex list-none gap-2 overflow-x-auto p-0 pb-1">
        {chips.map((c) => (
          <li key={c.stepKey} className="min-w-0 shrink-0 basis-40">
            <JourneyLink
              step={c.stepKey}
              className="block min-h-11 rounded-2xl border border-l-4 border-ds-line border-l-ds-action bg-ds-card p-2.5 text-ds-ink [overflow-wrap:anywhere]"
            >
              <span className="block text-sm font-bold">{c.title}</span>
              <span className="block ds-type-footnote text-ds-ink-soft">{fromLine(c.from)}</span>
            </JourneyLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
