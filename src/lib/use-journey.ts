import { useCallback, useEffect, useRef, useState } from "react";
import type { Course } from "@/data/course-meta";
import { fetchJourney, type JourneyState } from "./journey-api";

export type UseJourney = {
  /** "error" is a failed read: a retry, never "no journey". */
  status: "loading" | "ready" | "error";
  state: JourneyState | null;
  refetch(): Promise<void>;
};

/** The learner's journey state for a course; refetched on mount, on window focus and when the tab becomes visible. */
export function useJourney(course: Course): UseJourney {
  const [status, setStatus] = useState<UseJourney["status"]>("loading");
  const [state, setState] = useState<JourneyState | null>(null);
  const seq = useRef(0);

  const refetch = useCallback(async () => {
    const mine = ++seq.current;
    const r = await fetchJourney(course);
    if (mine !== seq.current) return;
    if (r.ok) {
      setState(r.value);
      setStatus("ready");
    } else {
      setStatus("error");
    }
  }, [course]);

  useEffect(() => {
    setStatus("loading");
    setState(null);
    void refetch();
    const counter = seq;
    const onFocus = () => void refetch();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refetch();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      counter.current++;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [course, refetch]);

  return { status, state, refetch };
}
