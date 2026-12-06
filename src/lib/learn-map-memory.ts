/**
 * The finished-lesson count Learn's climbing map last drew, per account and unit. Coming back to Learn after a lesson,
 * the map starts from that count and plays the difference (the new check pops, the gold trail grows, the next node
 * lights up). It lives for the page session only; a first visit has nothing to play.
 *
 * Keyed by the account as well as the unit: another learner signing in on the same page must never be shown a
 * celebration built from the previous learner's count. It is also emptied when the account changes or signs out.
 */
export const lastDrawn = new Map<string, number>();

/** The memory key: one entry per account and unit. A signed-out page has the empty account. */
export function mapMemoryKey(userId: string | null | undefined, unitId: string): string {
  return `${userId ?? ""}|${unitId}`;
}

/** Forgets what was last drawn (sign-out, an account change, and tests; one screen's memory must not leak into the next). */
export function resetLearnMapMemory(): void {
  lastDrawn.clear();
}
