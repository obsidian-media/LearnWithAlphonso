import { afterEach, describe, expect, it, vi } from "vitest";
import { journeyPreviewFor, journeysEnabledFor } from "./journeys-flag";
import { makeFakeDb } from "./journeys-test-db";

afterEach(() => vi.unstubAllEnvs());
const on = () => vi.stubEnv("REHEARSALS_ENABLED", "true");

describe("journeysEnabledFor", () => {
  it('is on only for the exact value "true" of JOURNEYS_ENABLED', async () => {
    on();
    const { db } = makeFakeDb();
    for (const v of ["", "1", "True", "TRUE", "yes", " true"]) {
      vi.stubEnv("JOURNEYS_ENABLED", v);
      expect(await journeysEnabledFor(db, "u1"), `value ${JSON.stringify(v)}`).toBe(false);
    }
    vi.stubEnv("JOURNEYS_ENABLED", "true");
    expect(await journeysEnabledFor(db, "u1")).toBe(true);
  });

  it("needs rehearsals on for the account: the global switch off, or the account switched off, wins", async () => {
    vi.stubEnv("JOURNEYS_ENABLED", "true");
    const fake = makeFakeDb();
    // Rehearsals globally off.
    vi.stubEnv("REHEARSALS_ENABLED", "");
    expect(await journeysEnabledFor(fake.db, "u1")).toBe(false);
    // On globally but this account is in rehearsals_off.
    on();
    fake.tables.rehearsals_off.push({ user_id: "u-off" });
    expect(await journeysEnabledFor(fake.db, "u-off")).toBe(false);
    expect(await journeysEnabledFor(fake.db, "u1")).toBe(true);
  });

  it("is on for a preview account while the global flag is off, but never when rehearsals are off for it", async () => {
    on();
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "u-prev, u-off ,");
    const fake = makeFakeDb();
    fake.tables.rehearsals_off.push({ user_id: "u-off" });
    expect(await journeysEnabledFor(fake.db, "u-prev")).toBe(true);
    expect(await journeysEnabledFor(fake.db, "u-other")).toBe(false);
    expect(await journeysEnabledFor(fake.db, "u-off")).toBe(false);
  });

  it("fails closed: a failed or throwing read of the account switch answers off", async () => {
    on();
    vi.stubEnv("JOURNEYS_ENABLED", "true");
    const fake = makeFakeDb();
    fake.failRead.add("rehearsals_off");
    expect(await journeysEnabledFor(fake.db, "u1")).toBe(false);
    const throwing = {
      from: () => {
        throw new Error("down");
      },
    };
    expect(await journeysEnabledFor(throwing, "u1")).toBe(false);
  });
});

describe("journeyPreviewFor", () => {
  it("matches a whole account id in the comma list, never a part of one, and an empty list is nobody", () => {
    expect(journeyPreviewFor("u1")).toBe(false);
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", "abc-123,def-456");
    expect(journeyPreviewFor("abc-123")).toBe(true);
    expect(journeyPreviewFor("abc")).toBe(false);
    expect(journeyPreviewFor("")).toBe(false);
    vi.stubEnv("JOURNEYS_PREVIEW_USER_IDS", ",,");
    expect(journeyPreviewFor("")).toBe(false);
  });
});
