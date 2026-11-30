import { useEffect, useState } from "react";
import { authHeaders, currentUserId } from "./auth-headers";

export type JourneysFlag = {
  /**
   * true when the server said so for THIS account. With `settle`, false once it is known to be off (a failed read
   * settles as false) and null only while loading; without it, null whenever it is not a yes.
   */
  on: boolean | null;
  /** The signed-in account the answer belongs to (keys per-account local state); null until known. */
  userId: string | null;
};

/**
 * Whether journeys are on for the signed-in account: `features.journeys` from /api/app-config, sent with the learner's
 * token (the switch is per account: the preview list and the rehearsals switch). A failure reads as off, so a feature
 * that cannot be confirmed is never shown and never fetched.
 */
export function useJourneysFlag({ settle = false }: { settle?: boolean } = {}): JourneysFlag {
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
      // Off and unknown look the same to Learn (nothing is fetched or shown), so by default only a "yes" changes
      // state: a learner without journeys never causes a re-render of Learn for this. A screen that must tell
      // "known off" from "still loading" (/journey: off goes back to Learn) asks to settle, and then a completed
      // read always lands: true, or false (off, or the read failed).
      if (live && (on || settle)) setFlag({ on, userId });
    })();
    return () => {
      live = false;
    };
  }, [settle]);
  return flag;
}
