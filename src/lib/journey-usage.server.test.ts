import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  JOURNEY_USAGE_EVENT_NAMES,
  KNOWN_OPS_EVENTS,
  OPS_EVENT_THRESHOLDS,
  opsStatus,
  thresholdFor,
} from "./ops-events-config";

const h = vi.hoisted(() => ({ rows: [] as unknown[][] }));
vi.mock("./ops-events.server", () => ({
  OPS_EVENT_SUCCESS_PATH_TIMEOUT_MS: 500,
  recordOpsEvent: async (...args: unknown[]) => {
    h.rows.push(args);
  },
}));

const { JOURNEY_USAGE_EVENTS, journeyUsageDetail, recordJourneyUsage } =
  await import("./journey-usage.server");

beforeEach(() => {
  h.rows = [];
});

describe("journey usage counts", () => {
  it("writes the event and ONE closed-list label, with no account and the short success-path wait", async () => {
    await recordJourneyUsage("journey_started", { course: "fr" });
    await recordJourneyUsage("journey_ended", { reason: "finished" });
    await recordJourneyUsage("journey_date", { mode: "not_sure" });
    await recordJourneyUsage("journey_step_started", { position: "3" });
    await recordJourneyUsage("journey_step_finished", { position: "8" });
    await recordJourneyUsage("journey_paywall", { reason: "journey_free_used" });
    await recordJourneyUsage("journey_share", { action: "expired_viewed" });
    expect(h.rows).toEqual([
      ["journey_started", { course: "fr" }, null, 500],
      ["journey_ended", { reason: "finished" }, null, 500],
      ["journey_date", { mode: "not_sure" }, null, 500],
      ["journey_step_started", { position: "3" }, null, 500],
      ["journey_step_finished", { position: "8" }, null, 500],
      ["journey_paywall", { reason: "journey_free_used" }, null, 500],
      ["journey_share", { action: "expired_viewed" }, null, 500],
    ]);
  });

  it("drops a label that is not on the closed list, so no id, step key, token or text can be written", async () => {
    expect(journeyUsageDetail("journey_started", { course: "my boss Maria" })).toBeNull();
    expect(journeyUsageDetail("journey_step_started", { position: "9" })).toBeNull();
    expect(journeyUsageDetail("journey_step_started", { position: "0" })).toBeNull();
    expect(journeyUsageDetail("journey_step_started", { position: 3 })).toBeNull();
    expect(journeyUsageDetail("journey_step_started", { position: "firstday" })).toBeNull();
    expect(journeyUsageDetail("journey_share", { action: "u-1234" })).toBeNull();
    expect(journeyUsageDetail("journey_started", { text: "hello" })).toBeNull();
    // @ts-expect-error a value off the list is a type error too
    await recordJourneyUsage("journey_ended", { reason: "I did not like it" });
    // @ts-expect-error the wrong key for the event
    await recordJourneyUsage("journey_started", { userId: "u1" });
    expect(h.rows).toEqual([]);
  });

  it("carries only the one label, never anything else the caller passed along", () => {
    expect(
      journeyUsageDetail("journey_started", {
        course: "es",
        userId: "u1",
        token: "t",
        step: "bank",
      }),
    ).toEqual({ course: "es" });
  });

  it("the names the System health page lists are exactly the ones emitted, and they never alert or turn amber", () => {
    expect([...JOURNEY_USAGE_EVENTS].sort()).toEqual([...JOURNEY_USAGE_EVENT_NAMES].sort());
    for (const e of JOURNEY_USAGE_EVENT_NAMES) {
      expect(KNOWN_OPS_EVENTS).toContain(e);
      expect(OPS_EVENT_THRESHOLDS[e]).toBeDefined();
      expect(opsStatus(e, 1_000_000)).toBe("green");
      expect(thresholdFor(e).alertPerHour).toBeGreaterThan(1_000_000);
    }
  });
});
