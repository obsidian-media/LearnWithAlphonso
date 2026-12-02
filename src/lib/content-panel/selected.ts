// Panel items for named content that is not in the lesson sample: the journey templates and the French and Spanish
// notification and reminder copy. The owner decided on 2026-11-29 that these get the AI panel (the same two reviewers,
// the same verdicts and report) instead of a named native reviewer, so a run says "AI-reviewed", never "native-reviewed".
// Pure apart from reading two fixture files; the runner (scripts/content-panel/run.ts) selects them with
// `--journeys` and `--notification-copy`.

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { JOURNEYS } from "../../data/journeys/journeys";
import {
  FRIEND_COPY,
  SERVER_ONLY_COPY,
} from "../../../supabase/functions/_shared/notification-copy";
import type { JourneyTemplate } from "../journey-templates";
import type { Variety } from "../content-review/variety";
import type { PanelItem, PanelLang, ReviewLang } from "./panel";

export const SELECTORS = ["journeys", "journeys-en", "notification-copy"] as const;
export type Selector = (typeof SELECTORS)[number];

const fixture = <T>(name: string): T =>
  JSON.parse(
    fs.readFileSync(
      fileURLToPath(new URL(`../../../tests/fixtures/${name}`, import.meta.url)),
      "utf8",
    ),
  ) as T;

// ---- Journeys ---------------------------------------------------------------------------------------------------

/** An English journey (course "en") is judged as British English by its own prompt, so it carries no panel variety. */
const panelVariety = (t: JourneyTemplate): Variety | undefined =>
  t.variety === "en-GB" ? undefined : t.variety;

const JOURNEY_NOTE =
  "A journey template: the learner-facing lines of a guided rehearsal. Lines in the target language are the content under review; lines in English (meanings, notes, exchange outlines, hard-moment briefs) are intended and explain the practice, judge them only for sense and for contradicting the target-language lines. No line may state a rule or a fact about a system (flag one as 'other').";

const JOURNEY_NOTE_EN =
  "A journey template for the English course: the learner-facing lines of a guided job-interview rehearsal, written in British English for a learner at about A2 to B1. Key phrases are what the learner practises saying; the meaning line after each must only describe the phrase. Exchange outlines and hard-moment briefs are instructions for the AI partner. No line may state a rule or a fact about hiring, pay or employment law, and none may name a salary figure (flag one as 'other').";

/** The template's own words: title, blurb, date label, and the title of every step. */
function headerItem(t: JourneyTemplate): PanelItem {
  return {
    key: `${t.course}:journey:${t.id}/header`,
    lang: t.course as ReviewLang,
    source: "journey",
    level: "A2",
    variety: panelVariety(t),
    text: [
      `journey: ${t.id} (${t.variety})`,
      t.course === "en" ? JOURNEY_NOTE_EN : JOURNEY_NOTE,
      `title: ${t.title}`,
      `blurb: ${t.blurb}`,
      `date label: ${t.dateLabel}`,
      ...t.steps.map((s, i) => `step ${i + 1} title (${s.kind}): ${s.title}`),
    ].join("\n"),
  };
}

/** One item per journey: the header, then one per rehearsal step. Lesson steps carry only a title (their lessons are course content). */
export function journeyItems(
  lang: ReviewLang,
  list: readonly JourneyTemplate[] = JOURNEYS,
): PanelItem[] {
  return list
    .filter((t) => t.course === lang)
    .flatMap((t) => [
      headerItem(t),
      ...t.steps.flatMap((s): PanelItem[] => {
        if (s.kind !== "rehearsal") return [];
        const c = s.content;
        return [
          {
            key: `${lang}:journey:${t.id}/${s.key}`,
            lang,
            source: "journey",
            level: "A2",
            variety: panelVariety(t),
            text: [
              `journey: ${t.id} (${t.variety}), rehearsal step "${s.title}" (${s.eventKind})`,
              t.course === "en" ? JOURNEY_NOTE_EN : JOURNEY_NOTE,
              `counterpart: ${s.counterpart}`,
              `note shown to the learner: ${s.note}`,
              `setting: ${c.setting}`,
              `partner role: ${c.role}`,
              `partner tone: ${c.tone}`,
              `opening line the learner hears: ${c.opener}`,
              "key phrases (phrase | meaning):",
              ...c.keyPhrases.map((p) => `  ${p.text} | ${p.meaning}`),
              "core exchanges:",
              ...c.coreExchanges.map((e, i) => `  ${i + 1}. ${e}`),
              "hard moments (label | brief):",
              ...c.hardMoments.map((h) => `  ${h.label} | ${h.prompt}`),
            ].join("\n"),
          },
        ];
      }),
    ]);
}

