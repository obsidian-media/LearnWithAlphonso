import type { JourneyTemplate } from "@/lib/journey-templates";

/**
 * The journeys a learner can be offered. One file per journey, listed here. Empty until the content tasks add the two
 * real journeys as drafts; nothing is `approved` without a named native reviewer (see `servedTemplates`).
 * `test-journey.ts` is a placeholder for the tests and is deliberately NOT in this list.
 */
export const JOURNEYS: readonly JourneyTemplate[] = [];
