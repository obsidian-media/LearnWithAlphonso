import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const copy = JSON.parse(
  readFileSync(new URL("../../tests/fixtures/journey-copy.json", import.meta.url), "utf8"),
) as Record<string, string>;
const entries = Object.entries(copy);

// The anti-goals as words: no readiness score, no "late" state, no streak or catch-up pressure, no "rest day".
// "scores" appears only in the two lines that PROMISE there are none (the home footer and the share page's list of what
// is never included), so those two keys, and only those, may use the word.
const MAY_NAME_SCORES = new Set(["home_footer_no_scores", "share_never_included"]);
const BANNED: [string, RegExp][] = [
  ["Rest day", /rest day/i],
  ["late", /\blate\b/i],
  ["behind", /\bbehind\b/i],
  ["ready", /\bready\b/i],
  ["score", /\bscores?\b/i],
  ["percent", /%|\bpercent\b/i],
  ["streak", /\bstreaks?\b/i],
  ["countdown", /\bcountdown\b|\bhurry\b|\blimited\b/i],
  ["em dash", /—/],
  ["en dash", /–/],
];

describe("journey-copy.json", () => {
  it("is a flat map of non-empty English strings", () => {
    expect(entries.length).toBeGreaterThan(80);
    for (const [k, v] of entries) {
      expect(typeof v, k).toBe("string");
      expect(v.trim(), k).not.toBe("");
      expect(v, k).toBe(v.trim());
    }
  });

  it.each(BANNED)("no value says %s", (name, re) => {
    for (const [k, v] of entries) {
      if (name === "score" && MAY_NAME_SCORES.has(k)) continue;
      expect(v, `${k} contains ${name}`).not.toMatch(re);
    }
  });

  it("the two score-free promises still exist, so the allowance is not dead", () => {
    for (const k of MAY_NAME_SCORES) expect(copy[k]).toMatch(/scores/);
  });

  it("holds the exact wording the spec pins", () => {
    expect(copy.home_nothing_due).toBe("Nothing due today");
    expect(copy.date_passed).toBe("That date has passed. Pick a date from today on.");
    expect(copy.date_not_sure_note).toBe(
      "No problem. We keep the steps in order, without dates, and ask again when you know.",
    );
    expect(copy.date_compressed).toBe(
      "Your date is close, so the first steps sit in the same weeks. Nothing is skipped.",
    );
    expect(copy.paywall_journey_pro_title).toBe(
      "Your first step is free. The rest of {title} is part of Pro.",
    );
    expect(copy.paywall_journey_pro_bullet_3).toBe("Cancel any time. Your first step stays yours.");
    expect(copy.paywall_journey_free_used_title).toBe(
      "Your free step is used. To practise it again you need Pro.",
    );
    expect(copy.home_no_advice).toBe(
      "Journeys practise the conversation. They do not give housing, legal, medical or immigration advice.",
    );
    expect(copy.end_confirm).toBe(
      "Your steps and notes stay in your history. Your share link stops working.",
    );
    expect(copy.share_view_footer).toMatch(/Tutors in the app are AI/);
    expect(copy.ai_label).toBe("Tutors are AI");
  });

  it("has an error message for every refusal the journey API can answer (spec 9.2 and 9.3)", () => {
    for (const code of [
      "journey_exists",
      "invalid_date",
      "unknown_template",
      "step_not_next",
      "step_already_open",
      "unfinished_step",
      "journey_owned",
      "journey_dated",
      "invalid_label",
      "blocked_text",
      "retry",
      "not_found",
    ]) {
      expect(copy[`error_${code}`], code).toBeTruthy();
    }
  });

  it("every placeholder is a known {word} and every brace is closed", () => {
    const known = new Set([
      "n",
      "title",
      "done",
      "total",
      "course",
      "variety",
      "label",
      "step",
      "date",
      "role",
      "stage",
      "time",
      "stages",
      "steps",
    ]);
    for (const [k, v] of entries) {
      expect(v.replace(/\{[a-z]+\}/g, ""), k).not.toMatch(/[{}]/);
      for (const m of v.matchAll(/\{([a-z]+)\}/g))
        expect(known.has(m[1]), `${k} {${m[1]}}`).toBe(true);
    }
  });
});
