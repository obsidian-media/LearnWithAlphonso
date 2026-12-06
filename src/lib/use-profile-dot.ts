import { QueryClientContext } from "@tanstack/react-query";
import { useContext, useEffect, useState } from "react";
import { useProgress } from "./progress";

type Challenge = { completed: boolean; progress: number; threshold: number };
type Quest = { claimed: boolean; progress: number; target: number };

/**
 * Whether something on Profile's "Team and weekly" section is waiting: a weekly challenge whose bar is full but not yet
 * completed, or a weekly quest at its target that has not been claimed. (This is the rule the old "Weekly" card on
 * Learn used for its dot. The team mission has no "new" signal, so it never lights the dot by itself.)
 */
export function weeklyClaimReady(
  challenges: readonly Challenge[] | undefined,
  quests: readonly Quest[] | undefined,
): boolean {
  return (
    (challenges ?? []).some((c) => !c.completed && c.progress >= c.threshold) ||
    (quests ?? []).some((q) => !q.claimed && q.progress >= q.target)
  );
}

/** How long a read of the weekly challenges and quests is reused before the shell asks again. */
const FRESH_MS = 60_000;

/**
 * The badge dot on the Profile tab. It reads the same two queries the cards on Profile read (so the cache is shared and
 * nothing is fetched twice), through the shell's own query client, and only when there is one: a screen drawn without a
 * client simply has no dot. The server functions load on demand, so the shell does not pull them into every page.
 */
export function useProfileDot(): boolean {
  const client = useContext(QueryClientContext);
  const hydrated = useProgress((s) => s.hydrated);
  const course = useProgress((s) => s.course);
  const [dot, setDot] = useState(false);
  useEffect(() => {
    if (!client || !hydrated) return;
    let alive = true;
    const read = () => {
      if (!alive) return;
      setDot(
        weeklyClaimReady(
          client.getQueryData<Challenge[]>(["weeklyChallenges"]),
          client.getQueryData<Quest[]>(["weeklyQuests", course]),
        ),
      );
    };
    const unsubscribe = client.getQueryCache().subscribe(read);
    void Promise.allSettled([
      client.fetchQuery({
        queryKey: ["weeklyChallenges"],
        queryFn: async () => (await import("./challenges.functions")).getWeeklyChallenges(),
        staleTime: FRESH_MS,
      }),
      client.fetchQuery({
        queryKey: ["weeklyQuests", course],
        queryFn: async () =>
          (await import("./quests.functions")).getWeeklyQuestProgress({ data: { course } }),
        staleTime: FRESH_MS,
      }),
    ]).then(read);
    read();
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [client, hydrated, course]);
  return dot;
}
