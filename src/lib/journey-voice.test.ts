import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JOURNEYS } from "@/data/journeys/journeys";
import { journeyFieldFor } from "./rehearsals.server";
import { journeySpokenLines, journeyVoice } from "./journey-voice";
import { isCacheableSpokenLine, normalizeSpokenLine } from "./tts-cache";
import { DEFAULT_VOICES, VOICE_CATALOG, isAllowedVoice } from "./voice-catalog";

const row = (id: string) => ({
  journey_id: "j1",
  journey_step: JOURNEYS.find((t) => t.id === id)!.steps[0].key,
});

describe("the voice a journey asks for", () => {
  it("spain-job gets a Spain-accent catalogue voice", () => {
    const v = journeyFieldFor(row("spain-job"), "spain-job")!.defaultVoice;
    const voice = VOICE_CATALOG.find((x) => x.id === v);
    expect(voice?.accent).toBe("Spain");
    expect(isAllowedVoice("es", v)).toBe(true);
  });
  it("quebec-move gets no voice of its own: no Québec voice exists in the catalogue", () => {
    expect(journeyFieldFor(row("quebec-move"), "quebec-move")!.defaultVoice).toBeNull();
    const french = VOICE_CATALOG.filter((v) => v.course === "fr");
    expect(french.length).toBeGreaterThan(0);
    expect(french.every((v) => v.accent === "French")).toBe(true);
  });
  it("no copy claims a Québec accent", () => {
    const copy = readFileSync(
      new URL("../../tests/fixtures/journey-copy.json", import.meta.url),
      "utf8",
    );
    const templates = JSON.stringify(
      JOURNEYS.map(({ title, blurb, steps }) => ({
        title,
        blurb,
        steps: steps.map((s) => ({ title: s.title, note: s.kind === "rehearsal" ? s.note : "" })),
      })),
    );
    for (const text of [copy, templates]) {
      expect(text).not.toMatch(/qu[ée]b[ée]c(ois)?\s+(accent|voice)/i);
      expect(text).not.toMatch(/(accent|voice)\s+(of|from)\s+qu[ée]bec/i);
    }
  });
});

describe("journeyVoice", () => {
  const spain = "aura-2-alvaro-es";
  it("an explicit allowed choice always wins", () => {
    expect(journeyVoice({ alphonso: { es: "aura-2-javier-es" } }, "alphonso", "es", spain)).toBe(
      "aura-2-javier-es",
    );
  });
  it("no choice: the journey's voice", () => {
    expect(journeyVoice({}, "alphonso", "es", spain)).toBe(spain);
  });
  it("a missing or unknown journey voice falls back to the learner's own voice, never nothing", () => {
    for (const bad of [null, undefined, "", "aura-2-nobody-es", "aura-2-agathe-fr"]) {
      expect(journeyVoice({}, "alphonso", "es", bad)).toBe(DEFAULT_VOICES.alphonso.es);
    }
    expect(journeyVoice({ alphonso: { fr: "aura-2-agathe-fr" } }, "alphonso", "fr", null)).toBe(
      "aura-2-agathe-fr",
    );
  });
  it("Hector keeps Hector's voice: the journey voice is never applied to the Pro character", () => {
    // A voice that is not Hector's own default, so applying it would show.
    const other = "aura-2-agustina-es";
    expect(other).not.toBe(DEFAULT_VOICES.hector.es);
    expect(journeyVoice({}, "hector", "es", other)).toBe(DEFAULT_VOICES.hector.es);
  });
});

describe("journeySpokenLines", () => {
  const expected = new Set<string>();
  for (const t of JOURNEYS.filter((j) => j.status === "approved"))
    for (const s of t.steps)
      if (s.kind === "rehearsal") {
        expected.add(s.content.opener);
        for (const p of s.content.keyPhrases) expected.add(p.text);
      }
  it("holds every opener and key phrase of every registered template, each once", () => {
    const lines = journeySpokenLines();
    expect(expected.size).toBeGreaterThan(10);
    expect(new Set(lines).size).toBe(lines.length);
    expect(new Set(lines)).toEqual(expected);
  });
  it("includes the English job interview now it is approved, and skips a draft", () => {
    const en = JOURNEYS.find((t) => t.id === "job-interview-en")!;
    expect(en.status).toBe("approved");
    const lines = new Set(journeySpokenLines());
    const opener = en.steps[0].kind === "rehearsal" ? en.steps[0].content.opener : "";
    expect(opener).not.toBe("");
    expect(lines.has(opener)).toBe(true);
    // Mutation on the right axis: the same template as a draft is skipped.
    const asDraft = { ...en, status: "draft" as const, review: null };
    expect(journeySpokenLines([asDraft])).toEqual([]);
  });
  it("all of them are cacheable; a learner's own words are not", () => {
    for (const l of journeySpokenLines()) expect(isCacheableSpokenLine(l)).toBe(true);
    const first = normalizeSpokenLine(journeySpokenLines()[0]);
    expect(isCacheableSpokenLine(first + " Maria")).toBe(false);
  });
});
