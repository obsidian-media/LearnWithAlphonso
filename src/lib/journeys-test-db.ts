/**
 * A small in-memory stand-in for the service-role client, for the Journeys server tests only. It holds the tables the
 * journey code reads and emulates the SECURITY DEFINER functions of 20261205100000_journeys.sql closely enough that a
 * test can start a journey, open a step, and read the result back through the real server code (the SQL itself is pinned
 * by journeys-migration.test.ts). Reads honour `eq` / `neq` / `in`, so a query that drops its `user_id` filter reads
 * someone else's row, as the real database would. `failRead` makes every read of a table fail (an outage).
 */
export type Row = Record<string, unknown>;

export type Call = { fn: string; args: Record<string, unknown> };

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
    const run = (): { data: Row[] | null; error: { message: string } | null } => {
      reads.push({ table, eq: { ...eqs } });
      if (failRead.has(table)) return { data: null, error: { message: "down" } };
      return {
        data: (tables[table] ?? [])
          .filter((r) => filters.every((f) => f(r)))
          .map((r) => ({ ...r })),
        error: null,
      };
    };
    const b: Record<string, unknown> = {};
    b.select = () => b;
    b.order = () => b;
    b.limit = () => b;
    b.eq = (col: string, v: unknown) => {
      eqs[col] = v;
      filters.push((r) => r[col] === v);
      return b;
    };
    b.neq = (col: string, v: unknown) => {
      filters.push((r) => r[col] !== v);
      return b;
    };
    b.in = (col: string, vs: unknown[]) => {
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
        tables.rehearsal_runs = tables.rehearsal_runs.filter((r) => !ids.includes(r.rehearsal_id));
        tables.rehearsals = tables.rehearsals.filter((r) => r.journey_id !== j.id);
        tables.journeys = tables.journeys.filter((x) => x.id !== j.id);
        return { data: null, error: null };
      }
      case "skip_journey_step": {
        const j = journeyOf(user, args._journey_id);
        if (!j || j.status !== "active") return err("P0002", "journey_not_found");
        const list = j.skipped_steps as string[];
        const key = args._step_key as string;
        j.skipped_steps = args._skip
          ? list.includes(key)
            ? list
            : [...list, key]
          : list.filter((k) => k !== key);
        return { data: { ...j }, error: null };
      }
      case "set_journey_date": {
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
    addRuns(p: { user_id: string; rehearsal_id: unknown; stages: string[]; hard?: boolean }) {
      for (const stage of p.stages) {
        tables.rehearsal_runs.push({
          rehearsal_id: p.rehearsal_id,
          user_id: p.user_id,
          stage,
          hard_mode: p.hard === true,
          corrections: [],
        });
      }
    },
    addLessons(userId: string, language: string, lessonIds: string[]) {
      for (const lesson_id of lessonIds) {
        tables.lesson_completions.push({ user_id: userId, language, lesson_id });
      }
    },
  };
}

export type FakeDb = ReturnType<typeof makeFakeDb>;
