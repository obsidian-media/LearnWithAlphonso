const HIDE_DAYS = 14;
const MAX_DISMISSALS = 2;

type Stored = { count: number; until: number };

/** One key per account and course, so one learner's "Not now" never hides the offer for another account or course. */
export const dismissalKey = (userId: string, course: string) =>
  `alphonso.journeyOffer.dismissed.${userId}.${course}`;

function read(key: string): Stored {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { count: 0, until: 0 };
    const v = JSON.parse(raw) as Partial<Stored>;
    return {
      count: typeof v.count === "number" ? v.count : 0,
      until: typeof v.until === "number" ? v.until : 0,
    };
  } catch {
    return { count: 0, until: 0 };
  }
}

/** "Not now" hides the offer for 14 days, twice at most; after that it never shows on Learn again. A per-device convenience. */
export function offerHidden(key: string, now = Date.now()): boolean {
  const s = read(key);
  return s.count >= MAX_DISMISSALS || now < s.until;
}

export function dismissOffer(key: string, now = Date.now()): void {
  const s = read(key);
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ count: s.count + 1, until: now + HIDE_DAYS * 86_400_000 }),
    );
  } catch {
    /* storage unavailable: the card hides for this visit only */
  }
}
