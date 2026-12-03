import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** The iOS and Android decoders pin byte-for-byte copies of the rehearsal contract; a stale copy fails here, not on a device. */
const NATIVE_DIRS = [
  "../../ios/LearnWithAlphonsoKit/Tests/LearnWithAlphonsoKitTests/Fixtures/",
  "../../android/LearnWithAlphonso/core/src/test/resources/",
];
/** Shared fixtures every native test suite reads: the API contract and the phrase-check cases. */
const SHARED = [
  "rehearsal-api.json",
  "phrase-check-cases.json",
  // Rehearsals v3 (several at once): the pinned item and its count, the reminder planner's cases, and its copy.
  "rehearsal-path-cases.json",
  "rehearsal-reminder-cases.json",
  "rehearsal-reminder-copy.json",
  // Streak freezes: the explainer, the saved card and the zero line (src/lib/streak-freeze-copy.ts).
  "streak-freeze-copy.json",
  // Leaving a lesson or the placement test, and the out-of-hearts "Not now" (src/lib/lesson-leave-copy.ts).
  "lesson-leave-copy.json",
];

describe.each(SHARED)("%s in the native tests", (name) => {
  const source = readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf8");
  it.each(NATIVE_DIRS.map((dir) => dir + name))("%s is a byte-for-byte copy", (path) => {
    expect(readFileSync(new URL(path, import.meta.url), "utf8")).toBe(source);
  });
});

/** Notifications N2: the byte-for-byte copies of the notification contract. */
const NOTIFICATION_FIXTURES = [
  "notification-prefs.json",
  "notification-policy-cases.json",
  "notification-copy.json",
  "notification-gate-cases.json",
  "notification-tap-cases.json",
];

/** iPhone: the Kit's copies. */
const NOTIFICATION_IOS_TEST_DIR =
  "../../ios/LearnWithAlphonsoKit/Tests/LearnWithAlphonsoKitTests/Fixtures/";

describe.each(NOTIFICATION_FIXTURES)("%s in the iOS Kit tests", (name) => {
  const source = readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf8");
  it("is a byte-for-byte copy", () => {
    expect(readFileSync(new URL(NOTIFICATION_IOS_TEST_DIR + name, import.meta.url), "utf8")).toBe(
      source,
    );
  });
});

/** The copy the app actually resolves at run time ships as a Kit resource: the same bytes as the fixture. */
describe("notification-copy.json as the iOS Kit resource", () => {
  it("is a byte-for-byte copy", () => {
    const source = readFileSync(
      new URL("../../tests/fixtures/notification-copy.json", import.meta.url),
      "utf8",
    );
    const shipped = readFileSync(
      new URL(
        "../../ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/Resources/notification-copy.json",
        import.meta.url,
      ),
      "utf8",
    );
    expect(shipped).toBe(source);
  });
});

/** Android: core's copies. */
const NOTIFICATION_ANDROID_TEST_DIR = "../../android/LearnWithAlphonso/core/src/test/resources/";

describe.each(NOTIFICATION_FIXTURES)("%s in the Android core tests", (name) => {
  const source = readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf8");
  it("is a byte-for-byte copy", () => {
    expect(
      readFileSync(new URL(NOTIFICATION_ANDROID_TEST_DIR + name, import.meta.url), "utf8"),
    ).toBe(source);
  });
});

/** The reviewed rehearsal reminder words ship in core's main resources too: the same bytes as the fixture. */
describe("rehearsal-reminder-copy.json as the Android core resource", () => {
  it("is a byte-for-byte copy", () => {
    const source = readFileSync(
      new URL("../../tests/fixtures/rehearsal-reminder-copy.json", import.meta.url),
      "utf8",
    );
    const shipped = readFileSync(
      new URL(
        "../../android/LearnWithAlphonso/core/src/main/resources/rehearsal-reminder-copy.json",
        import.meta.url,
      ),
      "utf8",
    );
    expect(shipped).toBe(source);
  });
});

/** The copy the Android app resolves at run time ships in core's main resources: the same bytes as the fixture. */
describe("notification-copy.json as the Android core resource", () => {
  it("is a byte-for-byte copy", () => {
    const source = readFileSync(
      new URL("../../tests/fixtures/notification-copy.json", import.meta.url),
      "utf8",
    );
    const shipped = readFileSync(
      new URL(
        "../../android/LearnWithAlphonso/core/src/main/resources/notification-copy.json",
        import.meta.url,
      ),
      "utf8",
    );
    expect(shipped).toBe(source);
  });
});

