/**
 * A small in-memory stand-in for the service-role client, for the Journeys server tests only. It holds the tables the
 * journey code reads and emulates the SECURITY DEFINER functions of 20261205100000_journeys.sql closely enough that a
 * test can start a journey, open a step, and read the result back through the real server code (the SQL itself is pinned
 * by journeys-migration.test.ts). Reads honour `eq` / `neq` / `in`, so a query that drops its `user_id` filter reads
 * someone else's row, as the real database would. `failRead` makes every read of a table fail (an outage).
 */
export type Row = Record<string, unknown>;

export type Call = { fn: string; args: Record<string, unknown> };

import { isCalendarDay } from "./journey-rules";

/** The columns each table has, so a read of a typo'd column fails as it does in the database. */
const COLUMNS: Record<string, string[]> = {
  journeys: [
    "id",
    "user_id",
    "template_id",
    "course",
    "anchor_date",
    "skipped_steps",
    "status",
    "created_at",
    "ended_at",
  ],
  rehearsals: [
    "id",
    "user_id",
    "course",
    "event_kind",
    "event_date",
    "counterpart",
    "worries",
    "brief",
    "status",
    "free",
    "outcome",
    "created_at",
    "closed_at",
    "journey_id",
    "journey_step",
  ],
  rehearsal_runs: [
    "rehearsal_id",
    "user_id",
    "stage",
    "hard_mode",
    "corrections",
    "practice_call_id",
  ],
  lesson_completions: ["user_id", "language", "lesson_id"],
  journey_free_used: ["user_id", "used_at"],
  rehearsals_off: ["user_id"],
  learner_time_zones: ["user_id", "time_zone"],
  tutor_memory: ["user_id", "memory_key"],
  journey_shares: [
    "id",
    "journey_id",
    "user_id",
    "token_hash",
    "label",
    "include_stages",
    "include_phrases",
    "include_dates",
    "created_at",
    "expires_at",
    "revoked_at",
  ],
};

