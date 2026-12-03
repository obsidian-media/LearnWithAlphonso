/**
 * When the verdict sheet rises it covers the foot of the screen. The rows the learner needs to see are the one they
 * picked (marked wrong) and the right one; this works out how far to scroll so both sit between the top bar and the
 * sheet. If both cannot fit at once the right answer wins, as it always did.
 */
export interface RevealRow {
  top: number;
  bottom: number;
}

/** The scroll delta (positive = scroll down) that brings the rows into [visibleTop, visibleBottom], or 0. */
export function answerRevealDelta(
  wrong: RevealRow | null,
  right: RevealRow | null,
  visibleTop: number,
  visibleBottom: number,
): number {
  if (!right) return 0;
  const room = visibleBottom - visibleTop;
  const both = wrong
    ? { top: Math.min(wrong.top, right.top), bottom: Math.max(wrong.bottom, right.bottom) }
    : right;
  const target = both.bottom - both.top <= room ? both : right;
  if (target.bottom > visibleBottom) return target.bottom - visibleBottom;
  if (target.top < visibleTop) return target.top - visibleTop;
  return 0;
}
