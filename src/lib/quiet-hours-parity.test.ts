import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { POLICY } from "./notification-policy";

/**
 * Quiet hours and the daily cap are the same rule on the web, iPhone and Android. iPhone says it in Settings, built from
 * its own numbers (`NotificationPolicy.quietHoursLine`), so those numbers must be the other two platforms' too, and the
 * sentence they make is the one a learner reads.
 */
const text = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const swift = text(
  "ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/NotificationPolicy.swift",
);
const kotlin = text(
  "android/LearnWithAlphonso/core/src/main/kotlin/com/obsidianmedia/learnwithalphonso/core/logic/NotificationPolicy.kt",
);
const mins = (expr: string) => {
  const m = expr.match(/(\d+)\s*\*\s*60(?:\s*\+\s*(\d+))?/);
  expect(m, expr).not.toBeNull();
  return Number(m![1]) * 60 + Number(m![2] ?? 0);
};

describe("quiet hours and the daily cap agree on all three platforms", () => {
  it("quiet start, quiet end and the daily cap are the same numbers", () => {
    const sw = (name: string) => swift.match(new RegExp(`static let ${name} = ([^\n]+)`))![1];
    const kt = (name: string) => kotlin.match(new RegExp(`const val ${name} = ([^\n]+)`))![1];
    expect(mins(sw("quietStart"))).toBe(POLICY.QUIET_START);
    expect(mins(kt("QUIET_START"))).toBe(POLICY.QUIET_START);
    expect(mins(sw("quietEnd"))).toBe(POLICY.QUIET_END);
    expect(mins(kt("QUIET_END"))).toBe(POLICY.QUIET_END);
    expect(Number(sw("dailyCap"))).toBe(POLICY.DAILY_CAP);
    expect(Number(kt("DAILY_CAP"))).toBe(POLICY.DAILY_CAP);
  });

  it("the sentence iPhone builds from them is the one Settings shows", () => {
    const clock = (m: number) => {
      const h = Math.floor(m / 60);
      const mm = m % 60;
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${h12}${mm === 0 ? "" : `:${String(mm).padStart(2, "0")}`} ${h < 12 ? "am" : "pm"}`;
    };
    const line = `Quiet hours: ${clock(POLICY.QUIET_START)} to ${clock(POLICY.QUIET_END)}. No reminders then. At most ${POLICY.DAILY_CAP} a day.`;
    expect(line).toBe("Quiet hours: 9:30 pm to 8 am. No reminders then. At most 2 a day.");
    expect(swift).toContain(
      String.raw`"Quiet hours: \(clockText(minute: quietStart)) to \(clockText(minute: quietEnd)). No reminders then. At most \(dailyCap) a day."`,
    );
  });
});
