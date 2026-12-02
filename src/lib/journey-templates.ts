import { JOURNEYS } from "@/data/journeys/journeys";
import type { Course } from "@/data/course-meta";
import { JOURNEY_MAX_STEPS } from "./journey-rules";
import { EVENT_KINDS, INTAKE_TEXT_MAX, type EventKind } from "./rehearsal-rules";

/**
 * Journey templates are hand-authored content in code (`src/data/journeys/`), not database rows: a content fix is a
 * deploy, not a migration, and the learner's instance holds only a template id. This file is the format and the
 * authoring rules; the tests run `validateTemplate` over every template.
 */

export type JourneyVariety = "fr-CA" | "es-ES" | "en-GB";
export type JourneyStatus = "draft" | "approved";
/** A named native reviewer (the original kind; `kind` may be left out). */
export type NativeReview = {
  kind?: "native";
  drafter: string;
  reviewerAgent: { name: string; date: string };
  native: { name: string; date: string } | null;
};
/**
 * The AI panel's review (owner decision, 2026-11-29: "for spanish and french review we can do what we did with the other
 * reviews"): two AI reviewers from different providers read every learner-facing line with the journey's variety rubric
 * (`scripts/content-panel/run.ts --journeys`). `report` is the committed report under `docs/`. Shown as "AI-reviewed",
 * never "native-reviewed".
 */
export type AiPanelReview = { kind: "ai-panel"; report: string; date: string };
export type JourneyReview = NativeReview | AiPanelReview | null;

export type JourneyStepContent = {
  setting: string;
  role: string;
  tone: string;
  opener: string;
  keyPhrases: { text: string; meaning: string }[];
  coreExchanges: string[];
  hardMoments: { id: string; label: string; prompt: string }[];
};

export type JourneyStepTemplate = {
  /** Stable for ever: never reused, never renamed (a retired step is marked `retired` and hidden). */
  key: string;
  title: string;
  offsetDays: number;
  helpsUnits: string[];
  retired?: true;
} & (
  | {
      kind: "rehearsal";
      eventKind: EventKind;
      counterpart: string;
      note: string;
      content: JourneyStepContent;
    }
  | { kind: "lesson"; lessonIds: [string, string, string] }
);

export type JourneyTemplate = {
  id: string;
  course: Course;
  variety: JourneyVariety;
  title: string;
  blurb: string;
  dateLabel: string;
  voiceHint?: { accent: string };
  status: JourneyStatus;
  review: JourneyReview;
  steps: JourneyStepTemplate[];
};

