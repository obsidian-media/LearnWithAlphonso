import type { Course } from "@/data/course-meta";
import type { Result } from "./journey-api";
import type { RehearsalState } from "./rehearsal-api";

/**
 * The rehearsal state WITH journey rows (`?v=4`), loading the journey client only when it is asked for: the rehearsal
 * screens call this only once the journeys switch has said yes, so a learner with journeys off never downloads it.
 */
export async function fetchRehearsalsWithJourneysLazy(
  course: Course,
): Promise<Result<RehearsalState>> {
  const { fetchRehearsalsWithJourneys } = await import("./journey-api");
  return fetchRehearsalsWithJourneys(course);
}
