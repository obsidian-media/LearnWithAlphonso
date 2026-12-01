import type { JourneyTemplate } from "@/lib/journey-templates";
import { quebecMove } from "./quebec-move";
import { spainJob } from "./spain-job";

/**
 * The journeys a learner can be offered. One file per journey, listed here. Both are approved on the AI-panel review
 * (2026-11-30, "AI-reviewed", never native-reviewed); nothing is `approved` without a recorded review (a named
 * native reviewer, or an AI-panel report), and a draft is shown to preview accounts only (`servedTemplates`).
 * `test-journey.ts` is a placeholder for the tests and is deliberately NOT in this list.
 */
export const JOURNEYS: readonly JourneyTemplate[] = [quebecMove, spainJob];
