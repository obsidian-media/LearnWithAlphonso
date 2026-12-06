import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import type { Course } from "@/data/course-meta";
import { Icon } from "@/components/ds/Blocks";
import { goingChip } from "@/lib/rehearsal-copy";
import { shortDay } from "@/lib/rehearsal-dates";
import { EVENT_KIND_LABELS } from "@/lib/rehearsal-rules";
import { useProStatus } from "@/lib/use-pro-status";
import { useRehearsalEntry } from "@/lib/use-rehearsal-entry";
import { RehearsalPaywallSheet } from "../rehearsal/RehearsalPaywallSheet";
import { CARD, CardBody } from "./RailCard";

/** The Practice hub's version: one slim row (icon, name, what it holds) instead of a small rail card. */
const ROW =
  "relative flex min-h-11 items-center gap-3 rounded-2xl border-2 border-ds-line bg-ds-card px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-choice";

function RowBody({
  icon,
  label,
  value,
  badge,
}: {
  icon: string;
  label: string;
  value: string;
  badge?: ReactNode;
}) {
  return (
    <>
      <Icon name={icon} size={28} />
      <span className="min-w-0 flex-1">
        <span className="ds-type-footnote block font-extrabold leading-tight text-ds-ink">
          {label}
        </span>
        <span className="ds-type-caption block leading-tight text-ds-ink-soft">{value}</span>
      </span>
      {badge}
      <span aria-hidden="true" className="text-ds-ink-soft">
        ›
      </span>
    </>
  );
}

/**
 * The entry to Rehearsals: "Rehearse / a real talk" before a plan exists, the event and its day once one does. For a
 * learner who is not Pro and has used the free rehearsal, a tap opens the Pro sheet right here (at the moment of
 * intent) instead of a screen that cannot be used. Absent while the server flag is off or the state cannot be read.
 *
 * It lived as the first card of Learn's "For you" rail; now it is a slim row in the Practice hub (`row`), and it
 * stays a small card where a rail still wants one.
 */
export function RehearsalRailCard({ course, row = false }: { course: Course; row?: boolean }) {
  const entry = useRehearsalEntry(course);
  const pro = useProStatus();
  const [sheet, setSheet] = useState(false);
  const cardClass = row ? ROW : CARD;
  const Body = row ? RowBody : CardBody;
  if (entry.status !== "ready" || !entry.state) return null;
  const { actives, freeAvailable, history } = entry.state;

  // The nearest event, as the server ordered them. A tap always opens ITS plan; the rest are on the list (one way in).
  const nearest = actives[0]?.rehearsal;
  if (nearest) {
    const value = `${EVENT_KIND_LABELS[nearest.eventKind]}${
      nearest.eventDate ? ` · ${shortDay(nearest.eventDate)}` : ""
    }`;
    const going = actives.length > 1 ? goingChip(actives.length) : null;
    return (
      <Link
        to="/rehearse"
        search={{ id: nearest.id }}
        aria-label={`Rehearsal: ${value}${going ? `, ${going}` : ""}`}
        className={cardClass}
      >
        <Body
          icon="speech_balloon"
          label="Rehearsal"
          value={value}
          badge={
            going ? (
              <span
                aria-hidden="true"
                className={`rounded-full bg-ds-choice-tint px-1.5 py-0.5 ds-type-overline text-ds-brand ${
                  row ? "" : "absolute right-2 top-2"
                }`}
              >
                {going}
              </span>
            ) : null
          }
        />
      </Link>
    );
  }

  const label = "Rehearse a real talk";
  if (!freeAvailable && pro.state === "free") {
    return (
      <>
        <button
          type="button"
          aria-label={label}
          onClick={() => setSheet(true)}
          className={cardClass}
        >
          <Body icon="speech_balloon" label="Rehearse" value="a real talk" />
        </button>
        {sheet && (
          <RehearsalPaywallSheet done={history[0] ?? null} onClose={() => setSheet(false)} />
        )}
      </>
    );
  }
  return (
    <Link to="/rehearse" aria-label={label} className={cardClass}>
      <Body icon="speech_balloon" label="Rehearse" value="a real talk" />
    </Link>
  );
}
