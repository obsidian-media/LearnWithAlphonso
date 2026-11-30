import { describe, expect, it } from "vitest";
import { parseKeyFile, redact } from "./key";

// Fake values only: nothing here is a real key.
const FAKE = "sk-or-v1-FAKEFAKEFAKEFAKE0123";

describe("parseKeyFile", () => {
  it("takes the first non-empty line: bare, prefixed or quoted", () => {
    expect(parseKeyFile(`${FAKE}\n`)).toEqual({ key: FAKE });
    expect(parseKeyFile(`\n\r\n  ${FAKE}  \r\nsecond-line-value\n`)).toEqual({ key: FAKE });
    expect(parseKeyFile(`OPENROUTER_API_KEY=${FAKE}`)).toEqual({ key: FAKE });
    expect(parseKeyFile(`OPENROUTER_API_KEY = "${FAKE}"`)).toEqual({ key: FAKE });
  });

  it("refuses an empty file and a first line that is not a token, without quoting it", () => {
    for (const raw of ["", "  \n\n"])
      expect(parseKeyFile(raw)).toEqual({ error: "the key file is empty" });
    for (const raw of [
      `my key is ${FAKE}`,
      `${FAKE} extra`,
      `https://x.test/${FAKE}`,
      `${FAKE};rm`,
    ]) {
      const r = parseKeyFile(raw);
      expect("error" in r).toBe(true);
      expect(JSON.stringify(r)).not.toContain("FAKEFAKE");
    }
  });
});

describe("redact", () => {
  it("removes every occurrence of the key from an error or a reply", () => {
    const text = `401 bad key ${FAKE} and again ${FAKE}!`;
    const out = redact(text, FAKE);
    expect(out).not.toContain(FAKE);
    expect(out).toBe("401 bad key [redacted] and again [redacted]!");
  });

  it("leaves text alone when there is nothing to hide", () => {
    expect(redact("plain", FAKE)).toBe("plain");
    expect(redact("abc", "")).toBe("abc");
  });
});
