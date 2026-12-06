/**
 * The finished-lesson count Learn's climbing map last drew, per unit. Coming back to Learn after a lesson, the map
 * starts from that count and plays the difference (the new check pops, the gold trail grows, the next node lights up).
 * It lives for the page session only; a first visit has nothing to play.
 */
export const lastDrawn = new Map<string, number>();

/** Forgets what was last drawn (tests; one screen's memory must not leak into the next). */
export function resetLearnMapMemory(): void {
  lastDrawn.clear();
}
