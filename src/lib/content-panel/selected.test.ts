import { describe, expect, it } from "vitest";
import { templateStrings } from "../../data/journeys/journey-advice";
import { JOURNEYS } from "../../data/journeys/journeys";
import {
  BATCH_SIZE,
  batchVariety,
  batches,
  estimateCost,
  summaryMarkdown,
  systemPrompt,
} from "./panel";
import { aiPanelReportProblems, validateTemplate } from "../journey-templates";
import { jobInterviewEn } from "../../data/journeys/job-interview-en";
import {
  journeyItems,
  notificationItems,
  shippedCopyKeys,
  selectedItems,
  selectorsFromArgv,
  SELECTORS,
} from "./selected";

const jtext = (lang: "fr" | "es") =>
  journeyItems(lang)
    .map((i) => i.text)
    .join("\n");

describe("the --journeys selector", () => {
  it("covers every learner-facing string of every journey, in its own language's items", () => {
    for (const t of JOURNEYS) {
      const text = jtext(t.course as "fr" | "es");
      for (const s of templateStrings(t)) expect(text, s).toContain(s);
    }
  });

  it("gives every item the journey's variety, so Québec and Spain forms are not judged as the course's", () => {
    for (const it of journeyItems("fr")) expect(it.variety).toBe("fr-CA");
    for (const it of journeyItems("es")) expect(it.variety).toBe("es-ES");
    const fr = journeyItems("fr");
    expect(batchVariety(fr)).toBe("fr-CA");
    // the prompt the reviewer gets for such a batch accepts the local forms and does not use the course line
    const prompt = systemPrompt("fr", { variety: batchVariety(fr) });
    expect(prompt).toContain("fin de semaine");
    expect(prompt).not.toContain("standard European French");
    expect(systemPrompt("es", { variety: batchVariety(journeyItems("es")) })).toContain("vosotros");
  });

  it("keys are unique, and a journey batch never mixes sources", () => {
    const all = [...journeyItems("fr"), ...journeyItems("es")];
    expect(new Set(all.map((i) => i.key)).size).toBe(all.length);
    for (const b of batches(journeyItems("es"), BATCH_SIZE)) {
      expect(new Set(b.map((i) => i.source))).toEqual(new Set(["journey"]));
      expect(b.length).toBeLessThanOrEqual(BATCH_SIZE.journey);
    }
  });
});

describe("the --notification-copy selector", () => {
  it("has every key, the inserted words and every reminder kind, in French and Spanish", () => {
    for (const lang of ["fr", "es"] as const) {
      const items = notificationItems(lang);
      const keys = items.map((i) => i.key);
      expect(keys).toContain(`${lang}:notification:streak.title`);
      expect(keys).toContain(`${lang}:notification:kinds`);
      expect(keys).toContain(`${lang}:notification:reminder/interview`);
      expect(new Set(keys).size).toBe(keys.length);
      expect(items.every((i) => i.variety === undefined)).toBe(true);
    }
  });

  it("has an item for EVERY shipped key: the fixture, the friends table and the server-only keys", () => {
    const shipped = shippedCopyKeys();
    expect(shipped).toContain("product.support.title");
    expect(shipped).toContain("product.support.body");
    expect(shipped).toContain("friends.gift.title");
    for (const lang of ["fr", "es"] as const) {
      const keys = new Set(notificationItems(lang).map((i) => i.key));
      for (const k of shipped)
        expect(keys.has(`${lang}:notification:${k}`), `${lang} ${k}`).toBe(true);
      const support = notificationItems(lang).find((i) => i.key.endsWith("product.support.body"))!;
      expect(support.text).toContain(
        lang === "fr" ? "Tu as une réponse dans l'Aide." : "Tienes una respuesta en Ayuda",
      );
    }
  });

  it("puts the real target-language string in front of the reviewer", () => {
    const fr = notificationItems("fr").find((i) => i.key.endsWith("streak.title"))!;
    expect(fr.text).toContain("Ta série de {streak} jours");
    const es = notificationItems("es").find((i) => i.key.endsWith("reminder/interview"))!;
    expect(es.text).toContain("{days}");
  });
});

