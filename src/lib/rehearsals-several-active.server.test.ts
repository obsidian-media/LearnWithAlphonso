import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("./ai-safety", () => ({}));
vi.mock("./llm-chat.server", () => ({ llmChatCompletion: vi.fn() }));

const { loadActiveRehearsals, loadRehearsalState } = await import("./rehearsals.server");
type Db = Parameters<typeof loadActiveRehearsals>[0];
type Row = Record<string, unknown>;

/** A small in-memory database: eq / neq / in really filter, order and limit are honoured by the caller's own sort. */
function fakeDb(tables: Record<string, Row[]>): Db {
  const from = (t: string) => {
    const eqs: [string, unknown][] = [];
    const neqs: [string, unknown][] = [];
    let ins: [string, unknown[]] | null = null;
    const rows = () =>
      (tables[t] ?? []).filter(
        (r) =>
          eqs.every(([c, v]) => r[c] === v) &&
          neqs.every(([c, v]) => r[c] !== v) &&
          (!ins || ins[1].includes(r[ins[0]])),
      );
    const q: Record<string, unknown> = {};
    for (const m of ["select", "order", "limit"]) q[m] = () => q;
    q.eq = (c: string, v: unknown) => (eqs.push([c, v]), q);
    q.neq = (c: string, v: unknown) => (neqs.push([c, v]), q);
    q.in = (c: string, v: unknown[]) => ((ins = [c, v]), q);
    q.maybeSingle = async () => ({ data: rows()[0] ?? null, error: null });
    q.then = (ok: (v: unknown) => unknown) => ok({ data: rows(), error: null });
    return q;
  };
  return { from, rpc: async () => ({ data: 0, error: null }) } as unknown as Db;
}

const fixture = JSON.parse(
  readFileSync(new URL("../../tests/fixtures/rehearsal-api.json", import.meta.url), "utf8"),
) as Record<string, Record<string, unknown>>;

type Entry = { rehearsal: Record<string, unknown>; runs: Row[] };
const USER = "u1";

/** The database rows that would produce a fixture state: the inverse of toRehearsal, plus each entry's own runs. */
function tablesFor(entries: Entry[], extra: Record<string, Row[]> = {}) {
  return {
    rehearsals: entries.map(({ rehearsal: r }) => ({
      id: r.id,
      user_id: USER,
      course: r.course,
      event_kind: r.eventKind,
      event_date: r.eventDate,
      counterpart: r.counterpart,
      worries: r.worries,
      brief: r.brief,
      status: r.status,
      free: r.free,
      outcome: r.outcome,
      created_at: r.createdAt,
      closed_at: r.closedAt,
    })),
    rehearsal_runs: entries.flatMap(({ rehearsal: r, runs }) =>
      runs.map((x) => ({
        rehearsal_id: r.id,
        user_id: USER,
        stage: x.stage,
        finished_at: x.finishedAt,
        moments_shown: x.momentsShown,
        went_well: x.wentWell,
        corrections: x.corrections,
        persona: x.persona,
        hard_mode: x.hardMode,
      })),
    ),
    rehearsal_free_used: [{ user_id: USER }],
    ...extra,
  };
}

const FIELDS = [
  "actives",
  "maxActivePro",
  "active",
  "progress",
  "nextStage",
  "runs",
  "hardModeDone",
];
const pick = (o: Record<string, unknown>) => Object.fromEntries(FIELDS.map((k) => [k, o[k]]));

describe("loadRehearsalState writes exactly what the shared fixture says", () => {
  it.each(["state", "stateAtCap"])(
    "%s: the list, its order and the first-active fields",
    async (key) => {
      const state = fixture[key]!;
      const entries = state.actives as Entry[];
      // The database hands the rows back in no particular order; the server's own sort makes THE order.
      const shuffled = [...entries].reverse();
      const got = await loadRehearsalState(fakeDb(tablesFor(shuffled)), USER, "en");
      expect(JSON.parse(JSON.stringify(pick(got)))).toEqual(pick(state));
    },
  );

  it("with none going: an empty list and the old fields null, as the empty fixture says", async () => {
    const got = await loadRehearsalState(fakeDb({ rehearsal_free_used: [] }), USER, "en");
    expect(JSON.parse(JSON.stringify(pick(got)))).toEqual(pick(fixture.stateEmpty!));
  });

  it("`active` is the FIRST of `actives` (shipped builds show the nearest event), not the last or the newest", async () => {
    const entries = fixture.stateAtCap!.actives as Entry[];
    const got = await loadRehearsalState(fakeDb(tablesFor(entries)), USER, "en");
    expect(got.active?.id).toBe(got.actives[0]!.rehearsal.id);
    expect(got.actives.length).toBe(3);
    expect(got.active?.id).not.toBe(got.actives[2]!.rehearsal.id);
  });
});

describe("loadActiveRehearsals", () => {
  it("returns only this learner's active rows in this course", async () => {
    const entries = fixture.stateAtCap!.actives as Entry[];
    const t = tablesFor(entries);
    const closed = { ...t.rehearsals[0]!, id: "c1", status: "done" };
    const other = { ...t.rehearsals[0]!, id: "c2", user_id: "someone-else" };
    const fr = { ...t.rehearsals[0]!, id: "c3", course: "fr" };
    const rows = await loadActiveRehearsals(
      fakeDb({ rehearsals: [...t.rehearsals, closed, other, fr] }),
      USER,
      "en",
    );
    expect(rows.map((r) => r.id).sort()).toEqual(
      entries.map((e) => e.rehearsal.id as string).sort(),
    );
  });

  it("is in THE order: dated before undated, a same-day tie by the earlier creation", async () => {
    const entries = fixture.stateAtCap!.actives as Entry[];
    const rows = await loadActiveRehearsals(
      fakeDb({ rehearsals: tablesFor([...entries].reverse()).rehearsals }),
      USER,
      "en",
    );
    expect(rows.map((r) => r.id)).toEqual(entries.map((e) => e.rehearsal.id));
  });
});
