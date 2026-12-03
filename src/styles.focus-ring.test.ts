import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * One keyboard focus ring for the whole app. Before it, only the desktop rail had the branded 2px ring and every
 * control in the page got the browser's thin default one. The rule is in the base layer with :where(), so a control's
 * own focus-visible: utility (the rail's, a text field's) still wins.
 */
/** The text of the first `@layer base { ... }` block, by brace counting (so a rule elsewhere in the file cannot satisfy it). */
function baseLayer(css: string): string {
  const start = css.indexOf("@layer base");
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error("unterminated @layer base");
}

describe("styles.css focus ring", () => {
  const css = readFileSync("src/styles.css", "utf8");
  const base = baseLayer(css);

  it("gives links, buttons and switches the 2px choice-colour ring with an offset, in the base layer", () => {
    const rule = /:where\(([^)]*)\):focus-visible\s*\{([^}]*)\}/.exec(base);
    expect(rule).not.toBeNull();
    const [, selectors, body] = rule!;
    for (const s of ["a[href]", "button", '[role="tab"]', '[role="switch"]']) {
      expect(selectors).toContain(s);
    }
    expect(body).toMatch(/outline:\s*2px solid var\(--c-choice\)/);
    expect(body).toMatch(/outline-offset:\s*2px/);
  });

  it("is not satisfied by the same rule written outside the base layer", () => {
    const outside = css.replace(base, "");
    expect(/:where\([^)]*\):focus-visible/.test(outside)).toBe(false);
  });
});
