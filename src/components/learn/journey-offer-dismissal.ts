const KEY = "alphonso.journeyOffer.dismissed";
const HIDE_DAYS = 14;
const MAX_DISMISSALS = 2;

type Stored = { count: number; until: number };

function read(): Stored {
  try {
    const raw = localStorage.getItem(KEY);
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
export function offerHidden(now = Date.now()): boolean {
  const s = read();
  return s.count >= MAX_DISMISSALS || now < s.until;
}

export function dismissOffer(now = Date.now()): void {
  const s = read();
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ count: s.count + 1, until: now + HIDE_DAYS * 86_400_000 }),
    );
  } catch {
    /* storage unavailable: the card hides for this visit only */
  }
}
