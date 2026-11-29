import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A learner may hold several ACTIVE rehearsals in one course, so no server code may assume there is "the" active one.
 * These guards read the source: the single-row loader is gone, nothing reads active rehearsals with maybeSingle, and
 * the routes that act on a rehearsal take its id from the request and check that row.
 */
const SRC = path.join(process.cwd(), "src");
const sources = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f))
  .map((f) => ({ file: f.replace(/\\/g, "/"), text: readFileSync(path.join(SRC, f), "utf8") }));
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const read = (file: string) => code(sources.find((s) => s.file === file)!.text);

describe("no code assumes one active rehearsal", () => {
  it("the single-row loader no longer exists anywhere in the source", () => {
    const users = sources
      .filter((s) => /\bloadActiveRehearsal\b/.test(code(s.text)))
      .map((s) => s.file);
    expect(users).toEqual([]);
  });

  it("the list loader is defined once, in rehearsals.server.ts, and used by the three readers", () => {
    expect(read("lib/rehearsals.server.ts")).toMatch(
      /export async function loadActiveRehearsals\(/,
    );
    for (const f of ["lib/learning-path.server.ts", "routes/api/rehearsal.ts"])
      expect(read(f), f).toMatch(/loadActiveRehearsals/);
  });

  it("nothing reads the active rehearsals of a course with maybeSingle (it errors on two rows)", () => {
    const bad = sources
      .filter((s) =>
        /from\("rehearsals"\)(?:(?!from\(")[\s\S]){0,400}?\.eq\("status",\s*"active"\)(?:(?!from\(")[\s\S]){0,200}?\.maybeSingle\(/.test(
          code(s.text),
        ),
      )
      .map((s) => s.file);
    expect(bad).toEqual([]);
  });

  it("the guard's own pattern does catch the shape it forbids", () => {
    const shape = `db.from("rehearsals").select("*").eq("user_id", u).eq("course", c).eq("status", "active").maybeSingle()`;
    expect(
      /from\("rehearsals"\)(?:(?!from\(")[\s\S]){0,400}?\.eq\("status",\s*"active"\)(?:(?!from\(")[\s\S]){0,200}?\.maybeSingle\(/.test(
        shape,
      ),
    ).toBe(true);
  });
});

describe("the routes that act on one rehearsal name it by id and check THAT row", () => {
  it("the chat reads the requested id for this learner and refuses one that is not active", () => {
    const chat = read("lib/rehearsal-chat.server.ts");
    expect(chat).toMatch(
      /\.from\("rehearsals"\)[\s\S]{0,120}\.eq\("id", id\)[\s\S]{0,80}\.eq\("user_id", args\.userId\)/,
    );
    expect(chat).toMatch(/row\.status !== "active"[\s\S]{0,40}rehearsal_closed/);
  });

  it("the recap reads the rehearsal named by the call, for this learner", () => {
    const recap = read("routes/api/call-recap.ts");
    expect(recap).toMatch(
      /\.from\("rehearsals"\)[\s\S]{0,100}\.eq\("id", rehearsalId\)[\s\S]{0,60}\.eq\("user_id", userId\)/,
    );
  });

  it("every rehearsal write RPC in the route is addressed by the id in the request", () => {
    const route = read("routes/api/rehearsal.ts");
    for (const fn of ["move_rehearsal", "close_rehearsal", "cancel_rehearsal", "adjust_rehearsal"])
      expect(route, fn).toMatch(new RegExp(`rpc\\("${fn}",\\s*\\{[^}]*_id: body\\.id`));
  });
});
