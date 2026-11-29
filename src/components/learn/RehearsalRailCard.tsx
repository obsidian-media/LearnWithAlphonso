import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Course } from "@/data/course-meta";
import { goingChip } from "@/lib/rehearsal-copy";
import { shortDay } from "@/lib/rehearsal-dates";
import { EVENT_KIND_LABELS } from "@/lib/rehearsal-rules";
import { useProStatus } from "@/lib/use-pro-status";
import { useRehearsalEntry } from "@/lib/use-rehearsal-entry";
import { RehearsalPaywallSheet } from "../rehearsal/RehearsalPaywallSheet";
import { CARD, CardBody } from "./RailCard";

/**
 * The entry to Rehearsals: the FIRST card in Learn's For you rail (a tester could not find it at the far end of a sideways rail). "Rehearse / a real talk" before a plan exists, the
 * event and its day once one does. For a learner who is not Pro and has used the free rehearsal, a tap opens the Pro
 * sheet right here (at the moment of intent) instead of a screen that cannot be used. Absent while the server flag is
 * off or the state cannot be read.
 */
export function RehearsalRailCard({ course }: { course: Course }) {
  const entry = useRehearsalEntry(course);
  const pro = useProStatus();
  const [sheet, setSheet] = useState(false);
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
        className={CARD}
      >
        <CardBody
          icon="speech_balloon"
          label="Rehearsal"
          value={value}
          badge={
            going ? (
              <span
                aria-hidden="true"
                className="absolute right-2 top-2 rounded-full bg-ds-choice-tint px-1.5 py-0.5 ds-type-overline text-ds-brand"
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
        <button type="button" aria-label={label} onClick={() => setSheet(true)} className={CARD}>
          <CardBody icon="speech_balloon" label="Rehearse" value="a real talk" />
        </button>
        {sheet && (
          <RehearsalPaywallSheet done={history[0] ?? null} onClose={() => setSheet(false)} />
        )}
      </>
    );
  }
  return (
    <Link to="/rehearse" aria-label={label} className={CARD}>
      <CardBody icon="speech_balloon" label="Rehearse" value="a real talk" />
    </Link>
  );
}