/** The reviewed rehearsal reminder words ship as a Kit resource too: the same bytes as the fixture. */
describe("rehearsal-reminder-copy.json as the iOS Kit resource", () => {
  it("is a byte-for-byte copy", () => {
    const source = readFileSync(
      new URL("../../tests/fixtures/rehearsal-reminder-copy.json", import.meta.url),
      "utf8",
    );
    const shipped = readFileSync(
      new URL(
        "../../ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/Resources/rehearsal-reminder-copy.json",
        import.meta.url,
      ),
      "utf8",
    );
    expect(shipped).toBe(source);
  });
});

/** Journeys (Rehearsals v4) C1: the server owns tests/fixtures/journey-*.json; the iPhone Kit's tests read byte-for-byte copies. */
const JOURNEY_FIXTURES = [
  "journey-api.json",
  "journey-plan-cases.json",
  "journey-step-cases.json",
  "journey-copy.json",
];
const JOURNEY_IOS_TEST_DIR =
  "../../ios/LearnWithAlphonsoKit/Tests/LearnWithAlphonsoKitTests/Fixtures/";

describe.each(JOURNEY_FIXTURES)("%s in the iOS Kit tests", (name) => {
  const source = readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf8");
  it("is a byte-for-byte copy", () => {
    expect(readFileSync(new URL(JOURNEY_IOS_TEST_DIR + name, import.meta.url), "utf8")).toBe(
      source,
    );
  });
});

/** The reviewed journey words ship as a Kit resource too: the same bytes as the fixture. */
describe("journey-copy.json as the iOS Kit resource", () => {
  it("is a byte-for-byte copy", () => {
    const source = readFileSync(
      new URL("../../tests/fixtures/journey-copy.json", import.meta.url),
      "utf8",
    );
    const shipped = readFileSync(
      new URL(
        "../../ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/Resources/journey-copy.json",
        import.meta.url,
      ),
      "utf8",
    );
    expect(shipped).toBe(source);
  });
});

/** Journeys D1: the Android core's byte-for-byte copies of the journey contract. */
const JOURNEY_ANDROID_TEST_DIR = "../../android/LearnWithAlphonso/core/src/test/resources/";

describe.each(JOURNEY_FIXTURES)("%s in the Android core tests", (name) => {
  const source = readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url), "utf8");
  it("is a byte-for-byte copy", () => {
    expect(readFileSync(new URL(JOURNEY_ANDROID_TEST_DIR + name, import.meta.url), "utf8")).toBe(
      source,
    );
  });
});

/** The reviewed journey words ship in core's main resources too: the same bytes as the fixture. */
describe("journey-copy.json as the Android core resource", () => {
  it("is a byte-for-byte copy", () => {
    const source = readFileSync(
      new URL("../../tests/fixtures/journey-copy.json", import.meta.url),
      "utf8",
    );
    const shipped = readFileSync(
      new URL(
        "../../android/LearnWithAlphonso/core/src/main/resources/journey-copy.json",
        import.meta.url,
      ),
      "utf8",
    );
    expect(shipped).toBe(source);
  });
});

/** Journeys share link (Android): the shared view cases, byte for byte in the Android core tests. */
describe("journey-share-cases.json in the Android core tests", () => {
  it("is a byte-for-byte copy", () => {
    const source = readFileSync(
      new URL("../../tests/fixtures/journey-share-cases.json", import.meta.url),
      "utf8",
    );
    const shipped = readFileSync(
      new URL(JOURNEY_ANDROID_TEST_DIR + "journey-share-cases.json", import.meta.url),
      "utf8",
    );
    expect(shipped).toBe(source);
  });
});

/** Journeys share link (iPhone): the shared view cases, byte for byte in the iOS Kit tests. */
describe("journey-share-cases.json in the iOS Kit tests", () => {
  it("is a byte-for-byte copy", () => {
    const source = readFileSync(
      new URL("../../tests/fixtures/journey-share-cases.json", import.meta.url),
      "utf8",
    );
    const shipped = readFileSync(
      new URL(JOURNEY_IOS_TEST_DIR + "journey-share-cases.json", import.meta.url),
      "utf8",
    );
    expect(shipped).toBe(source);
  });
});
