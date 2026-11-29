import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  admit,
  clampStudyMinute,
  plan,
  POLICY,
  practiceMinutes,
  tapDestination,
  wallToInstant,
  type AdmitInput,
  type PlanInput,
  type PlannedNotification,
} from "./notification-policy";
import {
  planRehearsalReminders,
  REMINDER_WINDOW_DAYS,
  type ReminderInput,
} from "./rehearsal-reminder-plan";

const fixture = <T>(name: string): T =>
  JSON.parse(readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf8")) as T;

type PolicyDoc = {
  defaults: PlanInput;
  cases: {
    name: string;
    override: {
      now?: string;
      timeZone?: string;
      permission?: PlanInput["permission"];
      prefs?: Partial<PlanInput["prefs"]>;
      state?: Partial<PlanInput["state"]>;
    };
    expected: PlannedNotification[];
  }[];
};
/** The fixture's merge rule: now, timeZone and permission replace; prefs and state replace field by field. */
const merge = (d: PlanInput, o: PolicyDoc["cases"][number]["override"]): PlanInput => ({
  now: o.now ?? d.now,
  timeZone: o.timeZone ?? d.timeZone,
  permission: o.permission ?? d.permission,
  prefs: { ...d.prefs, ...o.prefs },
  state: { ...d.state, ...o.state },
});

const policyDoc = fixture<PolicyDoc>("notification-policy-cases.json");

describe("plan(): the shared fixture", () => {
  it("has the coverage the design lists", () => {
    expect(policyDoc.cases.length).toBeGreaterThanOrEqual(40);
  });
  it.each(policyDoc.cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    expect(plan(merge(policyDoc.defaults, c.override))).toEqual(c.expected);
  });
});

