import { isCalendarDay } from "./journey-rules";
import type { JourneyTemplate } from "./journey-templates";

/**
 * The privacy-safe summary a journey share link shows (rehearsals v4, spec 12). Pure: it is composed from the COUNTS AND
 * FLAGS `read_journey_share` returns plus the template's own fixed text. Every field is copied by name, so a row that
 * carries anything else (a word the learner said, an email, a duration) cannot reach the view: there is no spread and no
 * filtering of a bigger object.
 */
export const SHARE_PHRASE_MAX = 5;
export const SHARE_LABEL_MAX = 24;
export const SHARE_DEFAULT_LABEL = "A learner";

export type JourneyShareView = {
  title: string;
  label: string;
  /** The real-event date (YYYY-MM-DD), only when the learner turned dates on; null otherwise. */
  date: string | null;
  /** Each rehearsal step with its stage bar; null when the learner kept stages off (then `total` is shown). */
  steps: { title: string; stagesDone: number; stagesTotal: 3 }[] | null;
  total: { stagesDone: number; stepsTouched: number; stepsTotal: number } | null;
  /** Up to five phrases from the plan of steps the learner started ("From the plan, not what you said"). */
  phrases: string[];
};

/** What `read_journey_share` returns (extra keys, if a caller ever passes any, are ignored). */
export type ShareRow = {
  label?: unknown;
  template_id?: unknown;
  anchor_date?: unknown;
  include_stages?: unknown;
  include_phrases?: unknown;
  steps?: unknown;
};

const clampStages = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(3, Math.max(0, Math.trunc(v))) : 0;

export function buildShareView(row: ShareRow, template: JourneyTemplate): JourneyShareView {
  const label = typeof row.label === "string" && row.label.trim() ? row.label : SHARE_DEFAULT_LABEL;
  const byKey = new Map<string, { stagesDone: number; started: boolean }>();
  if (Array.isArray(row.steps)) {
    for (const s of row.steps as Record<string, unknown>[]) {
      if (typeof s?.key !== "string") continue;
      byKey.set(s.key, { stagesDone: clampStages(s.stages_done), started: s.started === true });
    }
  }
  const rehearsalSteps = template.steps.filter((s) => !s.retired && s.kind === "rehearsal");
  const rows = rehearsalSteps.map((s) => {
    const got = byKey.get(s.key);
    return {
      step: s,
      stagesDone: got?.stagesDone ?? 0,
      touched: got !== undefined && (got.started || got.stagesDone > 0),
    };
  });
  const phrases: string[] = [];
  if (row.include_phrases === true) {
    for (const r of rows) {
      if (!r.touched || r.step.kind !== "rehearsal") continue;
      for (const p of r.step.content.keyPhrases) {
        if (phrases.length < SHARE_PHRASE_MAX) phrases.push(p.text);
      }
    }
  }
  const showStages = row.include_stages === true;
  return {
    title: template.title,
    label,
    date: isCalendarDay(row.anchor_date) ? row.anchor_date : null,
    steps: showStages
      ? rows.map((r) => ({
          title: r.step.title,
          stagesDone: r.stagesDone,
          stagesTotal: 3 as const,
        }))
      : null,
    total: showStages
      ? null
      : {
          stagesDone: rows.reduce((n, r) => n + r.stagesDone, 0),
          stepsTouched: rows.filter((r) => r.touched).length,
          stepsTotal: rows.length,
        },
    phrases,
  };
}

/**
 * The label a learner may give a link: empty (shown as "A learner") or 1 to 24 characters of letters, numbers, spaces,
 * hyphen and apostrophe. Nothing that could be markup passes. (The blocked-term check is a separate, server-side step.)
 */
export function validShareLabel(raw: string): { ok: true; value: string } | { ok: false } {
  if (typeof raw !== "string") return { ok: false };
  const value = raw.trim();
  if ([...value].length > SHARE_LABEL_MAX) return { ok: false };
  if (value !== "" && !/^[\p{L}\p{N}][\p{L}\p{N} '’-]*$/u.test(value)) return { ok: false };
  return { ok: true, value };
}
