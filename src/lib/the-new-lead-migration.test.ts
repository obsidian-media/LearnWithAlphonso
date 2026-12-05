import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const FILE = "20261214100000_seed_the_new_lead_stories.sql";
const sql = readFileSync(path.join(process.cwd(), "supabase/migrations", FILE), "utf8");

type Ending = { id: string; title: string; quality: string; wrap: string };
type Option = { label: string; goto: string; clue: boolean };
type Node = {
  art?: string;
  segments: string[];
  next?: string;
  choice?: { prompt: string; options: Option[] };
  ending?: Ending;
};
interface Row {
  slug: string;
  title: string;
  sortOrder: number;
  level: string;
  conflictClause: boolean;
  nodes: { start: string; map: Record<string, Node> };
}

const rows: Row[] = [...sql.matchAll(/INSERT INTO public\.stories[\s\S]*?ON CONFLICT[^;]*;/g)].map(
  (m) => {
    const block = m[0];
    const head = /SELECT 'en', l\.id, '([^']+)', '((?:[^']|'')+)'/.exec(block)!;
    return {
      slug: head[1],
      title: head[2].replace(/''/g, "'"),
      sortOrder: Number(/\$nodes\$::jsonb, (\d+), false, false, NULL/.exec(block)![1]),
      level: /l\.id = '([^']+)'/.exec(block)![1],
      conflictClause: /ON CONFLICT \(course, slug\) DO NOTHING;$/.test(block),
      nodes: JSON.parse(/\$nodes\$\n([\s\S]*?)\n\$nodes\$/.exec(block)![1]),
    };
  },
);

const gotos = (n: Node) => [
  ...(n.next ? [n.next] : []),
  ...(n.choice?.options ?? []).map((o) => o.goto),
];

describe("The New Lead seed", () => {
  it("seeds 8 English stories, hidden, sort_order 201-208, B2 then C1, idempotent", () => {
    expect(rows.map((r) => r.sortOrder)).toEqual([201, 202, 203, 204, 205, 206, 207, 208]);
    expect(rows.map((r) => r.level)).toEqual(["B2", "B2", "B2", "B2", "C1", "C1", "C1", "C1"]);
    expect(new Set(rows.map((r) => r.slug)).size).toBe(8);
    for (const r of rows) expect(r.slug).toMatch(/^nl-[a-z-]+$/);
    for (const r of rows) expect(r.conflictClause, r.slug).toBe(true);
    const code = sql.replace(/--[^\n]*/g, "");
    expect(code).not.toMatch(/published\s*=\s*true/i);
    expect((code.match(/false, false, NULL/g) ?? []).length).toBe(8);
  });

  it("every goto resolves and every node is reachable from the start", () => {
    for (const r of rows) {
      const map = r.nodes.map;
      const seen = new Set<string>();
      const stack = [r.nodes.start];
      while (stack.length) {
        const id = stack.pop()!;
        if (seen.has(id)) continue;
        seen.add(id);
        for (const g of gotos(map[id]!)) {
          expect(map[g], `${r.slug}: ${id} -> ${g}`).toBeDefined();
          stack.push(g);
        }
      }
      expect([...seen].sort(), r.slug).toEqual(Object.keys(map).sort());
    }
  });

  it("gives every reader exactly three choices on every path, with one skilful option per choice", () => {
    for (const r of rows) {
      const counts: number[] = [];
      const walk = (id: string, n: number) => {
        const node = r.nodes.map[id]!;
        if (node.ending) return void counts.push(n);
        if (node.next) return walk(node.next, n);
        expect(node.choice!.options.filter((o) => o.clue).length, `${r.slug}/${id}`).toBe(1);
        for (const o of node.choice!.options) walk(o.goto, n + 1);
      };
      walk(r.nodes.start, 0);
      expect(new Set(counts), r.slug).toEqual(new Set([3]));
    }
  });

  it("has one good, one ok and one lesser ending in every story", () => {
    for (const r of rows) {
      const q = Object.values(r.nodes.map)
        .filter((n) => n.ending)
        .map((n) => n.ending!.quality)
        .sort();
      expect(q, r.slug).toEqual(["good", "lesser", "ok"]);
    }
  });

  it("points every node at its own story's art folder", () => {
    for (const r of rows)
      for (const n of Object.values(r.nodes.map))
        expect(n.art, r.slug).toMatch(new RegExp(`^en/${r.slug}/n([1-9]|10)-[a-z0-9-]+\\.jpg$`));
  });

  it("keeps the earlier series' cast out and titles short", () => {
    const text = JSON.stringify(rows.map((r) => r.nodes));
    for (const name of ["Mona", "Maya", "Alphonso", "Hector", "Priya", "Mr. Alder"])
      expect(text).not.toContain(name);
    expect(Math.max(...rows.map((r) => r.title.length))).toBeLessThanOrEqual(28);
  });
});
