import type { ActiveRehearsal } from "./rehearsal-api";

/** What tapping "Add a rehearsal" does first. The server is still the authority: an "open" can be refused after. */
export type AddGate =
  | { kind: "open" }
  | { kind: "sheet"; reason: "free_used" | "pro_needed" | "limit_reached"; inUse: boolean };

/**
 * The local check in front of the add flow (8.2 step 1), so the common refusal costs no request.
 * - Pro: below `max` active rehearsals the add flow opens, at `max` the cap sheet (Pro only).
 * - Not Pro, with one going: if it was made under Pro (`free` false) this is a lapsed Pro (pro_needed); if it is the
 *   one free rehearsal it is "in use". Never the cap sheet: a free learner is never told about a cap of 3.
 * - Not Pro, nothing going: the add flow while the free one is unused, else the spent-free sheet.
 * - Pro status still loading or unreadable: open it. The server answers 402/409 and the same sheets appear then.
 */
export function addGate(input: {
  pro: "pro" | "free" | "loading" | "error";
  actives: readonly Pick<ActiveRehearsal, "rehearsal">[];
  freeAvailable: boolean;
  max: number;
  /** Just paid, still activating: not a lapse, so the server decides. */
  justPaid?: boolean;
}): AddGate {
  const { pro, actives, freeAvailable, max, justPaid = false } = input;
  if (pro === "pro")
    return actives.length >= max
      ? { kind: "sheet", reason: "limit_reached", inUse: false }
      : { kind: "open" };
  if (pro !== "free" || justPaid) return { kind: "open" };
  if (actives.length > 0)
    return actives.some((a) => !a.rehearsal.free)
      ? { kind: "sheet", reason: "pro_needed", inUse: true }
      : { kind: "sheet", reason: "free_used", inUse: true };
  return freeAvailable ? { kind: "open" } : { kind: "sheet", reason: "free_used", inUse: false };
}

/** A lapsed Pro: not Pro, yet a rehearsal made under Pro is still going. Drives the banner. */
export function isProLapsed(
  pro: "pro" | "free" | "loading" | "error",
  actives: readonly Pick<ActiveRehearsal, "rehearsal">[],
  justPaid = false,
): boolean {
  return pro === "free" && !justPaid && actives.some((a) => !a.rehearsal.free);
}
