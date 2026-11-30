import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

async function zone(db: PGlite): Promise<string> {
  const r = await db.query<{ TimeZone: string }>("SHOW timezone");
  return r.rows[0].TimeZone;
}

describe("PGlite test databases are pinned to UTC", () => {
  it("new PGlite()", async () => {
    const db = new PGlite();
    expect(await zone(db)).toBe("UTC");
    await db.close();
  });

  it("await PGlite.create()", async () => {
    const db = await PGlite.create();
    expect(await zone(db)).toBe("UTC");
    await db.close();
  });
});
