/** The least the placement progress bar shows, so it is not an empty track at question 1 (audit web-phone P3-13). */
export const PLACEMENT_BAR_MIN_PCT = 6;

/** The bar's fill, 0-100: answered / most-possible, never below the sliver, never above full. */
export function placementBarPercent(answered: number, maxQuestions: number): number {
  const raw = maxQuestions > 0 ? Math.round((answered / maxQuestions) * 100) : 0;
  return Math.min(100, Math.max(PLACEMENT_BAR_MIN_PCT, raw));
}