describe("selectors", () => {
  it("are read from argv, in a fixed order, and nothing else selects", () => {
    expect(selectorsFromArgv(["--notification-copy", "--journeys"])).toEqual([
      "journeys",
      "notification-copy",
    ]);
    expect(selectorsFromArgv(["--run", "--seed", "1"])).toEqual([]);
    // --journeys-en is its own selector: it never selects the French and Spanish journeys, and --journeys never selects it.
    expect(selectorsFromArgv(["--journeys-en"])).toEqual(["journeys-en"]);
    expect(selectorsFromArgv(["--journeys"])).toEqual(["journeys"]);
    expect(SELECTORS).toEqual(["journeys", "journeys-en", "notification-copy"]);
  });

  it("choose only what was named", () => {
    expect(selectedItems("fr", ["journeys"]).every((i) => i.source === "journey")).toBe(true);
    expect(
      selectedItems("fr", ["notification-copy"]).every((i) => i.source === "notification"),
    ).toBe(true);
    expect(selectedItems("fr", []).length).toBe(0);
  });

  it("have a dry estimate under the owner's cap, with no key", () => {
    const work = (["fr", "es"] as const).flatMap((lang) =>
      batches(selectedItems(lang, ["journeys", "notification-copy"]), BATCH_SIZE).map((batch) => ({
        lang,
        batch,
      })),
    );
    const e = estimateCost(work, { prompt: 3, completion: 15 });
    expect(e.usd).toBeGreaterThan(0);
    expect(e.usd).toBeLessThan(1);
  });
});

describe("the --journeys-en selector (the English job interview, judged as British English)", () => {
  it("selects only English journey items, one header plus one per step, keyed so a report lists them", () => {
    const en = selectedItems("en", ["journeys-en"]);
    expect(en.map((i) => i.key)).toEqual([
      "en:journey:job-interview-en/header",
      ...jobInterviewEn.steps.map((s) => `en:journey:job-interview-en/${s.key}`),
    ]);
    expect(en.every((i) => i.lang === "en" && i.source === "journey")).toBe(true);
    // Named selectors only: --journeys alone gives English nothing, and --journeys-en gives French and Spanish nothing.
    expect(selectedItems("en", ["journeys"])).toEqual([]);
    expect(selectedItems("en", ["notification-copy"])).toEqual([]);
    expect(selectedItems("fr", ["journeys-en"])).toEqual([]);
    expect(selectedItems("es", ["journeys-en"])).toEqual([]);
  });

  it("puts every learner-facing string of the template in front of the reviewers", () => {
    const text = journeyItems("en")
      .map((i) => i.text)
      .join(" | ");
    for (const s of templateStrings(jobInterviewEn)) expect(text, s).toContain(s);
    expect(text).toContain("British English");
  });

  it("is judged with the British English rubric, not the French or Spanish teacher prompt", () => {
    const p = systemPrompt("en");
    expect(p).toContain("British English teacher");
    expect(p).toContain("job interview");
    expect(p).toContain("A2 to B1");
    expect(p).toMatch(/meaning line/);
    expect(p).toMatch(/salary figure/);
    expect(p).not.toMatch(
      /native (French|Spanish) teacher|tu\/vous|Latin American|European French/,
    );
    // The same reply format as the French and Spanish panel, so one parser reads it.
    expect(p).toContain('{"items":[{"key"');
    expect(systemPrompt("fr")).not.toContain("British English");
    // The English items carry no FR/ES variety.
    expect(batchVariety(journeyItems("en"))).toBeUndefined();
  });

  it("has a dry estimate under the owner's US$1 cap, with no key", () => {
    const work = batches(selectedItems("en", ["journeys-en"]), BATCH_SIZE).map((batch) => ({
      lang: "en" as const,
      batch,
    }));
    expect(work.length).toBeGreaterThan(0);
    const claude = estimateCost(work, { prompt: 3, completion: 15 });
    const mistral = estimateCost(work, { prompt: 2, completion: 6 });
    expect(claude.usd).toBeGreaterThan(0);
    expect((claude.usd + mistral.usd) * 1.5).toBeLessThan(1);
  });

  it("its report passes the approval gate: heading, lists every item, and the ai-panel record validates", () => {
    const items = selectedItems("en", ["journeys-en"]);
    const md = summaryMarkdown({
      title: "# AI review panel: journeys-en (2026-12-03)",
      date: "2026-12-03",
      seed: "1",
      reviewers: [
        { label: "Claude", model: "a", providers: [] },
        { label: "Mistral", model: "b", providers: [] },
      ],
      itemsByLang: { fr: 0, es: 0, en: items.length },
      combined: { bothDefect: [], disagree: [], bothOk: items.map((i) => i.key), missing: [] },
      costUsd: 0,
      textOf: () => "",
      reviewedKeys: items.map((i) => i.key),
    });
    expect(md).toContain(`Items: ${items.length} English.`);
    expect(aiPanelReportProblems(md, "job-interview-en")).toEqual([]);
    expect(aiPanelReportProblems(md, "spain-job")).not.toEqual([]);
    const approved = {
      ...structuredClone(jobInterviewEn),
      status: "approved" as const,
      review: {
        kind: "ai-panel" as const,
        report: "docs/content-review/job-interview-en-ai-panel.md",
        date: "2026-12-03",
      },
    };
    expect(validateTemplate(approved)).toEqual([]);
  });
});
