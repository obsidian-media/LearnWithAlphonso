import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  copyFor,
  copyLanguage,
  FRIEND_COPY,
  productKeys,
  SERVER_ONLY_COPY,
  friendKeys,
} from "../../supabase/functions/_shared/notification-copy";

/**
 * The Edge Functions cannot import tests/fixtures, so supabase/functions/_shared/notification-copy.ts keeps the friends
 * strings by hand. This holds that table word for word equal to the contract fixture: change one side alone and this fails.
 */
const fixture = JSON.parse(
  readFileSync(path.join(process.cwd(), "tests/fixtures/notification-copy.json"), "utf8"),
) as { keys: Record<string, { params: string[]; en: string; fr: string; es: string }> };

const friendKeysInFixture = Object.keys(fixture.keys).filter((k) => k.startsWith("friends."));

describe("server copy for the friends pushes", () => {
  it("holds exactly the fixture's friends keys, in English, French and Spanish, word for word", () => {
    expect(Object.keys(FRIEND_COPY).sort()).toEqual([...friendKeysInFixture].sort());
    for (const key of friendKeysInFixture) {
      for (const lang of ["en", "fr", "es"] as const) {
        expect(FRIEND_COPY[key]![lang], `${key} ${lang}`).toBe(fixture.keys[key]![lang]);
      }
    }
  });

  it("no friends key takes a parameter, so no friend's name can ever be filled in", () => {
    for (const key of friendKeysInFixture) {
      expect(fixture.keys[key]!.params, key).toEqual([]);
      for (const lang of ["en", "fr", "es"] as const)
        expect(FRIEND_COPY[key]![lang]).not.toMatch(/[{}]/);
    }
  });

  it("the nudge says exactly what the owner confirmed on 2026-11-28", () => {
    expect(copyFor("friends.nudge.title", "en")).toBe("A friend is cheering you on");
  });

  it("every push type the gate knows has a title key and a body key in the table", () => {
    for (const type of ["gift", "duel", "nudge", "overtake"]) {
      const k = friendKeys(type);
      expect(copyFor(k.titleKey, "en"), k.titleKey).not.toBeNull();
      expect(copyFor(k.bodyKey, "en"), k.bodyKey).not.toBeNull();
    }
  });

  it("an unknown key is null, and an unknown language falls back to English", () => {
    expect(copyFor("friends.unknown.title", "en")).toBeNull();
    expect(copyLanguage("de")).toBe("en");
    expect(copyLanguage(undefined)).toBe("en");
    expect(copyLanguage("fr")).toBe("fr");
  });

  it("the keys the database queues are keys this table holds", () => {
    const sql = readFileSync(
      path.join(process.cwd(), "supabase/migrations/20261204120000_notification_gate.sql"),
      "utf8",
    );
    // enqueue_friend_push builds 'friends.' || type || '.title' and '.body' for gift and duel.
    expect(sql).toContain("'friends.' || _type || '.title'");
    for (const type of ["gift", "duel"]) {
      expect(FRIEND_COPY[`friends.${type}.title`]).toBeDefined();
      expect(FRIEND_COPY[`friends.${type}.body`]).toBeDefined();
    }
  });

  it("the support-reply keys are server-only: not in the shared fixture, no placeholder, no exclamation mark, all three languages", () => {
    const k = productKeys();
    for (const key of [k.titleKey, k.bodyKey]) {
      expect(fixture.keys[key], key).toBeUndefined();
      for (const lang of ["en", "fr", "es"] as const) {
        const text = SERVER_ONLY_COPY[key]![lang];
        expect(text.length, `${key} ${lang}`).toBeGreaterThan(0);
        expect(text).not.toMatch(/[{}!]/);
        expect(copyFor(key, lang)).toBe(text);
      }
    }
    expect(Object.keys(SERVER_ONLY_COPY).sort()).toEqual([k.bodyKey, k.titleKey].sort());
  });
});
