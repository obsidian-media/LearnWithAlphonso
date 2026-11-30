import { useEffect, useState } from "react";
import { authHeaders, currentUserId } from "./auth-headers";

export type JourneysFlag = {
  /** true only when the server said so for THIS account; null while unknown, when off, and when it could not be read. */
  on: boolean | null;
  /** The signed-in account the answer belongs to (keys per-account local state); null until known. */
  userId: string | null;
};

/**
 * Whether journeys are on for the signed-in account: `features.journeys` from /api/app-config, sent with the learner's
 * token (the switch is per account: the preview list and the rehearsals switch). A failure reads as off, so a feature
 * that cannot be confirmed is never shown and never fetched.
 */
export function useJourneysFlag(): JourneysFlag {
  const [flag, setFlag] = useState<JourneysFlag>({ on: null, userId: null });
  useEffect(() => {
    let live = true;
    void (async () => {
      let on = false;
      let userId: string | null = null;
      try {
        userId = await currentUserId();
        const r = await fetch("/api/app-config", { headers: await authHeaders() });
        const b = r.ok ? ((await r.json()) as { features?: { journeys?: unknown } }) : null;
        on = b?.features?.journeys === true;
      } catch {
        on = false;
      }
      // Off and unknown look the same to every screen (nothing is fetched or shown), so only a "yes" changes state:
      // a learner without journeys never causes a re-render of the page for this.
      if (live && on) setFlag({ on, userId });
    })();
    return () => {
      live = false;
    };
  }, []);
  return flag;
}
