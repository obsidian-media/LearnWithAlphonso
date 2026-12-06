import type { Course } from "@/data/course-meta";
import { usePath } from "@/lib/learning-path-client";
import { useJourney } from "@/lib/use-journey";
import { useJourneysFlag } from "@/lib/use-journeys-flag";
import { useRehearsalEntry } from "@/lib/use-rehearsal-entry";
import { JourneyCard } from "../learn/JourneyCard";
import { PinnedRehearsalRows, RehearsalHero, useHeroPinned } from "../learn/PinnedRehearsal";
import { RehearsalFirstRunLine } from "../learn/RehearsalFirstRunLine";
import { RehearsalRailCard } from "../learn/RehearsalRailCard";
import { SituationsStrip } from "../learn/SituationsStrip";

/**
 * "Your rehearsal" and "Your journey": where Rehearsals and Journeys live now that Learn is lessons first. They used
 * to be a hero, a rail chip, pinned rows, a first-run line, a situations strip and a card on Learn; here they are two
 * compact groups near the top of the Practice hub, under exactly the conditions they had on Learn:
 *
 *  - Rehearsals show only while the server has them on (the entry, the pinned rows and the first-run line each read
 *    that), and the event-day warm-up shows on the day of the event.
 *  - Journeys are fetched and shown ONLY when the account's journeys switch is known to be on; while it is unknown or
 *    off there is no /api/journey request and nothing on screen.
 *
 * With nothing to show the whole block is empty (and hidden), so the hub starts with its usual calls.
 */
export function PracticeFocus({ course }: { course: Course }) {
  const journeysFlag = useJourneysFlag();
  const journeysOn = journeysFlag.on === true;
  const journey = useJourney(course, { enabled: journeysOn });
  const journeyState = journeysOn ? journey.state : null;
  const { state: pathState } = usePath(course);
  const heroPinned = useHeroPinned(course);
  const entry = useRehearsalEntry(course);

  const path = pathState.kind === "ready" ? pathState.path : null;
  // The event-day item is the hero below, so the list does not say it twice.
  const pinned = (path?.pinned ?? []).filter((p) => !(heroPinned && p.hero));
  const pinnedMore = path?.pinnedMore ?? 0;
  const hasEntry = entry.status === "ready" && Boolean(entry.state);
  const showRehearsal = Boolean(heroPinned) || pinned.length > 0 || pinnedMore > 0 || hasEntry;

  return (
    <div data-practice-focus="" className="grid gap-3 empty:hidden">
      {showRehearsal && (
        <section aria-labelledby="practice-rehearsal" className="grid gap-2">
          <h2 id="practice-rehearsal" className="ds-type-title text-ds-ink">
            Your rehearsal
          </h2>
          {heroPinned && <RehearsalHero item={heroPinned} />}
          <RehearsalRailCard course={course} row />
          <PinnedRehearsalRows pinned={pinned} pinnedMore={pinnedMore} />
          <RehearsalFirstRunLine course={course} />
        </section>
      )}
      {/* The journey's own pieces carry their headings ("My situations", "Your journey"), and say nothing when off. */}
      <div data-practice-journey="" className="empty:hidden">
        <SituationsStrip course={course} state={journeyState} />
        {journeysOn && (
          <JourneyCard
            course={course}
            userId={journeysFlag.userId}
            status={journey.status}
            state={journey.state}
            onRetry={() => void journey.refetch()}
          />
        )}
      </div>
    </div>
  );
}
