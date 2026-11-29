import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REMINDERS_ON_PHONE_NOTE } from "@/lib/rehearsal-copy";

describe("Settings: where reminders arrive", () => {
  it("the one-line note is the app's own words and Settings shows it", () => {
    expect(REMINDERS_ON_PHONE_NOTE).toBe("Reminders arrive on the iPhone and Android app.");
    const source = readFileSync(new URL("./ProfileSettings.tsx", import.meta.url), "utf8");
    expect(source).toContain("{REMINDERS_ON_PHONE_NOTE}");
    expect(source).toContain("<Overline>Reminders</Overline>");
  });
});
