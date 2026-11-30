import { describe, expect, it } from "vitest";
import { clientKey, createWindowLimiter } from "./public-read-limit";

describe("createWindowLimiter", () => {
  it("allows max calls in a window, refuses the next, and starts again when the window ends", () => {
    let t = 1000;
    const l = createWindowLimiter({ max: 2, windowMs: 1000, now: () => t });
    expect(l.allow("a")).toBe(true);
    expect(l.allow("a")).toBe(true);
    expect(l.allow("a")).toBe(false);
    expect(l.retryAfter("a")).toBe(1);
    t += 999;
    expect(l.allow("a")).toBe(false);
    t += 1;
    expect(l.allow("a")).toBe(true);
  });

  it("counts each key on its own", () => {
    const l = createWindowLimiter({ max: 1, windowMs: 1000, now: () => 0 });
    expect(l.allow("a")).toBe(true);
    expect(l.allow("b")).toBe(true);
    expect(l.allow("a")).toBe(false);
  });

  it("never holds more than maxKeys, however many addresses call", () => {
    const l = createWindowLimiter({ max: 1, windowMs: 60_000, maxKeys: 50, now: () => 0 });
    for (let i = 0; i < 5000; i++) l.allow(`ip-${i}`);
    // The oldest were dropped to make room, so the newest is still counted and the first is forgotten.
    expect(l.allow("ip-4999")).toBe(false);
    expect(l.allow("ip-0")).toBe(true);
  });
});

describe("clientKey", () => {
  it("prefers x-real-ip, then the first x-forwarded-for entry, and is bounded", () => {
    expect(clientKey(new Headers({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }))).toBe(
      "1.2.3.4",
    );
    expect(clientKey(new Headers({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" }))).toBe("5.6.7.8");
    expect(clientKey(new Headers())).toBe("unknown");
    expect(clientKey(new Headers({ "x-real-ip": "x".repeat(500) })).length).toBe(64);
  });
});