// ---- Notification and reminder copy -----------------------------------------------------------------------------

type NotificationCopy = {
  kinds: Record<string, Record<string, string>>;
  weaknessCategories: Record<string, Record<string, string>>;
  keys: Record<string, { params: string[]; en: string } & Record<string, string | string[]>>;
};
type ReminderCopy = {
  title: Record<string, string>;
  bodies: Record<string, Record<string, Record<string, string>>>;
};

const NOTIFICATION_NOTE =
  "A push notification or a word inserted into one, from the app's notification copy. {name} is a parameter slot filled in by the app: never flag it. Register is informal on purpose (tu / tú) for the whole set. A title is at most 40 characters and a body at most 140, with no '!'. The English line is the source meaning, shown for context. The course's own variety applies.";

const text = (v: unknown) => (typeof v === "string" ? v : "");

export function notificationItems(lang: PanelLang): PanelItem[] {
  const copy = fixture<NotificationCopy>("notification-copy.json");
  const reminders = fixture<ReminderCopy>("rehearsal-reminder-copy.json");
  const label = lang === "fr" ? "French" : "Spanish";
  const item = (k: string, params: string[], en: string, local: string): PanelItem => ({
    key: `${lang}:notification:${k}`,
    lang,
    source: "notification",
    level: "A1",
    text: [
      NOTIFICATION_NOTE,
      `key: ${k} (${k.endsWith(".title") ? "title" : "body"}), parameters: ${params.join(", ") || "none"}`,
      `English source: ${en}`,
      `${label} text: ${local}`,
    ].join("\n"),
  });
  const items: PanelItem[] = Object.entries(copy.keys).map(([k, v]) =>
    item(k, v.params, text(v.en), text(v[lang])),
  );
  // Keys the server sends that the shared fixture does not hold (the support-reply push), and the friends table.
  const have = new Set(Object.keys(copy.keys));
  for (const [k, v] of Object.entries({ ...FRIEND_COPY, ...SERVER_ONLY_COPY }))
    if (!have.has(k)) items.push(item(k, [], v.en, v[lang]));
  const phrases = (name: string, table: Record<string, Record<string, string>>) =>
    items.push({
      key: `${lang}:notification:${name}`,
      lang,
      source: "notification",
      level: "A1",
      text: [
        NOTIFICATION_NOTE,
        `${name}: words inserted into a body, one per line (id | English | ${lang === "fr" ? "French" : "Spanish"}). They are used in a sentence such as "<phrase> is tomorrow", so judge each as a noun phrase with its own possessive and capital where it has one.`,
        ...Object.entries(table).map(([id, v]) => `  ${id} | ${text(v.en)} | ${text(v[lang])}`),
      ].join("\n"),
    });
  phrases("kinds", copy.kinds);
  phrases("weaknessCategories", copy.weaknessCategories);
  for (const [kind, moments] of Object.entries(reminders.bodies[lang] ?? {})) {
    items.push({
      key: `${lang}:notification:reminder/${kind}`,
      lang,
      source: "notification",
      level: "A1",
      text: [
        NOTIFICATION_NOTE,
        `rehearsal reminder for a ${kind} rehearsal. Sender title: ${reminders.title[lang] ?? ""}. Three bodies by how soon it is ({days} is a number); the 'today' body is sent the day itself.`,
        ...Object.entries(moments).map(([m, body]) => `  ${m}: ${body}`),
      ].join("\n"),
    });
  }
  return items;
}

/** Every notification key the app ships: the shared fixture, the friends table and the server-only keys. */
export function shippedCopyKeys(): string[] {
  return [
    ...new Set([
      ...Object.keys(fixture<NotificationCopy>("notification-copy.json").keys),
      ...Object.keys(FRIEND_COPY),
      ...Object.keys(SERVER_ONLY_COPY),
    ]),
  ];
}

/** The items of the chosen selectors for one language, in a stable order. */
export function selectedItems(lang: ReviewLang, selectors: readonly Selector[]): PanelItem[] {
  if (lang === "en") return selectors.includes("journeys-en") ? journeyItems("en") : [];
  return [
    ...(selectors.includes("journeys") ? journeyItems(lang) : []),
    ...(selectors.includes("notification-copy") ? notificationItems(lang) : []),
  ];
}

/** `--journeys --notification-copy` from an argv. */
export function selectorsFromArgv(argv: readonly string[]): Selector[] {
  return SELECTORS.filter((s) => argv.includes(`--${s}`));
}
