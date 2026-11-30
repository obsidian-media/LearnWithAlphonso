import type { JourneyTemplate } from "@/lib/journey-templates";
import { quebecMove } from "./quebec-move";
import { spainJob } from "./spain-job";

/**
 * The journeys a learner can be offered. One file per journey, listed here. Both are drafts (no review recorded
 * yet), so `servedTemplates` shows them only to preview accounts; nothing is `approved` without a recorded review (a named
 * native reviewer, or an AI-panel report: "AI-reviewed").
 * `test-journey.ts` is a placeholder for the tests and is deliberately NOT in this list.
 */
export const JOURNEYS: readonly JourneyTemplate[] = [quebecMove, spainJob];
