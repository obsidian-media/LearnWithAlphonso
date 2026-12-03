import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Course } from "@/data/courses";
import { usePath } from "@/lib/learning-path-client";
import { pathGoalCard } from "@/lib/path-goal-card";
import { useTeamMission } from "@/lib/use-team-mission";
import { useWeeklyChallenges } from "@/lib/use-weekly-challenges";
import { useWeeklyQuests } from "@/lib/use-weekly-quests";
import { TeamMissionCard } from "../TeamMissionCard";
import { WeeklyChallengesCard } from "../WeeklyChallengesCard";
import { WeeklyQuestsCard } from "../WeeklyQuestsCard";
import { CARD, CardBody } from "./RailCard";
import { RehearsalRailCard } from "./RehearsalRailCard";

/**
 * Learn's "For you" rail: Rehearse (first, when on), Review, the goal path, the team mission and this week's challenges as one row of small
 * cards. Review and the path open their screens; the team mission and challenges open their full card in place below
 * the rail (they have no screen of their own). Each card says what it holds in its accessible name.
 */
/** What a card whose read failed says: the card itself is the retry (a failed read is not a dead end). */
const FAILED_VALUE = "Couldn't load. Tap to retry";

export function ForYouRail({ course, dueCount }: { course: Course; dueCount: number }) {
  const { state, reload } = usePath(course);
  const team = useTeamMission();
  const challenges = useWeeklyChallenges();
  const quests = useWeeklyQuests(course);
  const [open, setOpen] = useState<"team" | "weekly" | null>(null);

  const goal = state.kind === "ready" ? pathGoalCard(state.path) : pathGoalCard(null);
  const pathHref = state.kind === "ready" ? "/path" : "/path/build";
  const pathLabel = "My path";
  const pathValue =
    state.kind !== "ready"
      ? "Set a goal"
      : state.path.goal.suggested
        ? "Suggested for you"
        : goal.headline;
  // Until the path is known there is no goal to show and no planner to offer.
  const pathKnown = state.kind === "ready" || state.kind === "none";

  const showTeam = team.showError || Boolean(team.mission);
  const teamValue = team.showError
    ? FAILED_VALUE
    : team.mission?.status === "needs_members"
      ? "Invite a friend"
      : team.mission?.status === "complete"
        ? "Complete"
        : `${team.mission?.percent ?? 0}% done`;

  const list = challenges.challenges ?? [];
  const questList = quests.quests ?? [];
  const showWeekly = challenges.failed || list.length > 0 || questList.length > 0;
  const doneCount = list.filter((c) => c.completed).length;
  const weeklyValue = challenges.failed
    ? FAILED_VALUE
    : list.length === 0
      ? `${questList.length} quests`
      : `${doneCount} of ${list.length} done`;
  // A challenge whose bar is full but not yet completed is a reward waiting to be claimed.
  // A quest at its target that has not been claimed is the same: the Claim button is inside.
  const claimReady =
    list.some((c) => !c.completed && c.progress >= c.threshold) ||
    questList.some((q) => !q.claimed && q.progress >= q.target);

  return (
    <section aria-label="For you" className="grid gap-2">
      <h2 className="font-display text-lg font-extrabold text-ds-ink">For you</h2>
      {/* A soft fade on the right edge says the row scrolls: without it the fourth card was just cut off. The fade is
          as wide as the row's right padding (w-4 = px-4), so at the end of the scroll the last card is clear of it.
          min-w-0: a grid item sizes to its content, and the nowrap cards would stretch the page sideways. */}
      <div
        data-rail-fade=""
        className="relative -mx-4 min-w-0 after:pointer-events-none after:absolute after:inset-y-0 after:right-0 after:w-4 after:bg-gradient-to-l after:from-ds-surface after:to-transparent after:content-['']"
      >
        <div className="flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {/* First, so it is seen without scrolling the rail sideways. Absent unless the server has Rehearsals on. */}
          <RehearsalRailCard course={course} />
          <Link
            to="/review"
            aria-label={
              dueCount > 0
                ? `Review missed items, ${dueCount} item${dueCount === 1 ? "" : "s"} due`
                : "Review missed items"
            }
            className={CARD}
          >
            <CardBody
              icon="books"
              label="Review"
              value={dueCount > 0 ? `${dueCount} due` : "All caught up"}
              badge={
                dueCount > 0 ? (
                  <span
                    aria-hidden="true"
                    className="absolute right-2.5 top-2.5 size-2 rounded-full bg-ds-heart"
                  />
                ) : null
              }
            />
          </Link>
          {pathKnown ? (
            <Link
              to={pathHref}
              aria-label={`${pathLabel}: ${goal.headline}. ${goal.detail}`}
              className={CARD}
            >
              <CardBody icon="compass" label={pathLabel} value={pathValue} />
            </Link>
          ) : state.kind === "loading" ? (
            <div aria-busy="true" aria-label="My path: loading" role="group" className={CARD}>
              <CardBody icon="compass" label="My path" value="Loading" />
            </div>
          ) : (
            <button
              type="button"
              aria-label="My path: couldn't load. Try again"
              onClick={() => void reload()}
              className={CARD}
            >
              <CardBody icon="compass" label="My path" value={FAILED_VALUE} />
            </button>
          )}
          {showTeam && (
            <button
              type="button"
              aria-expanded={open === "team"}
              aria-controls="for-you-detail"
              aria-label={`Team mission: ${teamValue}`}
              onClick={() => {
                if (team.showError) team.retry();
                setOpen(open === "team" ? null : "team");
              }}
              className={CARD}
            >
              <CardBody icon="handshake" label="Team mission" value={teamValue} />
            </button>
          )}
          {showWeekly && (
            <button
              type="button"
              aria-expanded={open === "weekly"}
              aria-controls="for-you-detail"
              aria-label={`Weekly challenges: ${weeklyValue}${claimReady ? ", reward ready to claim" : ""}`}
              onClick={() => {
                if (challenges.failed) challenges.retry();
                setOpen(open === "weekly" ? null : "weekly");
              }}
              className={CARD}
            >
              <CardBody
                icon="star"
                label="Weekly"
                value={weeklyValue}
                badge={
                  claimReady ? (
                    <span
                      aria-hidden="true"
                      className="absolute right-2.5 top-2.5 size-2 rounded-full bg-ds-heart"
                    />
                  ) : null
                }
              />
            </button>
          )}
        </div>
      </div>
      <div id="for-you-detail" data-sheet>
        {open === "team" && showTeam ? <TeamMissionCard nested /> : null}
        {open === "weekly" && showWeekly ? (
          <div className="grid gap-3">
            <WeeklyChallengesCard nested />
            <WeeklyQuestsCard course={course} nested />
          </div>
        ) : null}
      </div>
    </section>
  );
}
