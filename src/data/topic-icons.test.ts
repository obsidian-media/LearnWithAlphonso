import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COURSES, getCourse } from "./courses";
import { TOPIC_ICON_FALLBACK, topicIconSlug, topicIconSrc } from "./topic-icons";

describe("topic icons for Learn's climbing map", () => {
  it("picks the icon of the topic from the lesson's title, its coverage or its unit", () => {
    expect(topicIconSlug({ title: "Saying Hello", subtitle: "Common greetings" })).toBe(
      "waving_hand",
    );
    expect(topicIconSlug({ title: "At Work", subtitle: "Common workplace verbs" })).toBe(
      "briefcase",
    );
    expect(topicIconSlug({ title: "Morning Habits", subtitle: "Present simple" })).toBe(
      "hot_beverage",
    );
    expect(topicIconSlug({ title: "Asking for Directions", subtitle: "Getting around" })).toBe(
      "compass",
    );
    // A terse title is read with its unit.
    expect(topicIconSlug({ title: "Part 2" }, "At the Doctor")).toBe("stethoscope");
  });

  it("a lesson no rule knows wears the books, never a blank", () => {
    expect(TOPIC_ICON_FALLBACK).toBe("books");
    expect(topicIconSlug({ title: "Zzz", subtitle: "Qqq" }, "Xxx")).toBe("books");
    expect(topicIconSlug({ title: "" })).toBe("books");
  });

  it("does not match a word only because it starts with two letters of a rule (hi, ill)", () => {
    expect(topicIconSlug({ title: "History" })).toBe("books");
    expect(topicIconSlug({ title: "Illustrations" })).toBe("books");
  });

  it("every icon the rules can return exists in public/icons3d, for every lesson of every course", () => {
    const seen = new Set<string>();
    for (const c of COURSES)
      for (const u of getCourse(c.id).curriculum)
        for (const l of u.lessons) seen.add(topicIconSlug(l, u.title));
    expect(seen.size).toBeGreaterThan(3);
    for (const slug of seen) expect(existsSync(`public${topicIconSrc(slug)}`), slug).toBe(true);
    // The badges and the reward the map draws are there too.
    for (const slug of ["check_mark_button", "locked", "trophy"])
      expect(existsSync(`public${topicIconSrc(slug)}`), slug).toBe(true);
  });
});
