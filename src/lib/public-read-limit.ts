/**
 * A small fixed-window request limiter for PUBLIC reads (a page anyone can open, with no account to count against).
 * It protects the database from a flood: the journey link page costs one database call per request. It is not about
 * secrecy (the link token is 256 bits, so guessing is not the threat).
 *
 * The count is kept in this server instance's memory. The repo has no shared limiter for anonymous callers (the staff
 * limiter is keyed by a signed-in staff account and lives in the database, which is exactly what this protects), so this
 * is a per-instance brake and the owner's Vercel firewall rate-limit rule on `/j/*` is the shared one. The table is
 * bounded (oldest keys are dropped), so a flood of different addresses cannot grow it without end.
 */
export type WindowLimiter = {
  /** True when the call is allowed (and counted); false once `max` calls have been made in the window. */
  allow(key: string): boolean;
  /** Seconds until the window of `key` ends, at least 1 (for a Retry-After header). */
  retryAfter(key: string): number;
};

export function createWindowLimiter(opts: {
  max: number;
  windowMs: number;
  maxKeys?: number;
  now?: () => number;
}): WindowLimiter {
  const { max, windowMs, maxKeys = 5000, now = () => Date.now() } = opts;
  const table = new Map<string, { start: number; n: number }>();

  function fresh(key: string, t: number) {
    const hit = table.get(key);
    if (hit && t - hit.start < windowMs) return hit;
    return undefined;
  }

  return {
    allow(key) {
      const t = now();
      const hit = fresh(key, t);
      if (hit) {
        if (hit.n >= max) return false;
        hit.n += 1;
        return true;
      }
      table.delete(key);
      if (table.size >= maxKeys) {
        // Drop expired keys first; if the table is still full, the oldest (Map keeps insertion order).
        for (const [k, v] of table) if (t - v.start >= windowMs) table.delete(k);
        while (table.size >= maxKeys) {
          const oldest = table.keys().next();
          if (oldest.done) break;
          table.delete(oldest.value);
        }
      }
      table.set(key, { start: t, n: 1 });
      return true;
    },
    retryAfter(key) {
      const hit = table.get(key);
      if (!hit) return 1;
      return Math.max(1, Math.ceil((hit.start + windowMs - now()) / 1000));
    },
  };
}

/** The caller's address as the platform reports it, for a limiter key only (never stored, logged or sent anywhere). */
export function clientKey(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const fwd = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (fwd || "unknown").slice(0, 64);
}
