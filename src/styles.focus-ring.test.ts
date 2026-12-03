import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * One keyboard focus ring for the whole app. Before it, only the desktop rail had the branded 2px ring and every
 * control in the page got the browser's thin default one. The rule is in the base layer with :where(), so a control's
 * own focus-visible: utility (the rail's, a text field's) still wins.
 */
describe("styles.css focus ring", () => {
  const css = readFileSync("src/styles.css", "utf8");

  it("gives links, buttons and switches the 2px choice-colour ring with an offset", () => {
    const rule = /:where\(([^)]*)\):focus-visible\s*\{([^}]*)\}/.exec(css);
    expect(rule).not.toBeNull();
    const [, selectors, body] = rule!;
    for (const s of ["a[href]", "button", '[role="tab"]', '[role="switch"]']) {
      expect(selectors).toContain(s);
    }
    expect(body).toMatch(/outline:\s*2px solid var\(--c-choice\)/);
    expect(body).toMatch(/outline-offset:\s*2px/);
  });

  it("lives in the base layer, below every utility", () => {
    const base = css.slice(css.indexOf("@layer base"));
    expect(base).toContain(":focus-visible");
  });
});
