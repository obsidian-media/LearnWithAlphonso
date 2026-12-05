import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The database functions that call the web app must post to the apex host: the old host redirects, and a redirect
 * strips the auth header. Each check reads the NEWEST migration that defines the function, so an older migration
 * still naming the old host cannot satisfy it.
 */
const DIR = path.join(process.cwd(), "supabase/migrations");
const FILES = readdirSync(DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort();

function newestDefinition(fn: string): { file: string; body: string } {
  const re = new RegExp(`CREATE (OR REPLACE )?FUNCTION public\\.${fn}\\(`, "i");
  const file = [...FILES].reverse().find((f) => re.test(readFileSync(path.join(DIR, f), "utf8")));
  if (!file) throw new Error(`no migration defines ${fn}`);
  const text = readFileSync(path.join(DIR, file), "utf8");
  const start = text.search(re);
  const end = text.indexOf("\n$$;", start);
  return { file, body: text.slice(start, end) };
}

const CASES: [string, string][] = [
  ["notify_content_report", "/api/internal/report-notify"],
  ["run_maintenance_sweep", "/api/internal/maintenance"],
  ["support_queue_staff_reply", "/api/internal/support-notify"],
];

describe("internal calls from the database use the apex host", () => {
  for (const [fn, route] of CASES) {
    it(`${fn} posts to https://learnwithalphonso.com${route}`, () => {
      const { body } = newestDefinition(fn);
      expect(body).toContain(`url := 'https://learnwithalphonso.com${route}'`);
      expect(body).not.toContain("alphonsoecosystem");
    });
  }

  it("would catch the old migrations, which still name the old host", () => {
    const old = readFileSync(path.join(DIR, "20261128110000_prune_cron_run_details.sql"), "utf8");
    expect(old).toContain("learn.alphonsoecosystem.app");
  });
});
