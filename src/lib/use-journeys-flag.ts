import { useEffect, useState } from "react";

/**
 * Whether Journeys is on for this deployment: the public flag `features.journeys` in /api/app-config (the answer the
 * native apps read). One request per page load. Anything but a clear `true` (a failed read, a missing key, an older
 * server) is "off", so a feature that cannot be confirmed is never shown and never asks for the journey state.
 */
let cached: Promise<boolean> | null = null;
export const _resetJourneysFlagCache = () => {
  cached = null;
};
export function journeysFlag(): Promise<boolean> {
  cached ??= fetch("/api/app-config")
    .then((r) => (r.ok ? r.json() : null))
    .then((b: { features?: { journeys?: unknown } } | null) => b?.features?.journeys === true)
    .catch(() => false);
  return cached;
}

/** "loading" until the flag is known; then "on" or "off". */
export function useJourneysFlag(): "loading" | "on" | "off" {
  const [flag, setFlag] = useState<"loading" | "on" | "off">("loading");
  useEffect(() => {
    let live = true;
    void journeysFlag().then((on) => live && setFlag(on ? "on" : "off"));
    return () => {
      live = false;
    };
  }, []);
  return flag;
}