/** A report is a markdown file under docs/, with no `..` or `.` segment and no empty one. */
export const AI_PANEL_REPORT_PATTERN =
  /^docs\/(?!.*\.\.)(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.md$/;

/** The heading every panel report written by `scripts/content-panel/run.ts --journeys` starts with. */
export const AI_PANEL_REPORT_HEADING = "# AI review panel";

/**
 * Problems with the file an ai-panel review points at (empty = it is a panel report that reviewed this journey). Pure:
 * the caller reads the file. The report lists every item it reviewed (`fr:journey:<id>/<step>`), so a report of another
 * journey, or any other markdown file, is rejected.
 */
export function aiPanelReportProblems(content: string, journeyId: string): string[] {
  const problems: string[] = [];
  if (!content.startsWith(AI_PANEL_REPORT_HEADING)) problems.push("not an AI review panel report");
  if (!content.includes(`:journey:${journeyId}/`))
    problems.push(`does not list journey ${journeyId}`);
  return problems;
}

const nonEmpty = (x: unknown): x is string => typeof x === "string" && x.trim() !== "";
const namedAndDated = (x: unknown) =>
  typeof x === "object" &&
  x !== null &&
  nonEmpty((x as { name?: unknown }).name) &&
  nonEmpty((x as { date?: unknown }).date);

/** Which recorded review a template carries, judged on substance: a named native with a date, or an AI-panel report and date. */
export function journeyReviewKind(review: unknown): "native" | "ai-panel" | null {
  if (typeof review !== "object" || review === null) return null;
  const r = review as Record<string, unknown>;
  if (r.kind === "ai-panel") {
    return nonEmpty(r.report) && AI_PANEL_REPORT_PATTERN.test(r.report) && nonEmpty(r.date)
      ? "ai-panel"
      : null;
  }
  if (r.kind === undefined || r.kind === "native") return namedAndDated(r.native) ? "native" : null;
  return null;
}

/** The label a learner or a doc may show for a template's review: "AI-reviewed" for the panel, never "native-reviewed" for it. */
export function journeyReviewLabel(
  review: unknown,
): "AI-reviewed" | "Reviewed by a native speaker" | null {
  const kind = journeyReviewKind(review);
  if (kind === "ai-panel") return "AI-reviewed";
  return kind === "native" ? "Reviewed by a native speaker" : null;
}

export const JOURNEY_MIN_STEPS = 4;
export const JOURNEY_STRING_MAX = INTAKE_TEXT_MAX;
export const JOURNEY_KEY_PATTERN = /^[a-z][a-z0-9_]{0,23}$/;
export const JOURNEY_ID_PATTERN = /^[a-z][a-z0-9-]{1,39}$/;
const VARIETY_OF: Record<Course, JourneyVariety> = { fr: "fr-CA", es: "es-ES", en: "en-GB" };

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Every string value anywhere under `v`, with its path (for the 200-character rule). */
function* strings(v: unknown, path: string): Generator<[string, string]> {
  if (isStr(v)) yield [path, v];
  else if (Array.isArray(v)) for (const [i, x] of v.entries()) yield* strings(x, `${path}[${i}]`);
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) yield* strings(x, `${path}.${k}`);
}

/**
 * The authoring rules (spec 5.1), as a list of problems (empty = fine). Pure, so the tests run it over the registry, the
 * test placeholder and the negative cases. That lesson ids and unit ids exist in the course is asserted over the
 * registry in the content tests, which can read the curriculum.
 */