describe("plan(): properties that hold for every case", () => {
  const all = policyDoc.cases.map(
    (c) => [c.name, plan(merge(policyDoc.defaults, c.override))] as const,
  );

  it.each(all)("%s: never more than the daily cap on one local day", (_n, planned) => {
    const perDay = new Map<string, number>();
    for (const p of planned)
      perDay.set(p.fireAt.slice(0, 10), (perDay.get(p.fireAt.slice(0, 10)) ?? 0) + 1);
    for (const count of perDay.values()) expect(count).toBeLessThanOrEqual(POLICY.DAILY_CAP);
  });

  it.each(all)(
    "%s: ids start with np-, are unique, and nothing fires in quiet hours except nothing",
    (_n, planned) => {
      expect(new Set(planned.map((p) => p.id)).size).toBe(planned.length);
      for (const p of planned) {
        expect(p.id.startsWith("np-")).toBe(true);
        const minute = Number(p.fireAt.slice(11, 13)) * 60 + Number(p.fireAt.slice(14, 16));
        expect(minute >= POLICY.QUIET_END && minute < POLICY.QUIET_START).toBe(true);
      }
    },
  );

  it("is a function of its inputs only: the wall clock does not change the answer", () => {
    const sample = policyDoc.cases.map((c) => merge(policyDoc.defaults, c.override));
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2020-01-01T00:00:00Z"));
      const first = sample.map((i) => plan(i));
      vi.setSystemTime(new Date("2031-07-09T13:37:00Z"));
      const second = sample.map((i) => plan(i));
      expect(second).toEqual(first);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("plan(): single rules, stated directly", () => {
  const base = merge(policyDoc.defaults, {});
  it("does not mutate its input", () => {
    const copy = JSON.parse(JSON.stringify(base));
    plan(base);
    expect(base).toEqual(copy);
  });
  it("study minute is clamped into the picker's range and whole", () => {
    expect(clampStudyMinute(100)).toBe(480);
    expect(clampStudyMinute(5000)).toBe(1260);
    expect(clampStudyMinute(NaN)).toBe(1080);
    expect(clampStudyMinute(1080)).toBe(1080);
  });
  it("practice minutes: half a minute per review, rounded, never below 2", () => {
    expect([1, 3, 4, 5, 6, 40].map(practiceMinutes)).toEqual([2, 2, 2, 3, 3, 20]);
  });
  it("wallToInstant lands on the zone's wall clock on both sides of a DST change", () => {
    const winter = wallToInstant("2027-03-27", 18 * 60, "Europe/Paris");
    const summer = wallToInstant("2027-03-28", 18 * 60, "Europe/Paris");
    expect(new Date(winter).toISOString()).toBe("2027-03-27T17:00:00.000Z");
    expect(new Date(summer).toISOString()).toBe("2027-03-28T16:00:00.000Z");
  });
});

// ------------------------------------------------------------------------------------------------------------------

type GateDoc = {
  defaults: AdmitInput;
  cases: { name: string; override: Partial<AdmitInput>; expected: unknown }[];
};
const gateDoc = fixture<GateDoc>("notification-gate-cases.json");

describe("admit(): the shared gate fixture", () => {
  it.each(gateDoc.cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    const input: AdmitInput = {
      ...gateDoc.defaults,
      ...c.override,
      prefs: { ...gateDoc.defaults.prefs, ...c.override.prefs },
    };
    expect(admit(input)).toEqual(c.expected);
  });
  it("refuses a type it does not know, so a new caller cannot slip past the gate", () => {
    expect(admit({ ...gateDoc.defaults, type: "mystery" })).toEqual({
      decision: "drop",
      reason: "unknown-type",
    });
  });
});

describe("tapDestination(): the shared tap fixture", () => {
  const doc = fixture<{
    cases: {
      name: string;
      data: { type?: string; kind?: string; id?: string };
      build: "old" | "new";
      destination: string | null;
    }[];
  }>("notification-tap-cases.json");
  it.each(doc.cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    expect(tapDestination(c.data, c.build)).toBe(c.destination);
  });
});

// ------------------------------------------------------------------------------------------------------------------
// The copy file: every key the policy emits exists in all three languages, and the lock-screen rules hold.

type CopyDoc = {
  languages: string[];
  rules: {
    maxTitleLength: number;
    maxBodyLength: number;
    forbiddenCharacters: string[];
    forbiddenWords: Record<string, string[]>;
    bannedParams: string[];
  };
  kinds: Record<string, Record<string, string>>;
  weaknessCategories: Record<string, Record<string, string>>;
  keys: Record<string, { params: string[] } & Record<string, string | string[]>>;
};
const copy = fixture<CopyDoc>("notification-copy.json");
const slots = (text: string) => [...text.matchAll(/\{([a-zA-Z]+)\}/g)].map((m) => m[1]).sort();
const keyEntries = Object.entries(copy.keys);

describe("notification-copy.json", () => {
  it.each(keyEntries)(
    "%s: all three languages, with exactly the declared parameter slots",
    (key, entry) => {
      for (const lang of copy.languages) {
        const text = entry[lang];
        expect(typeof text, `${key} ${lang}`).toBe("string");
        expect((text as string).trim().length, `${key} ${lang} is empty`).toBeGreaterThan(0);
        expect(slots(text as string), `${key} ${lang}`).toEqual([...entry.params].sort());
      }
    },
  );

  it.each(keyEntries)(
    "%s: length, no exclamation mark, no emoji, no countdown or guilt words",
    (key, entry) => {
      const limit = key.endsWith(".title") ? copy.rules.maxTitleLength : copy.rules.maxBodyLength;
      for (const lang of copy.languages) {
        const text = entry[lang] as string;
        expect(text.length, `${key} ${lang}`).toBeLessThanOrEqual(limit);
        for (const ch of copy.rules.forbiddenCharacters)
          expect(text, `${key} ${lang}`).not.toContain(ch);
        expect(text, `${key} ${lang}`).not.toMatch(/\p{Extended_Pictographic}/u);
        for (const word of copy.rules.forbiddenWords[lang]) {
          const re = new RegExp(
            `(^|[^\\p{L}])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`,
            "iu",
          );
          expect(text, `${key} ${lang} must not say "${word}"`).not.toMatch(re);
        }
      }
    },
  );

  it.each(keyEntries)(
    "%s: no parameter that could carry a learner's text or a friend's name",
    (key, entry) => {
      for (const p of entry.params)
        expect(copy.rules.bannedParams, `${key} {${p}}`).not.toContain(p);
    },
  );

  it("every kind and weakness category has a word in each language", () => {
    for (const table of [copy.kinds, copy.weaknessCategories]) {
      for (const [id, words] of Object.entries(table)) {
        for (const lang of copy.languages) expect(words[lang], `${id} ${lang}`).toBeTruthy();
      }
    }
    expect(Object.keys(copy.kinds).sort()).toEqual(
      [
        "appointment",
        "first_day",
        "housing",
        "interview",
        "meeting",
        "other",
        "presentation",
      ].sort(),
    );
  });

  it("every key the planner emits exists, and its params are the declared ones, and no lock-screen leak", () => {
    const emitted = policyDoc.cases.flatMap((c) => c.expected);
    expect(emitted.length).toBeGreaterThan(40);
    for (const p of emitted) {
      for (const key of [p.titleKey, p.bodyKey]) {
        const entry = copy.keys[key];
        expect(entry, `${key} is missing from the copy file`).toBeDefined();
      }
      const used = Object.keys(p.params);
      const declared = new Set([...copy.keys[p.titleKey].params, ...copy.keys[p.bodyKey].params]);
      for (const name of declared) expect(used, `${p.bodyKey} needs {${name}}`).toContain(name);
      for (const name of used) {
        expect(declared.has(name), `${p.id} passes {${name}} no key uses`).toBe(true);
        expect(copy.rules.bannedParams).not.toContain(name);
      }
      if (typeof p.params.kind === "string") expect(copy.kinds[p.params.kind]).toBeDefined();
      if (typeof p.params.category === "string")
        expect(copy.weaknessCategories[p.params.category]).toBeDefined();
    }
  });

  it("the friend pushes have a title and a body for each type, none with a name slot", () => {
    for (const type of ["gift", "duel", "nudge", "overtake"]) {
      expect(copy.keys[`friends.${type}.title`]).toBeDefined();
      expect(copy.keys[`friends.${type}.body`]).toBeDefined();
      expect(copy.keys[`friends.${type}.body`].params).toEqual([]);
    }
    expect(copy.keys["friends.nudge.title"].en).toBe("A friend is cheering you on");
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The rehearsal reminder: ONE rule. The policy and the reference planner (rehearsal-reminder-plan.ts) must agree on
// every case of the planner's own fixture, and the rehearsal bodies in the copy file are the reviewed table.
// ---------------------------------------------------------------------------------------------------------------

type ReminderFixtureCase = {
  name: string;
  input: ReminderInput;
  expected: { day: string; rehearsalId: string; eventKind: string; moment: string; days: number }[];
};
const reminderCases = fixture<{ cases: ReminderFixtureCase[] }>(
  "rehearsal-reminder-cases.json",
).cases;

/** The same case, asked of the policy: only the rehearsal switch on, study time 18:00 UTC, the day's 08:00 as `now`. */
function policyFor(c: ReminderFixtureCase) {
  const { input } = c;
  const permission: PlanInput["permission"] =
    input.permission === "undetermined" ? "notDetermined" : input.permission;
  return plan({
    now: `${input.today}T08:00:00Z`,
    timeZone: "UTC",
    permission,
    prefs: {
      streak: false,
      practice: false,
      rehearsal: input.enabled,
      hearts: false,
      recap: false,
      friends: false,
      study_minute: 18 * 60,
    },
    state: {
      lastActiveDay: null,
      streak: 0,
      freezes: 0,
      hearts: 5,
      heartsRefillAt: null,
      isPro: false,
      dueReviewCount: 0,
      weakCategory: null,
      restDay: input.restDay,
      rehearsals: input.actives.map((a) => ({
        id: a.id,
        kind: a.eventKind,
        eventDate: a.eventDate,
        allStagesDone: a.allDone,
        practisedToday: a.lastRunDay === input.today,
      })),
    },
  });
}

describe("the rehearsal reminder: the policy and the reference planner are one rule", () => {
  it("covers every planner case, including each of the three rules that used to differ", () => {
    expect(reminderCases.length).toBeGreaterThanOrEqual(26);
    for (const name of [
      "seven days out fills the whole window",
      "the event day on a rest day still gets its warm-up",
      "two events: the nearest changes when the nearer one has passed",
      "the nearest done hands over to the next unfinished one, and wins only on its own day",
      "a finished event 6 days out does not block an unfinished one 7 days out",
      "two events on the same date: the unfinished one beats the finished one",
      "the list's order never decides which event is the nearest",
    ])
      expect(
        reminderCases.some((c) => c.name === name),
        name,
      ).toBe(true);
  });

  it.each(reminderCases.map((c) => [c.name, c] as const))(
    "%s: the policy plans the planner's days, kinds and moments",
    (_name, c) => {
      const got = policyFor(c).map((p) => {
        const day = p.fireAt.slice(0, 10);
        return {
          day,
          rehearsalId: p.deepLink.slice("rehearsal:".length),
          eventKind: p.params.kind,
          moment: p.bodyKey.slice("rehearsal.body.".length),
          // "tomorrow" and "today" carry no number in the notification; the planner's count is 1 and 0.
          days: p.params.days ?? (p.bodyKey === "rehearsal.body.tomorrow" ? 1 : 0),
          fireTime: p.fireAt.slice(11),
        };
      });
      expect(got).toEqual(
        c.expected.map((e) => ({
          day: e.day,
          rehearsalId: e.rehearsalId,
          eventKind: e.eventKind,
          moment: e.moment,
          days: e.days,
          fireTime: "18:00",
        })),
      );
    },
  );

  it("the window is the same 7 days in both, and the reminder is never planned beyond it", () => {
    expect(POLICY.REHEARSAL_WINDOW_DAYS).toBe(REMINDER_WINDOW_DAYS);
    for (const c of reminderCases) expect(policyFor(c).length).toBeLessThanOrEqual(7);
  });

  it("agrees with the planner on every pair of events (dates, finished or not, either order, any rest day)", () => {
    const offsets = [0, 1, 3, 6, 7, 8];
    const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n)).toISOString().slice(0, 10);
    let compared = 0;
    for (const da of offsets)
      for (const db of offsets)
        for (const doneA of [false, true])
          for (const doneB of [false, true])
            for (const swap of [false, true])
              for (const restDay of [null, 0, 3]) {
                const a = {
                  id: "a",
                  eventKind: "interview" as const,
                  eventDate: day(da),
                  allDone: doneA,
                  lastRunDay: null,
                };
                const b = {
                  id: "b",
                  eventKind: "meeting" as const,
                  eventDate: day(db),
                  allDone: doneB,
                  lastRunDay: null,
                };
                const input: ReminderInput = {
                  today: day(0),
                  restDay,
                  actives: swap ? [b, a] : [a, b],
                  enabled: true,
                  permission: "granted",
                };
                const want = planRehearsalReminders(input).map(
                  (p) => `${p.day} ${p.rehearsalId} ${p.moment}`,
                );
                const got = policyFor({ name: "", input, expected: [] }).map(
                  (p) => `${p.fireAt.slice(0, 10)} ${p.deepLink.slice(10)} ${p.bodyKey.slice(15)}`,
                );
                expect(got, JSON.stringify(input)).toEqual(want);
                compared++;
              }
    expect(compared).toBe(6 * 6 * 2 * 2 * 2 * 3);
  });

  it("the rehearsal bodies in the copy file are the reviewed table, word for word, in every language", () => {
    const reviewed = fixture<{ bodies: Record<string, Record<string, Record<string, string>>> }>(
      "rehearsal-reminder-copy.json",
    ).bodies;
    let checked = 0;
    for (const lang of copy.languages)
      for (const kind of Object.keys(copy.kinds))
        for (const moment of ["days", "tomorrow", "today"]) {
          const filled = (copy.keys[`rehearsal.body.${moment}`]![lang] as string).replace(
            "{kind}",
            copy.kinds[kind]![lang]!,
          );
          expect(filled, `${lang} ${kind} ${moment}`).toBe(reviewed[lang]![kind]![moment]);
          checked++;
        }
    expect(checked).toBe(63);
  });

  it("{kind} appears only in the rehearsal bodies (the French kind phrase carries its own possessive)", () => {
    for (const [key, entry] of keyEntries)
      expect(entry.params.includes("kind"), key).toBe(key.startsWith("rehearsal.body."));
  });
});

afterEach(() => vi.useRealTimers());
