/**
 * Every test that imports "@electric-sql/pglite" gets this module instead (see the alias in vitest.config.ts), so
 * EVERY PGlite test database runs with its session time zone pinned to UTC.
 *
 * Why: PGlite derives its default time zone from the host process, so on a non-UTC machine `current_date` (which
 * follows the session zone) and `now() at time zone 'utc'` / a JS `Date` disagree for part of every day, and
 * date-boundary tests fail only in that window (an EST Sunday evening, say). CI runs in UTC and never sees it.
 * The server setting (not a session `SET`) is used so `RESET ALL` / `DISCARD ALL` cannot undo it.
 *
 * This deliberately does NOT set process.env.TZ: pure date tests elsewhere run under DST zones on purpose.
 */
import { PGlite as RealPGlite } from "../../../node_modules/@electric-sql/pglite/dist/index.js";

type Options = ConstructorParameters<typeof RealPGlite>[0];

export class PGlite extends RealPGlite {
  constructor(options?: Options) {
    super({
      ...options,
      // startParams REPLACES PGlite's defaults, so they are spread back in.
      startParams: [
        ...(options?.startParams ?? RealPGlite.defaultStartParams),
        "-c",
        "timezone=UTC",
      ],
    });
  }

  // The inherited `create` builds the REAL class, which would skip the pin, so it is rebuilt on this one.
  static override async create(
    dataDirOrOptions?: string | Options,
    maybeOptions?: Options,
  ): Promise<PGlite> {
    const options =
      typeof dataDirOrOptions === "string"
        ? { ...maybeOptions, dataDir: dataDirOrOptions }
        : dataDirOrOptions;
    const db = new PGlite(options);
    await db.waitReady;
    return db;
  }
}

export * from "../../../node_modules/@electric-sql/pglite/dist/index.js";