export function validateTemplate(t: unknown): string[] {
  const errors: string[] = [];
  if (!isObj(t)) return ["template is not an object"];
  const id = t.id;
  if (!isStr(id) || !JOURNEY_ID_PATTERN.test(id)) errors.push("id is not a short slug");
  if (t.course !== "fr" && t.course !== "es" && t.course !== "en") {
    errors.push("course must be en, fr or es");
  } else if (t.variety !== VARIETY_OF[t.course]) {
    errors.push(`variety must be ${VARIETY_OF[t.course]} for course ${t.course}`);
  }
  for (const f of ["title", "blurb", "dateLabel"] as const) {
    if (!isStr(t[f]) || t[f].trim() === "") errors.push(`${f} is empty`);
  }
  if (t.status !== "draft" && t.status !== "approved")
    errors.push("status must be draft or approved");

  if (t.status === "approved") {
    const r = t.review;
    if (!isObj(r)) errors.push("approved needs a recorded review");
    else if (r.kind === "ai-panel") {
      if (!isStr(r.report) || !AI_PANEL_REPORT_PATTERN.test(r.report))
        errors.push("an AI-panel review needs the report path under docs/");
      if (!nonEmpty(r.date)) errors.push("an AI-panel review needs a date");
    } else if (r.kind !== undefined && r.kind !== "native") {
      errors.push("review kind must be native or ai-panel");
    } else {
      if (!nonEmpty(r.drafter)) errors.push("review has no drafter");
      if (!namedAndDated(r.reviewerAgent)) errors.push("review has no reviewer agent and date");
      if (!namedAndDated(r.native))
        errors.push(
          "approved needs a recorded review: a named native reviewer with a date, or an AI-panel review",
        );
    }
  }

  const steps = arr(t.steps);
  if (
    !Array.isArray(t.steps) ||
    steps.length < JOURNEY_MIN_STEPS ||
    steps.length > JOURNEY_MAX_STEPS
  ) {
    errors.push(`steps must be ${JOURNEY_MIN_STEPS} to ${JOURNEY_MAX_STEPS}`);
  }
  const keys = new Set<string>();
  for (const [i, s] of steps.entries()) {
    const at = `steps[${i}]`;
    if (!isObj(s)) {
      errors.push(`${at} is not an object`);
      continue;
    }
    if (!isStr(s.key) || !JOURNEY_KEY_PATTERN.test(s.key))
      errors.push(`${at} key is not a short key`);
    else if (keys.has(s.key)) errors.push(`step keys must be unique (${s.key})`);
    else keys.add(s.key);
    if (!isStr(s.title) || s.title.trim() === "") errors.push(`${at} title is empty`);
    if (!Number.isInteger(s.offsetDays)) errors.push(`${at} offsetDays is not a whole number`);
    if (!Array.isArray(s.helpsUnits) || !s.helpsUnits.every(isStr)) {
      errors.push(`${at} helpsUnits is not a list of unit ids`);
    }
    if (s.kind === "rehearsal") {
      if (!(EVENT_KINDS as readonly string[]).includes(s.eventKind as string)) {
        errors.push(`${at} eventKind is not one of the seven kinds`);
      }
      if (!isStr(s.counterpart) || s.counterpart.trim() === "")
        errors.push(`${at} counterpart is empty`);
      if (!isStr(s.note) || s.note.trim() === "") errors.push(`${at} note is empty`);
      const c = s.content;
      if (!isObj(c)) errors.push(`${at} has no content`);
      else {
        for (const f of ["setting", "role", "tone", "opener"]) {
          if (!isStr(c[f]) || (c[f] as string).trim() === "")
            errors.push(`${at} content.${f} is empty`);
        }
        const phrases = arr(c.keyPhrases);
        if (phrases.length < 6 || phrases.length > 10) errors.push(`${at} needs 6 to 10 phrases`);
        for (const p of phrases) {
          if (
            !isObj(p) ||
            !isStr(p.text) ||
            !isStr(p.meaning) ||
            !p.text.trim() ||
            !p.meaning.trim()
          ) {
            errors.push(`${at} a phrase needs text and a plain-English meaning`);
            break;
          }
        }
        if (arr(c.coreExchanges).length !== 5) errors.push(`${at} needs exactly 5 exchanges`);
        const hard = arr(c.hardMoments);
        if (hard.length !== 3) errors.push(`${at} needs exactly 3 hard moments`);
        else if (new Set(hard.map((h) => (isObj(h) ? h.id : h))).size !== 3) {
          errors.push(`${at} hard moment ids must be unique`);
        }
      }
    } else if (s.kind === "lesson") {
      const ids = arr(s.lessonIds);
      if (ids.length !== 3 || !ids.every(isStr) || new Set(ids).size !== 3) {
        errors.push(`${at} lessonIds must be exactly three distinct lesson ids`);
      }
    } else {
      errors.push(`${at} kind must be rehearsal or lesson`);
    }
  }
  if (isObj(steps[0]) && steps[0].kind !== "rehearsal") {
    errors.push("the first step must be a rehearsal step (it is the free one)");
  }

  for (const [path, value] of strings(t, "template")) {
    if (value.length > JOURNEY_STRING_MAX) {
      errors.push(`${path} is over ${JOURNEY_STRING_MAX} characters`);
    }
  }
  return errors;
}

/**
 * The templates a learner may be shown for a course. An approved template needs a recorded review (a named native
 * reviewer, or an AI-panel report) to count as approved; a draft (or anything short of that) is served only to preview accounts. English has one draft (job interview).
 * `list` defaults to the registry; tests pass their own.
 */
export function servedTemplates(
  course: Course,
  preview: boolean,
  list: readonly JourneyTemplate[] = JOURNEYS,
): JourneyTemplate[] {
  return list.filter(
    (t) =>
      t.course === course &&
      (preview || (t.status === "approved" && journeyReviewKind(t.review) !== null)),
  );
}

/** A template by id, or null for an unknown or retired one (callers must not throw on it). */
export function findJourneyTemplate(
  id: string,
  list: readonly JourneyTemplate[] = JOURNEYS,
): JourneyTemplate | null {
  return list.find((t) => t.id === id) ?? null;
}
