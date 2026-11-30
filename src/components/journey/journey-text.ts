import copy from "../../../tests/fixtures/journey-copy.json";
import type { JourneyError, JourneyStepOut } from "@/lib/journey-api";
import { shortDay } from "@/lib/rehearsal-dates";

/** Every journey screen's wording comes from the shared copy fixture (the native apps read the same file), never from here. */
export type CopyKey = keyof typeof copy;

export function journeyText(key: CopyKey, vars: Record<string, string | number> = {}): string {
  return String(copy[key]).replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

/** The words for a failed journey call. `auth` is a sign-in matter for the shell, so it reads as a retry here. */
const ERROR_KEY: Record<JourneyError, CopyKey> = {
  auth: "error_retry",
  invalid_date: "error_invalid_date",
  invalid: "error_retry",
  paywall_journey_pro: "error_retry",
  paywall_journey_free_used: "error_retry",
  unknown_template: "error_unknown_template",
  not_found: "error_not_found",
  not_enabled: "error_off",
  journey_exists: "error_journey_exists",
  step_not_next: "error_step_not_next",
  step_already_open: "error_step_already_open",
  unfinished_step: "error_unfinished_step",
  retry: "error_retry",
  failed: "error_retry",
};
export const errorText = (e: JourneyError): string => journeyText(ERROR_KEY[e]);

/** "Practise from Thu 3 Dec" or "No date yet". */
export function fromLine(from: string | null): string {
  return from
    ? journeyText("status_from", { date: shortDay(from) })
    : journeyText("status_no_date");
}

/** What a step row says about where it stands, in words (a tick or a dot is never the only signal). */
export function statusLine(step: JourneyStepOut): string {
  if (step.status === "done") return journeyText("status_done");
  if (step.status === "skipped") return journeyText("status_skipped");
  if (step.kind === "lesson" && step.lessons && step.lessons.done > 0)
    return journeyText("step_lessons_progress", { n: step.lessons.done });
  if (step.kind === "rehearsal" && step.stagesDone > 0)
    return journeyText("status_stages", { n: step.stagesDone });
  return fromLine(step.from);
}

/** The words for the course variety a template is practised in (from the shared copy); an unknown variety says nothing rather than guess. */
const VARIETY_KEY: Record<string, CopyKey> = { "fr-CA": "variety_fr_ca", "es-ES": "variety_es_es" };
export const varietyLabel = (v: string): string | null =>
  VARIETY_KEY[v] ? journeyText(VARIETY_KEY[v]) : null;
