import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { VOICE_CATALOG } from "./voice-catalog";
import {
  planRehearsalReminders,
  renderReminder,
  type ReminderCopy,
  type ReminderInput,
} from "./rehearsal-reminder-plan";
import {
  countsAgainstCap,
  isJourneyRow,
  journeyFieldFor,
  loadActiveRehearsals,
  toRehearsal,
  type RehearsalRow,
} from "./rehearsals.server";

vi.mock("./journey-templates", () => ({
  findJourneyTemplate: (id: string) =>
    id === "tpl-es"
      ? {
          course: "es",
          title: "New job in Spain",
          voiceHint: { accent: "Spain" },
          steps: [{ key: "place" }, { key: "bank" }, { key: "work" }, { key: "doctor" }],
        }
      : id === "tpl-no-hint"
        ? { course: "fr", title: "Plain", steps: [{ key: "place" }] }
        : id === "tpl-bad-hint"
          ? { course: "fr", title: "Odd", voiceHint: { accent: "Mars" }, steps: [{ key: "place" }] }
          : null,
}));

const load = <T>(name: string) =>
  JSON.parse(readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf8")) as T;

const row = (over: Partial<RehearsalRow> = {}): RehearsalRow => ({
  id: "r1",
  user_id: "u1",
  course: "fr",
  event_kind: "housing",
  event_date: null,
  counterpart: "a landlord",
  worries: null,
  brief: { setting: "x" } as never,
  status: "active",
  free: false,
  outcome: null,
  created_at: "2026-12-01T10:00:00Z",
  closed_at: null,
  journey_id: null,
  journey_step: null,
  ...over,
});
const jrow = (over: Partial<RehearsalRow> = {}) =>
  row({ journey_id: "j1", journey_step: "bank", ...over });

describe("journeyFieldFor", () => {
  it("is null for an ordinary row, whatever template id is passed", () => {
    expect(journeyFieldFor(row(), "tpl-es")).toBeNull();
    expect(journeyFieldFor({ journey_id: null, journey_step: null }, null)).toBeNull();
  });

  it("names the step: position and total come from the template, in its step order", () => {
    expect(journeyFieldFor(jrow({ journey_step: "work" }), "tpl-es")).toEqual({
      id: "j1",
      stepKey: "work",
      position: 3,
      total: 4,
      title: "New job in Spain",
      defaultVoice: "aura-2-alvaro-es",
    });
  });

  it("an unknown template, or a step the template no longer has, is still a journey (never null, never throws)", () => {
    expect(journeyFieldFor(jrow(), "gone")).toEqual({
      id: "j1",
      stepKey: "bank",
      position: 0,
      total: 0,
      title: "",
      defaultVoice: null,
    });
    expect(journeyFieldFor(jrow({ journey_step: "retired" }), "tpl-es")).toMatchObject({
      position: 0,
      total: 0,
      title: "New job in Spain",
    });
    expect(journeyFieldFor(jrow(), null)).not.toBeNull();
  });

  it("the default voice is a voice of the catalogue for the template's course, or null without a hint or a match", () => {
    const es = journeyFieldFor(jrow(), "tpl-es")!;
    const voice = VOICE_CATALOG.find((v) => v.id === es.defaultVoice);
    expect(voice).toMatchObject({ course: "es", accent: "Spain", gender: "male" });
    expect(journeyFieldFor(jrow(), "tpl-no-hint")!.defaultVoice).toBeNull();
    expect(journeyFieldFor(jrow(), "tpl-bad-hint")!.defaultVoice).toBeNull();
  });
});

describe("toRehearsal: a journey row is never mistaken for an ordinary one", () => {
  it("a journey row converted without its template map still carries a journey", () => {
    expect(toRehearsal(jrow()).journey).toMatchObject({ id: "j1", stepKey: "bank" });
  });

  it("an ordinary row has no journey key (its JSON is what v3 served)", () => {
    expect("journey" in toRehearsal(row())).toBe(false);
    expect(toRehearsal(row()).journey).toBeUndefined();
  });

  it("the brief is returned exactly as stored (variety, opener and the meanings are not dropped)", () => {
    const brief = {
      setting: "s",
      persona: { role: "r", tone: "t" },
      // Valid against parseBrief's schema on purpose: a regression that ran it would pass the brief but drop the extras.
      keyPhrases: ["a", "b", "c", "d", "e", "f"],
      coreExchanges: ["1", "2", "3", "4", "5"],
      hardMoments: [
        { id: "h1", label: "l", prompt: "p" },
        { id: "h2", label: "l", prompt: "p" },
        { id: "h3", label: "l", prompt: "p" },
      ],
      opener: "Bonjour.",
      keyPhraseMeanings: ["1", "2", "3", "4", "5", "6"],
      variety: "fr-CA",
    };
    expect(toRehearsal(jrow({ brief: brief as never }), new Map([["j1", "tpl-es"]])).brief).toEqual(
      brief,
    );
  });
});

describe("the cap counts ordinary rows only", () => {
  it("isJourneyRow and countsAgainstCap", () => {
    expect(isJourneyRow(row())).toBe(false);
    expect(isJourneyRow({ journey_id: undefined })).toBe(false);
    expect(isJourneyRow(jrow())).toBe(true);
    expect(countsAgainstCap([row(), row(), jrow(), jrow(), jrow()])).toBe(2);
    expect(countsAgainstCap([jrow(), jrow()])).toBe(0);
    expect(countsAgainstCap([])).toBe(0);
  });
});

describe("loadActiveRehearsals: a journey row is never the first active", () => {
  const dbReturning = (rows: RehearsalRow[]) =>
    ({
      from: () => {
        const q: Record<string, unknown> = {};
        for (const m of ["select", "eq"]) q[m] = () => q;
        q.then = (ok: (v: unknown) => unknown) =>
          Promise.resolve({ data: rows, error: null }).then(ok);
        return q;
      },
    }) as never;

  it("puts ordinary rows first (each group in THE order), even when the journey row is nearer", async () => {
    const out = await loadActiveRehearsals(
      dbReturning([
        jrow({ id: "j-near", event_date: "2026-12-02" }),
        row({ id: "o-late", event_date: "2026-12-30" }),
        jrow({ id: "j-undated", journey_step: "work", event_date: null }),
        row({ id: "o-undated", event_date: null }),
        row({ id: "o-soon", event_date: "2026-12-10" }),
      ]),
      "u1",
      "fr",
    );
    expect(out.map((r) => r.id)).toEqual(["o-soon", "o-late", "o-undated", "j-near", "j-undated"]);
  });

  it("a learner with only journey rows still gets them (the list and the reminders need them)", async () => {
    const out = await loadActiveRehearsals(dbReturning([jrow({ id: "only" })]), "u1", "fr");
    expect(out.map((r) => r.id)).toEqual(["only"]);
  });
});

describe("the reminder planner ignores journey fields", () => {
  type Case = { name: string; input: ReminderInput };
  const cases = load<{ cases: Case[] }>("rehearsal-reminder-cases.json").cases.filter(
    (c) => c.input.actives.length > 0 && c.input.enabled && c.input.permission === "granted",
  );
  const STEP_TITLE = "Open a bank account";
  const withJourney = (input: ReminderInput): ReminderInput => ({
    ...input,
    actives: input.actives.map((a) => ({
      ...a,
      journey: {
        id: "j1",
        stepKey: "bank",
        position: 2,
        total: 6,
        title: STEP_TITLE,
        defaultVoice: null,
      },
    })) as never,
  });

  it("has cases to run against", () => {
    expect(cases.length).toBeGreaterThanOrEqual(3);
  });

  it.each(cases.slice(0, 3).map((c) => [c.name, c] as const))(
    "%s: the plan is identical with and without a journey field",
    (_name, c) => {
      const plain = planRehearsalReminders(c.input);
      expect(plain.length).toBeGreaterThan(0);
      expect(planRehearsalReminders(withJourney(c.input))).toEqual(plain);
    },
  );

  it("a step's title never reaches any notification text, in any language", () => {
    const copy = load<ReminderCopy>("rehearsal-reminder-copy.json");
    for (const c of cases) {
      for (const r of planRehearsalReminders(withJourney(c.input))) {
        for (const lang of ["en", "fr", "es"]) {
          const text = renderReminder(copy, lang, r);
          expect(`${text.title} ${text.body}`).not.toContain(STEP_TITLE);
          expect(JSON.stringify(r)).not.toContain(STEP_TITLE);
        }
      }
    }
  });
});
