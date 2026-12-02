import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The system notification dialog must never appear cold over the first lesson's celebration. Both app targets
// only compile in CI, so these read the source. The pure decision lives in the Kit (iOS) and core (Android).
const read = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const between = (s: string, a: string, b: string) => {
  const at = s.indexOf(a);
  expect(at, `missing: ${a}`).toBeGreaterThan(-1);
  const end = s.indexOf(b, at + a.length);
  expect(end, `missing: ${b}`).toBeGreaterThan(-1);
  return s.slice(at, end);
};

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(full) : [full];
  });
// Calls only: declarations and comments do not ask.
const callsIn = (files: string[], re: RegExp) =>
  files
    .filter((f) => /\.(swift|kt)$/.test(f))
    .filter((f) =>
      read(f)
        .split("\n")
        .some(
          (l) =>
            re.test(l) &&
            !/\b(fun|func) (requestAuthorization|requestIfUndetermined)\b/.test(l) &&
            !/^\s*(\/\/|\*|\/\*)/.test(l),
        ),
    )
    .map((f) => f.replace(/^.*\//, ""))
    .sort();

// The number of calling lines in one file (not just whether it calls): a second call in the same file is a second ask.
const callCount = (file: string, re: RegExp) =>
  read(file)
    .split("\n")
    .filter(
      (l) =>
        re.test(l) &&
        !/\b(fun|func) (requestAuthorization|requestIfUndetermined)\b/.test(l) &&
        !/^\s*(\/\/|\*|\/\*)/.test(l),
    ).length;

const ios = read("ios/LearnWithAlphonso/Sources/LessonPlayerView.swift");
/** The lesson-complete parts (round 6), where the reminder card itself is drawn. */
const iosStage = read("ios/LearnWithAlphonso/Sources/LessonStageViews.swift");
const android = read(
  "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/ui/lesson/LessonScreen.kt",
);

describe("iOS: no cold notification prompt after a lesson", () => {
  it("the post-completion scheduling never asks for authorization", () => {
    const fn = between(ios, "private func scheduleStreakReminderAfterCompletion", "\n    }\n");
    expect(fn).not.toContain("requestAuthorization");
    expect(fn).toContain("notificationScheduler.replan()");
  });

  it("the only requestAuthorization call in the lesson player is behind the card's Remind me", () => {
    expect(ios.match(/requestAuthorization\(/g)?.length).toBe(1);
    const accept = between(ios, "private func acceptReminders", "\n    }\n");
    expect(accept).toContain("requestAuthorization()");
    expect(ios).toContain("ReminderPromptPolicy.shouldShowCard(");
    expect(iosStage).toContain("ReminderPromptCopy.accept");
    // The card's buttons call only the player's handlers: Remind me asks, Not now records.
    expect(ios).toContain(
      "LessonReminderCard(onRemindMe: { Task { await acceptReminders() } }, onNotNow: declineReminders)",
    );
    expect(iosStage).not.toContain("requestAuthorization(");
    expect(ios).toContain("recordNotNow(");
  });
});

describe("Android: no cold notification prompt after a lesson", () => {
  it("finishing a lesson only reschedules; the permission is requested from the card", () => {
    const effect = between(android, "LaunchedEffect(finished?.result", "SaveWordHost(container)");
    expect(effect).not.toContain("requestIfUndetermined");
    expect(effect).toContain("onLessonFinished(");
    // The ask moved out of the screen into the one shared card flow (N3): the card only calls it.
    expect(android.match(/requestIfUndetermined\(/g)).toBeNull();
    expect(android.match(/notificationCards\.acceptLessonCard\(/g)?.length).toBe(1);
    expect(android).toContain("ReminderPromptPolicy.shouldShowCard(");
    expect(android).toContain("recordNotNow(");
  });

  it("the system permission is requested from a closed list of places repo-wide: the scheduler wrapper, the first-launch flow (owner: ask at first launch; Settings' Allow button reuses it), and the two cards (lesson complete, and the shared hearts/friends card model)", () => {
    expect(callsIn(walk("ios/LearnWithAlphonso/Sources"), /requestAuthorization\(/)).toEqual([
      "FirstLaunchNotificationView.swift",
      "LessonPlayerView.swift",
      "NotificationAskCard.swift",
      "NotificationScheduler.swift",
    ]);
    const androidFiles = walk("android/LearnWithAlphonso").filter((f) => f.includes("src/main"));
    // One shared flow behind all three cards (lesson complete, hearts, friends): NotificationCards.accept.
    expect(callsIn(androidFiles, /requestIfUndetermined\(/)).toEqual(["NotificationCards.kt"]);
    expect(callsIn(androidFiles, /launch\(Manifest\.permission\.POST_NOTIFICATIONS\)/)).toEqual([
      "NotificationPermission.kt",
    ]);
  });
});

describe("the reminder card does not delay or leak across lessons", () => {
  it("iOS: the haptic fires before the card decision, which runs off the finish path", () => {
    const finish = between(ios, "private func finish() async", "case let .failure");
    expect(finish.indexOf("notificationOccurred")).toBeGreaterThan(-1);
    expect(finish).not.toMatch(/^\s*await decideReminderCard/m);
    expect(finish.indexOf("notificationOccurred")).toBeLessThan(
      finish.indexOf("decideReminderCard()"),
    );
    expect(finish).toMatch(/Task \{[^}]*decideReminderCard\(\)/);
  });
  it("iOS: a new lesson clears the card and a stale fetch cannot set it", () => {
    expect(between(ios, "private func continueToNextLesson", "\n    }\n")).toContain(
      "showReminderCard = false",
    );
    const decide = between(ios, "private func decideReminderCard", "\n    }\n");
    expect(decide).toContain("showReminderCard = false");
    expect(decide).toMatch(/lesson\.id == decidingFor/);
  });
  it("iOS: the card is accessible and animates only without Reduce Motion", () => {
    const shown = between(ios, "if showReminderCard {", "if hectorAccess != nil");
    expect(shown).toContain(".transition(reduceMotion ? .opacity :");
    const card = between(iosStage, "struct LessonReminderCard: View", "\n}\n");
    expect(card).toContain(".isHeader");
    expect(card).toContain("ViewThatFits");
    expect(card).toContain("Announcement(");
  });
  it("Android: a grant registers for push, and the card buttons can grow", () => {
    // The grant registers for push inside the shared card flow, right after the ask.
    const cards = read(
      "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/notifications/NotificationCards.kt",
    );
    expect(cards).toContain("pushRegistrar.registerIfAuthorized()");
    // Round 6: the card is drawn by LessonStage.kt's LessonReminderCard; its buttons are full width and grow.
    expect(between(android, "if (showReminderCard) {", "GeneratedPracticeSection(")).toContain(
      "LessonReminderCard(",
    );
    const stage = read(
      "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/ui/lesson/LessonStage.kt",
    );
    const card = between(stage, "fun LessonReminderCard(", "\n}\n");
    expect(card.match(/heightIn\(min = 48\.dp\)/g)?.length).toBe(2);
    expect(card).not.toContain("fullWidth = false");
    expect(stage).not.toContain("requestIfUndetermined(");
  });
  it("the manifest no longer claims a first-lesson ask", () => {
    expect(read("android/LearnWithAlphonso/app/src/main/AndroidManifest.xml")).not.toContain(
      "asked at the first lesson completion",
    );
  });
});

describe("Android: the in-context cards (hearts, friends) only ask through the shared flow", () => {
  const base = "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso";
  const slot = read(`${base}/ui/notifications/NotificationAskCard.kt`);
  const friends = read(`${base}/ui/friends/FriendsScreen.kt`);
  const lesson = android;

  it("the card draws and delegates: accept goes to NotificationCards, never to the permission class", () => {
    expect(slot).toContain("cards.accept(card)");
    expect(slot).not.toMatch(/notificationPermission|POST_NOTIFICATIONS|requestIfUndetermined/);
  });
  it("exactly one requestIfUndetermined call, in NotificationCards.kt, and the card actions are called from two places only", () => {
    const appFiles = walk("android/LearnWithAlphonso").filter((f) => f.includes("src/main"));
    expect(callCount(`${base}/notifications/NotificationCards.kt`, /requestIfUndetermined\(/)).toBe(
      1,
    );
    expect(appFiles.reduce((n, f) => n + callCount(f, /requestIfUndetermined\(/), 0)).toBe(1);
    // Who may accept a card: the shared card (hearts, friends) and the lesson-complete card, once each.
    const accepts = /[cC]ards\.accept\(|\.acceptLessonCard\(/;
    expect(callsIn(appFiles, accepts)).toEqual(["LessonScreen.kt", "NotificationAskCard.kt"]);
    expect(appFiles.reduce((n, f) => n + callCount(f, accepts), 0)).toBe(2);
  });
  it("the hearts card lives in the out-of-hearts screen and the friends card on Friends, nowhere cold", () => {
    expect(between(lesson, "internal fun OutOfHeartsContent(", "\n}\n")).toContain(
      "notificationCard()",
    );
    expect(lesson).toContain("NotificationCard.HEARTS");
    expect(friends).toContain("NotificationAskSlot(container, NotificationCard.FRIENDS)");
    const appFiles = walk("android/LearnWithAlphonso").filter((f) => f.includes("src/main"));
    expect(
      callsIn(appFiles, /NotificationAskSlot\(/).filter((f) => f !== "NotificationAskCard.kt"),
    ).toEqual(["FriendsScreen.kt", "LessonScreen.kt", "RehearsalScreens.kt"]);
    // The rehearsal card is the plan screen's, and only for a dated event today or ahead.
    const rehearsalScreens = read(
      "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/ui/rehearsal/RehearsalScreens.kt",
    );
    expect(rehearsalScreens).toContain("NotificationCard.REHEARSAL");
    // Exactly one card, and its moment is the dated-event rule (not a constant, not a remembered flag).
    expect(rehearsalScreens.match(/NotificationAskSlot\(/g)).toHaveLength(1);
    expect(rehearsalScreens).toMatch(
      /inContextNow\s*=\s*[\w.]*RehearsalReminderCard\.isDue\(\s*rehearsal\.eventDate,/,
    );
  });
});

// Owner decision: "we should do allow notification in a way that when user start the app for the first time it should
// ask them not when they open a specific feature". The ask is the one-time explanation screen, shown last in onboarding.
describe("the first-launch notification screen", () => {
  // Comments are stripped before matching, so a comment cannot satisfy a guard.
  const code = (p: string) =>
    read(p)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:])\/\/.*$/gm, "$1");
  const iosSrc = "ios/LearnWithAlphonso/Sources";
  const iosRoot = code(`${iosSrc}/RootView.swift`);
  const iosView = code(`${iosSrc}/FirstLaunchNotificationView.swift`);
  const iosSettings = code(`${iosSrc}/NotificationSettingsSection.swift`);
  const base = "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso";
  const androidRoot = code(`${base}/ui/RootScreen.kt`);
  const androidScreen = code(`${base}/ui/onboarding/FirstLaunchNotificationScreen.kt`);
  const androidSettings = code(`${base}/ui/settings/NotificationsSection.kt`);
  const cards = code(`${base}/notifications/NotificationCards.kt`);

  it("iOS: it is an onboarding step, recorded on both answers, and asks only while undetermined", () => {
    expect(iosRoot).toContain("case .notifications:");
    expect(iosRoot).toContain("FirstLaunchNotificationView(");
    expect(iosRoot).toContain("FirstLaunchAskStore(userID: userID).isDue(permission: permission)");
    expect(iosView).toContain(".record(.allowed)");
    expect(iosView).toContain(".record(.notNow)");
    expect(iosView).toContain("store.authorization == .notDetermined");
    expect(iosView).toContain("registerForRemoteNotifications()");
    expect(iosView).toContain("FirstLaunchNotificationAsk.patch");
    expect(iosView).toContain("scheduler.replan()");
  });

  it("iOS: Settings' Allow button runs the same flow and never asks the system itself", () => {
    expect(iosSettings).toContain("FirstLaunchNotificationFlow.allow(");
    expect(iosSettings).not.toMatch(/requestAuthorization|registerForRemoteNotifications/);
  });

  it("Android: it is an onboarding step; the only system ask stays inside the shared flow", () => {
    expect(androidRoot).toContain("FirstLaunchNotificationScreen(container)");
    expect(androidRoot).toContain("firstLaunchDue()");
    expect(androidScreen).toContain("acceptFirstLaunch()");
    expect(androidScreen).toContain("declineFirstLaunch()");
    expect(androidScreen).not.toMatch(
      /notificationPermission|POST_NOTIFICATIONS|requestIfUndetermined/,
    );
    // acceptFirstLaunch goes through acceptPatch like the cards: still exactly one requestIfUndetermined call.
    expect(cards).toMatch(
      /acceptFirstLaunch[\s\S]*acceptPatch\(FirstLaunchNotificationAsk\.PATCH\)/,
    );
    // Settings' Allow button uses the same accept; it never asks the system itself.
    expect(androidSettings).toContain("notificationCards.acceptFirstLaunch()");
    expect(androidSettings).not.toMatch(/requestIfUndetermined|POST_NOTIFICATIONS/);
  });

  it("the lesson-complete card is gated on the first-launch answer on both platforms", () => {
    expect(code(`${iosSrc}/LessonPlayerView.swift`)).toContain(
      "FirstLaunchAskStore(userID: $0).outcome()",
    );
    expect(code(`${base}/ui/lesson/LessonScreen.kt`)).toContain(
      "container.notificationCards.firstLaunchOutcome()",
    );
  });

  it("the in-context cards are only a fallback: both platforms pass the first-launch answer to the decision", () => {
    expect(code(`${iosSrc}/NotificationAskCard.swift`)).toContain(
      "firstLaunch: firstLaunch?.outcome()",
    );
    expect(code(`${base}/ui/notifications/NotificationAskCard.kt`)).toContain(
      "firstLaunch = cards.firstLaunchOutcome()",
    );
  });
});
