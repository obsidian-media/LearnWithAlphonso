import { JOURNEY_USAGE_EVENT_NAMES } from "./ops-events-config";
import { OPS_EVENT_SUCCESS_PATH_TIMEOUT_MS, recordOpsEvent } from "./ops-events.server";

/**
 * Counts-only usage of Journeys, written as rows in ops_events like the rehearsal counts. A row holds the event name and
 * ONE closed-list label. It carries NO account id, no token, no step key (only a position 1 to 8) and no text, so it
 * can only be counted, never traced to a learner.
 *
 *   journey_started        course: fr | es | en
 *   journey_ended          reason: changed | finished | deleted
 *   journey_date           mode: set | not_sure | changed
 *   journey_step_started   position: 1 to 8
 *   journey_step_finished  position: 1 to 8
 *   journey_paywall        reason: journey_pro | journey_free_used
 *   journey_share          action: created | revoked | viewed
 *
 * There is no "expired_viewed": the public read answers every dead link (expired, revoked, unknown, malformed) with the
 * same nothing, and telling an expired one apart would need the read to say more (a second query or a different
 * answer on the public path). The count is not worth that, so it is not declared.
 *
 * Fire-and-forget by the ops-event rules: it never throws and a slow database adds at most the short success-path wait.
 */
const POSITIONS = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;
export const LABELS = {
  journey_started: { key: "course", values: ["fr", "es", "en"] },
  journey_ended: { key: "reason", values: ["changed", "finished", "deleted"] },
  journey_date: { key: "mode", values: ["set", "not_sure", "changed"] },
  journey_step_started: { key: "position", values: POSITIONS },
  journey_step_finished: { key: "position", values: POSITIONS },
  journey_paywall: { key: "reason", values: ["journey_pro", "journey_free_used"] },
  journey_share: { key: "action", values: ["created", "revoked", "viewed"] },
} as const;

export type JourneyUsageEvent = keyof typeof LABELS;
export const JOURNEY_USAGE_EVENTS = Object.keys(LABELS) as JourneyUsageEvent[];

// The names the System health page lists (ops-events-config.ts) are the ones emitted here.
const _sameNames: readonly JourneyUsageEvent[] = JOURNEY_USAGE_EVENT_NAMES;
void _sameNames;

type LabelOf<E extends JourneyUsageEvent> = (typeof LABELS)[E]["values"][number];

/** The row detail for an event, or null when the label is not on its closed list. Pure. */
export function journeyUsageDetail(
  event: JourneyUsageEvent,
  detail: Record<string, unknown>,
): Record<string, string> | null {
  const spec = LABELS[event];
  if (!spec) return null;
  const value = detail[spec.key];
  if (typeof value !== "string" || !(spec.values as readonly string[]).includes(value)) return null;
  return { [spec.key]: value };
}

export async function recordJourneyUsage<E extends JourneyUsageEvent>(
  event: E,
  detail: Record<(typeof LABELS)[E]["key"], LabelOf<E>>,
): Promise<void> {
  try {
    const clean = journeyUsageDetail(event, detail);
    if (!clean) return;
    await recordOpsEvent(event, clean, null, OPS_EVENT_SUCCESS_PATH_TIMEOUT_MS);
  } catch {
    // Never the caller's problem.
  }
}
