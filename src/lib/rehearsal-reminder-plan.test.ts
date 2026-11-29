import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  REMINDER_WINDOW_DAYS,
  planRehearsalReminders,
  renderReminder,
  type ReminderCopy,
  type ReminderInput,
} from "./rehearsal-reminder-plan";
import { EVENT_KINDS, EVENT_SHORT } from "./rehearsal-rules";

const load = <T>(name: string): T =>
  JSON.parse(readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf8")) as T;

type Case = {
  name: string;
  input: ReminderInput;
  expected: {
    day: string;
    rehearsalId: string;
    eventKind: string;
    moment: string;
    days: number;
    rank: number;
    bodyKey: string;
  }[];
};
const cases = load<{ cases: Case[] }>("rehearsal-reminder-cases.json").cases;
const copy = load<ReminderCopy & { rules: { maxBodyLength: number; bannedCharacters: string[] } }>(
  "rehearsal-reminder-copy.json",
);

describe("the reminder planner against the shared cases", () => {
  it("has the cases every platform reads", () => {
    expect(cases.length).toBeGreaterThanOrEqual(12);
  });

  it.each(cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    const got = planRehearsalReminders(c.input).map((p) => ({
      day: p.day,
      rehearsalId: p.rehearsalId,
      eventKind: p.eventKind,
      moment: p.moment,
      days: p.days,
      rank: p.rank,
      bodyKey: p.bodyKey,
    }));
    expect(got).toEqual(c.expected);
  });

  it("never plans more than the 7-day window, one a day, in day order", () => {
    for (const c of cases) {
      const out = planRehearsalReminders(c.input);
      expect(out.length).toBeLessThanOrEqual(REMINDER_WINDOW_DAYS);
      const days = out.map((p) => p.day);
      expect(new Set(days).size).toBe(days.length);
      expect([...days].sort()).toEqual(days);
    }
  });

  it("the fixture really exercises every kind of outcome (so a planner that returns nothing, or everything, fails)", () => {
    const outs = cases.map((c) => c.expected.length);
    expect(outs.some((n) => n === 0)).toBe(true);
    expect(outs.some((n) => n === REMINDER_WINDOW_DAYS)).toBe(true);
    const moments = new Set(cases.flatMap((c) => c.expected.map((e) => e.moment)));
    expect([...moments].sort()).toEqual(["days", "today", "tomorrow"]);
  });
});

describe("the reminder text (lock screen: the event KIND only, never the learner's words)", () => {
  const langs = Object.keys(copy.title);

  it("has English, French and Spanish, each with every kind and moment", () => {
    expect(langs.sort()).toEqual(["en", "es", "fr"]);
    for (const l of langs)
      for (const k of EVENT_KINDS)
        expect(Object.keys(copy.bodies[l]![k]!).sort(), `${l} ${k}`).toEqual([
          "days",
          "today",
          "tomorrow",
        ]);
  });

  it("the title says the tutor is an AI, in every language", () => {
    expect(copy.title.en).toMatch(/AI/);
    expect(copy.title.fr).toMatch(/IA/);
    expect(copy.title.es).toMatch(/IA/);
  });

  it("no exclamation marks, no overlong body, {days} only where a number is said, and nothing unresolved", () => {
    for (const l of langs)
      for (const k of EVENT_KINDS)
        for (const m of ["days", "tomorrow", "today"] as const) {
          const t = copy.bodies[l]![k]![m];
          expect(t.length, `${l} ${k} ${m}`).toBeLessThanOrEqual(copy.rules.maxBodyLength);
          for (const ch of copy.rules.bannedCharacters) expect(t).not.toContain(ch);
          expect(t.includes("{days}"), `${l} ${k} ${m}`).toBe(m === "days");
          const filled = renderReminder(copy, l, { eventKind: k, moment: m, days: 5 }).body;
          expect(filled).not.toMatch(/[{}]/);
        }
  });

  it("no countdown pressure or guilt wording in English", () => {
    const all = EVENT_KINDS.flatMap((k) => Object.values(copy.bodies.en![k]!))
      .join(" ")
      .toLowerCase();
    for (const w of [
      "hurry",
      "last chance",
      "only ",
      "don't miss",
      "lose",
      "running out",
      "streak",
    ])
      expect(all, w).not.toContain(w);
  });

  it("the English text names the same kind the app does elsewhere (EVENT_SHORT)", () => {
    for (const k of EVENT_KINDS)
      expect(copy.bodies.en![k]!.today.toLowerCase()).toContain(EVENT_SHORT[k]);
  });

  it("fills {days} with the number from the plan, per day", () => {
    const [first] = planRehearsalReminders({
      today: "2026-12-01",
      restDay: null,
      actives: [
        {
          id: "a",
          eventKind: "interview",
          eventDate: "2026-12-06",
          allDone: false,
          lastRunDay: null,
        },
      ],
      enabled: true,
      permission: "granted",
    });
    expect(first!.days).toBe(5);
    expect(renderReminder(copy, "en", first!).body).toBe(
      "Your interview is in 5 days. Want 5 minutes of practice?",
    );
    expect(renderReminder(copy, "fr", first!).body).toContain("dans 5 jours");
    expect(renderReminder(copy, "es", first!).body).toContain("en 5 días");
  });

  it("an unknown language falls back to English", () => {
    expect(
      renderReminder(copy, "de", { eventKind: "meeting", moment: "tomorrow", days: 1 }).body,
    ).toBe(copy.bodies.en!.meeting!.tomorrow);
  });
});

describe("what a planned reminder carries (no learner text can reach a lock screen)", () => {
  it("is ids, a kind, a day and numbers only: no field of the rehearsal's brief, counterpart or worries", () => {
    const [p] = planRehearsalReminders({
      today: "2026-12-01",
      restDay: null,
      actives: [
        {
          id: "a",
          eventKind: "interview",
          eventDate: "2026-12-03",
          allDone: false,
          lastRunDay: null,
          // Fields a careless caller might pass along: the planner must not carry them anywhere.
          counterpart: "a hiring manager named Maria",
          worries: "my salary",
          brief: { setting: "secret" },
        } as never,
      ],
      enabled: true,
      permission: "granted",
    });
    expect(Object.keys(p!).sort()).toEqual(
      ["bodyKey", "day", "days", "eventKind", "moment", "rank", "rehearsalId", "titleKey"].sort(),
    );
    expect(JSON.stringify(p)).not.toMatch(/Maria|salary|secret/);
  });
});