const NOW = "2026-12-01T10:00:00Z";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export function makeFakeDb() {
  const tables: Record<string, Row[]> = {
    journeys: [],
    rehearsals: [],
    rehearsal_runs: [],
    lesson_completions: [],
    journey_free_used: [],
    rehearsals_off: [],
    learner_time_zones: [],
    tutor_memory: [],
    journey_shares: [],
  };
  let counter = 100;
  const nextId = () => uuid(++counter);
  const failRead = new Set<string>();
  const calls: Call[] = [];
  const reads: { table: string; eq: Record<string, unknown> }[] = [];

  const runsOf = (rehearsalId: unknown) =>
    tables.rehearsal_runs.filter((r) => r.rehearsal_id === rehearsalId);
  const stagesDone = (rehearsalId: unknown) =>
    new Set(
      runsOf(rehearsalId)
        .filter((r) => r.hard_mode !== true)
        .map((r) => r.stage),
    ).size;

  function from(table: string) {
    const filters: ((r: Row) => boolean)[] = [];
    const eqs: Record<string, unknown> = {};
    const used = new Set<string>();
    let selected: string[] | null = null;
    const run = (): {
      data: Row[] | null;
      error: { message: string; code?: string } | null;
    } => {
      reads.push({ table, eq: { ...eqs } });
      if (failRead.has(table)) return { data: null, error: { message: "down" } };
      // Like the database: a column that does not exist is an error, and a select returns only what it names.
      const known = COLUMNS[table];
      for (const c of [...used, ...(selected ?? [])]) {
        if (known && !known.includes(c)) {
          return { data: null, error: { code: "42703", message: `column ${c} does not exist` } };
        }
      }
      return {
        data: (tables[table] ?? [])
          .filter((r) => filters.every((f) => f(r)))
          .map((r) => {
            if (!selected) return { ...r };
            return Object.fromEntries(selected.map((c) => [c, r[c] ?? null]));
          }),
        error: null,
      };
    };
    const b: Record<string, unknown> = {};
    b.select = (cols?: string) => {
      selected =
        !cols || cols.trim() === "*"
          ? null
          : cols
              .split(",")
              .map((c) => c.trim())
              .filter(Boolean);
      return b;
    };
    b.order = () => b;
    b.limit = () => b;
    b.eq = (col: string, v: unknown) => {
      eqs[col] = v;
      used.add(col);
      filters.push((r) => r[col] === v);
      return b;
    };
    b.neq = (col: string, v: unknown) => {
      used.add(col);
      filters.push((r) => r[col] !== v);
      return b;
    };
    b.in = (col: string, vs: unknown[]) => {
      used.add(col);
      filters.push((r) => vs.includes(r[col]));
      return b;
    };
    b.maybeSingle = async () => {
      const res = run();
      if (res.error) return { data: null, error: res.error };
      if ((res.data ?? []).length > 1) return { data: null, error: { message: "multiple rows" } };
      return { data: res.data?.[0] ?? null, error: null };
    };
    b.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) =>
      Promise.resolve(run()).then(ok, bad);
    return b;
  }

  const shareOutOf = (s: Row) => ({
    label: s.label,
    include: { stages: s.include_stages, phrases: s.include_phrases, dates: s.include_dates },
    expiresAt: s.expires_at,
  });
  const err = (code: string, message: string) => ({ data: null, error: { code, message } });
  const journeyOf = (userId: unknown, id: unknown) =>
    tables.journeys.find((j) => j.id === id && j.user_id === userId);

  async function rpc(fn: string, args: Record<string, unknown>) {
    calls.push({ fn, args });
    const user = args._user_id;
    switch (fn) {
      case "close_stale_rehearsals":
        return { data: 0, error: null };
      case "create_journey": {
        if (tables.journeys.some((j) => j.user_id === user && j.status === "active")) {
          return err(
            "23505",
            "duplicate key value violates unique constraint journeys_one_active_idx",
          );
        }
        const row: Row = {
          id: nextId(),
          user_id: user,
          template_id: args._template_id,
          course: args._course,
          anchor_date: args._anchor ?? null,
          skipped_steps: [],
          status: "active",
          created_at: NOW,
          ended_at: null,
        };
        tables.journeys.push(row);
        return { data: { ...row }, error: null };
      }
      case "end_journey": {
        const j = journeyOf(user, args._journey_id);
        if (!j || j.status !== "active") return err("P0002", "journey_not_found");
        j.status = "ended";
        j.ended_at = NOW;
        for (const s of tables.journey_shares) {
          if (s.journey_id === j.id && s.revoked_at == null) s.revoked_at = NOW;
        }
        for (const r of tables.rehearsals) {
          if (r.journey_id === j.id && r.status === "active") {
            r.status = "cancelled";
            r.closed_at = NOW;
          }
        }
        return { data: { ...j }, error: null };
      }
      case "delete_journey": {
        const j = journeyOf(user, args._journey_id);
        if (!j) return err("P0002", "journey_not_found");
        const ids = tables.rehearsals.filter((r) => r.journey_id === j.id).map((r) => r.id);
        tables.tutor_memory = tables.tutor_memory.filter(
          (m) => !(m.user_id === user && ids.some((i) => m.memory_key === `rehearsal:${i}`)),
        );
        tables.journey_shares = tables.journey_shares.filter((s) => s.journey_id !== j.id);
        tables.rehearsal_runs = tables.rehearsal_runs.filter((r) => !ids.includes(r.rehearsal_id));
        tables.rehearsals = tables.rehearsals.filter((r) => r.journey_id !== j.id);
        tables.journeys = tables.journeys.filter((x) => x.id !== j.id);
        return { data: null, error: null };
      }
      case "create_journey_share": {
        const inc = args._include as Record<string, unknown> | null;
        if (
          user == null ||
          args._journey_id == null ||
          args._token_hash == null ||
          args._label == null ||
          inc == null
        ) {
          return err("22023", "create_journey_share: missing argument");
        }
        if (
          typeof inc !== "object" ||
          Array.isArray(inc) ||
          ["stages", "phrases", "dates"].some((k) => typeof inc[k] !== "boolean")
        ) {
          return err(
            "22023",
            "create_journey_share: include must hold stages, phrases and dates as booleans",
          );
        }
        const j = journeyOf(user, args._journey_id);
        if (!j || j.status !== "active") return err("P0002", "journey_not_found");
        // The table's CHECKs: a 64-hex hash, at most 24 characters, no markup characters; the hash is unique.
        const label = args._label as string;
        if (
          !/^[0-9a-f]{64}$/.test(args._token_hash as string) ||
          [...label].length > 24 ||
          /[<>&"\\]/.test(label)
        ) {
          return err("23514", "violates check constraint journey_shares");
        }
        if (tables.journey_shares.some((s) => s.token_hash === args._token_hash)) {
          return err("23505", "duplicate key value violates unique constraint");
        }
        for (const s of tables.journey_shares) {
          if (s.journey_id === j.id && s.revoked_at == null) s.revoked_at = NOW;
        }
        const row: Row = {
          id: nextId(),
          journey_id: j.id,
          user_id: user,
          token_hash: args._token_hash,
          label,
          include_stages: inc.stages,
          include_phrases: inc.phrases,
          include_dates: inc.dates,
          created_at: NOW,
          expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
          revoked_at: null,
        };
        tables.journey_shares.push(row);
        return { data: shareOutOf(row), error: null };
      }
      case "revoke_journey_share": {
        if (user == null || args._journey_id == null) {
          return err("22023", "revoke_journey_share: missing argument");
        }
        for (const s of tables.journey_shares) {
          if (s.journey_id === args._journey_id && s.user_id === user && s.revoked_at == null) {
            s.revoked_at = NOW;
          }
        }
        return { data: null, error: null };
      }
      case "live_journey_share": {
        const s = tables.journey_shares.find(
          (x) =>
            x.journey_id === args._journey_id &&
            x.user_id === user &&
            x.revoked_at == null &&
            Date.parse(x.expires_at as string) > Date.now(),
        );
        return { data: s ? shareOutOf(s) : null, error: null };
      }
      case "read_journey_share": {
        const s = tables.journey_shares.find(
          (x) =>
            x.token_hash === args._token_hash &&
            x.revoked_at == null &&
            Date.parse(x.expires_at as string) > Date.now(),
        );
        const j = s && tables.journeys.find((x) => x.id === s.journey_id && x.status === "active");
        if (!s || !j) return { data: null, error: null };
        const byStep = new Map<string, number>();
        for (const r of tables.rehearsals) {
          if (r.journey_id !== s.journey_id || r.user_id !== s.user_id || r.journey_step == null) {
            continue;
          }
          const key = r.journey_step as string;
          byStep.set(key, Math.max(byStep.get(key) ?? 0, Math.min(3, stagesDone(r.id))));
        }
        return {
          data: {
            label: s.label,
            template_id: j.template_id,
            anchor_date: s.include_dates ? (j.anchor_date ?? null) : null,
            include_stages: s.include_stages,
            include_phrases: s.include_phrases,
            steps: [...byStep.entries()]
              .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
              .map(([key, done]) => ({ key, stages_done: done, started: true })),
          },
          error: null,
        };
      }
      case "skip_journey_step": {
        const key = args._step_key as string;
        if (user == null || args._journey_id == null || key == null || args._skip == null) {
          return err("22023", "skip_journey_step: missing argument");
        }
        if (!/^[a-z][a-z0-9_]{0,23}$/.test(key)) {
          return err("22023", "skip_journey_step: bad step key");
        }
        const j = journeyOf(user, args._journey_id);
        if (!j || j.status !== "active") return err("P0002", "journey_not_found");
        const list = j.skipped_steps as string[];
        const next = args._skip
          ? list.includes(key)
            ? list
            : [...list, key]
          : list.filter((k) => k !== key);
        // journeys_skipped_steps_ok: at most 8 keys.
        if (next.length > 8)
          return err("23514", "violates check constraint journeys_skipped_steps_ok");
        j.skipped_steps = next;
        return { data: { ...j }, error: null };
      }
      case "set_journey_date": {
        const eventDates = args._event_dates;
        if (
          user == null ||
          args._journey_id == null ||
          eventDates == null ||
          typeof eventDates !== "object" ||
          Array.isArray(eventDates)
        ) {
          return err("22023", "set_journey_date: missing argument");
        }
        const a = args._anchor;
        if (a != null && !/^\d{4}-\d{2}-\d{2}$/.test(a as string)) {
          return err("22007", "invalid input syntax for type date");
        }
        if (a != null && !isCalendarDay(a)) {
          return err("22008", "date/time field value out of range");
        }
        const j = journeyOf(user, args._journey_id);
        if (!j || j.status !== "active") return err("P0002", "journey_not_found");
        j.anchor_date = args._anchor ?? null;
        const dates = args._event_dates as Record<string, string | null>;
        for (const r of tables.rehearsals) {
          if (
            r.journey_id === j.id &&
            r.status === "active" &&
            Object.prototype.hasOwnProperty.call(dates, r.journey_step as string)
          ) {
            r.event_date = dates[r.journey_step as string];
          }
        }
        return { data: { ...j }, error: null };
      }
      case "start_journey_step": {
        const j = journeyOf(user, args._journey_id);
        if (!j || j.status !== "active") return err("P0002", "journey_not_found");
        const key = args._step_key;
        if (
          tables.rehearsals.some(
            (r) =>
              r.journey_id === j.id &&
              r.status === "active" &&
              r.journey_step !== key &&
              stagesDone(r.id) < 3,
          )
        ) {
          return err("P0001", "unfinished_step");
        }
        if (args._free) {
          if (tables.journey_free_used.some((m) => m.user_id === user)) {
            return err("P0001", "journey_free_used");
          }
          tables.journey_free_used.push({ user_id: user, used_at: NOW });
        }
        if (
          tables.rehearsals.some(
            (r) => r.journey_id === j.id && r.journey_step === key && r.status === "active",
          )
        ) {
          if (args._free)
            tables.journey_free_used = tables.journey_free_used.filter((m) => m.user_id !== user);
          return err("23505", "duplicate key value violates unique constraint");
        }
        const row: Row = {
          id: nextId(),
          user_id: user,
          course: args._course,
          event_kind: args._event_kind,
          event_date: args._event_date ?? null,
          counterpart: args._counterpart,
          worries: null,
          brief: args._brief,
          status: "active",
          free: args._free,
          outcome: null,
          created_at: NOW,
          closed_at: null,
          journey_id: j.id,
          journey_step: key,
        };
        tables.rehearsals.push(row);
        return { data: { ...row }, error: null };
      }
      default:
        return err("42883", `unknown function ${fn}`);
    }
  }

  return {
    db: { from, rpc } as unknown,
    tables,
    calls,
    reads,
    failRead,
    nextId,
    /** Seeds an active journey and returns it. */
    addJourney(p: Partial<Row> & { user_id: string; template_id: string }): Row {
      const row: Row = {
        id: nextId(),
        course: "fr",
        anchor_date: null,
        skipped_steps: [],
        status: "active",
        created_at: NOW,
        ended_at: null,
        ...p,
      };
      tables.journeys.push(row);
      return row;
    },
    /** Seeds a rehearsal (ordinary, or a journey step when journey_id and journey_step are given). */
    addRehearsal(p: Partial<Row> & { user_id: string }): Row {
      const row: Row = {
        id: nextId(),
        course: "fr",
        event_kind: "housing",
        event_date: null,
        counterpart: "a landlord",
        worries: null,
        brief: {},
        status: "active",
        free: false,
        outcome: null,
        created_at: NOW,
        closed_at: null,
        journey_id: null,
        journey_step: null,
        ...p,
      };
      tables.rehearsals.push(row);
      return row;
    },
    /** Seeds finished runs: one per stage given (hard-mode runs when `hard`). */
    addRuns(p: {
      user_id: string;
      rehearsal_id: unknown;
      stages: string[];
      hard?: boolean;
      /** One call id per stage (the practice call that wrote the run); a fresh one when omitted. */
      callIds?: string[];
    }) {
      p.stages.forEach((stage, i) => {
        tables.rehearsal_runs.push({
          rehearsal_id: p.rehearsal_id,
          user_id: p.user_id,
          stage,
          hard_mode: p.hard === true,
          corrections: [],
          practice_call_id: p.callIds?.[i] ?? nextId(),
        });
      });
    },
    addLessons(userId: string, language: string, lessonIds: string[]) {
      for (const lesson_id of lessonIds) {
        tables.lesson_completions.push({ user_id: userId, language, lesson_id });
      }
    },
  };
}

export type FakeDb = ReturnType<typeof makeFakeDb>;
