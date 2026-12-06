import { useProgress } from "@/lib/progress";
import { useTeamMission } from "@/lib/use-team-mission";
import { useWeeklyChallenges } from "@/lib/use-weekly-challenges";
import { useWeeklyQuests } from "@/lib/use-weekly-quests";
import { TeamMissionCard } from "../TeamMissionCard";
import { WeeklyChallengesCard } from "../WeeklyChallengesCard";
import { WeeklyQuestsCard } from "../WeeklyQuestsCard";

/**
 * "Team and weekly": the team's shared mission, this week's challenges and the weekly quests, as one section of the
 * Profile tab. They used to open in place from Learn's "For you" rail; the Profile tab's dot says when a reward is
 * waiting (src/lib/use-profile-dot.ts). Each card keeps its own loading, retry and "nothing to show" behaviour, and the
 * whole section is absent when none of them has anything (no team, no challenges, no quests, nothing failed).
 */
export function TeamWeeklySection() {
  const course = useProgress((s) => s.course);
  const team = useTeamMission();
  const challenges = useWeeklyChallenges();
  const quests = useWeeklyQuests(course);
  const showTeam = team.showError || Boolean(team.mission);
  const showWeekly =
    challenges.failed ||
    (challenges.challenges?.length ?? 0) > 0 ||
    (quests.quests?.length ?? 0) > 0;
  if (!showTeam && !showWeekly) return null;
  return (
    <section aria-labelledby="team-weekly-heading" data-team-weekly="" className="grid gap-3">
      <h2 id="team-weekly-heading" className="ds-type-title text-ds-ink">
        Team and weekly
      </h2>
      {showTeam ? <TeamMissionCard nested /> : null}
      {showWeekly ? (
        <>
          <WeeklyChallengesCard nested />
          <WeeklyQuestsCard course={course} nested />
        </>
      ) : null}
    </section>
  );
}
