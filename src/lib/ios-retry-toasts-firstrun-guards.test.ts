import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * UI/UX audit 2026-12-02 (iOS P2-2, P2-3, P2-13, P2-14, P2-15), owner "Go" on the batch plan. These read the Swift
 * sources, which cannot be built on every machine, and pin what the audit found wrong:
 *  - Leagues, Friends and Review showed a failure with no way to try again, and the first two had no pull-to-refresh;
 *  - a toast was silent to VoiceOver, and an older toast's timer could clear a newer one;
 *  - a new account's first-run cover is decided late, so Learn flashed first;
 *  - the first-launch notification screen's buttons could sit below the fold, a hung save trapped "Not now", and the
 *    footer said "Settings" without saying which;
 *  - the call read its captions aloud over the tutor's own audio.
 */
const read = (p: string) =>
  readFileSync(new URL(`../../ios/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const app = (f: string) => read(`LearnWithAlphonso/Sources/${f}`);
const code = (s: string) => s.replace(/\/\/.*$/gm, "");
function between(text: string, start: string, end: string): string {
  const i = text.indexOf(start);
  expect(i, start).toBeGreaterThanOrEqual(0);
  const j = text.indexOf(end, i + start.length);
  expect(j, end).toBeGreaterThan(i);
  return text.slice(i, j);
}

describe("a failed load can be tried again", () => {
  it("League: the error has Try again, and the list refreshes by pulling down", () => {
    const view = code(app("LeaderboardView.swift"));
    expect(view).toMatch(
      /title: "Couldn't load the leaderboard"[\s\S]*?actionTitle: "Try again", action: \{ Task \{ await load\(\) \} \}/,
    );
    expect(view).toContain(".refreshable { await load(refreshing: true); await loadHero() }");
    // A pull-down keeps the rows on screen: it does not flip to the full loading card, and a failed read leaves them.
    expect(view).toContain("if !refreshing { isLoading = true }");
    expect(view).toContain("if !refreshing || rows.isEmpty { errorMessage =");
  });
  it("Friends: the error has Try again, and the list refreshes by pulling down", () => {
    const view = code(app("FriendsView.swift"));
    expect(view).toMatch(
      /title: "Couldn't load your friends"[\s\S]*?actionTitle: "Try again", action: \{ Task \{ await loadAll\(\) \} \}/,
    );
    expect(view).toContain(".refreshable { await loadAll(refreshing: true) }");
    expect(view).toContain("if !refreshing { isLoading = true }");
    expect(view).toContain("if !refreshing || friends.isEmpty { errorMessage =");
  });
  it("Review: the failed-queue card has Try again", () => {
    const view = code(app("ReviewQueueView.swift"));
    expect(view).toMatch(
      /title: "Couldn't load your review queue"[\s\S]*?retry: \{ Task \{ await loadQueue\(\) \} \}/,
    );
    expect(view).toContain('actionTitle: retry == nil ? nil : "Try again", action: retry');
  });
});

describe("toasts", () => {
  const toast = code(app("ToastBanner.swift"));
  it("are announced to VoiceOver when they appear and when their words change", () => {
    expect(toast).toContain(
      ".onAppear { UIAccessibility.post(notification: .announcement, argument: message) }",
    );
    expect(toast).toContain(".onChange(of: message)");
  });
  it("are cleared only by the timer that belongs to them", () => {
    const show = between(toast, "func showToast(", "\n}\n");
    expect(show).toContain("ToastTimers.running[key]?.cancel()");
    expect(show).toContain("ToastTimers.running[key] = Task {");
    // One timer per screen's banner (a key the call site gives), not per message text.
    expect(toast).toContain("key: String");
    expect(show).toContain("guard !Task.isCancelled else { return }");
    expect(show).toContain("if binding.wrappedValue == message {");
  });
});

describe("first run", () => {
  const root = code(app("RootView.swift"));
  it("holds the launch screen while a new account's answers wait for their cover, then lets go", () => {
    expect(root).toContain(".overlay { if firstRunCoverComing { LaunchRestoringView() } }");
    const coming = between(root, "private var firstRunCoverComing: Bool {", "\n    }\n");
    expect(coming).toContain("!firstRunChecked");
    // A slow or offline check must not hold the launch screen for ever.
    expect(coming).toContain("!firstRunWaitExpired");
    expect(root).toContain("try? await Task.sleep(for: .seconds(6))");
    expect(root).toMatch(/let coverShowing = await checkFirstRun\(\)\s*firstRunChecked = true/);
    // The check runs BEFORE login, sync and the other network work, so a slow network cannot let Learn show first,
    // and the old place only acts on its answer.
    const task = root.slice(root.indexOf("let coverShowing = await checkFirstRun()"));
    expect(task.indexOf("if coverShowing { return }")).toBeGreaterThan(
      task.indexOf("await triggerSync()"),
    );
    expect(root.indexOf("let coverShowing = await checkFirstRun()")).toBeLessThan(
      root.indexOf("SubscriptionLogin.resolve("),
    );
  });
});

describe("the first-launch notification screen", () => {
  const view = code(app("FirstLaunchNotificationView.swift"));
  it("pins its buttons under the scroll, not inside it", () => {
    const body = between(view, "var body: some View {", "private static let art");
    const scroll = between(body, "ScrollView {", ".safeAreaInset(edge: .bottom");
    expect(scroll).not.toContain("firstLaunchNotificationAllow");
    expect(body).toMatch(
      /\.safeAreaInset\(edge: \.bottom[\s\S]*firstLaunchNotificationAllow[\s\S]*firstLaunchNotificationNotNow/,
    );
  });
  it("never disables Not now, so a save that hangs cannot trap the learner", () => {
    const notNow = between(
      view,
      "Button(FirstLaunchNotificationCopy.notNow)",
      '.accessibilityIdentifier("firstLaunchNotificationNotNow")',
    );
    expect(notNow).not.toContain(".disabled(");
  });
  it("finishes once, whichever button was first", () => {
    expect(view).toMatch(
      /guard !Task\.isCancelled, !answered else \{ return \}\s*answered = true\s*onFinish\(\)/,
    );
    expect(view).toMatch(/private func notNow\(\) \{\s*guard !answered else \{ return \}/);
  });
  it("Not now cancels an Allow in flight, so nothing is recorded or scheduled after a decline", () => {
    expect(view).toContain("@State private var allowTask: Task<Void, Never>?");
    expect(view).toMatch(/allowTask\?\.cancel\(\)/);
    const flow = between(view, "static func allow(", "\n    }\n}");
    // Cancelled before the answer is recorded, and again before the reminders are planned.
    expect(flow).toMatch(
      /guard !Task\.isCancelled else \{ return \}\s*if let userID = session\.userID \{ FirstLaunchAskStore\(userID: userID\)\.record\(\.allowed\) \}/,
    );
    expect(flow).toMatch(
      /guard !Task\.isCancelled else \{[\s\S]*?\.record\(\.notNow\)[\s\S]*?return\s*\}\s*scheduler\.replan\(\)/,
    );
  });
  it("says which Settings, the same on iPhone and Android", () => {
    const kit = read(
      "LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/FirstLaunchNotificationAsk.swift",
    );
    const android = readFileSync(
      new URL(
        "../../android/LearnWithAlphonso/core/src/main/kotlin/com/obsidianmedia/learnwithalphonso/core/logic/FirstLaunchNotificationAsk.kt",
        import.meta.url,
      ),
      "utf8",
    );
    const words = "You can change this any time in the app's Settings, under Notifications.";
    expect(kit).toContain(`footer = "${words}"`);
    expect(android).toContain(`FOOTER = "${words}"`);
  });
});

describe("the call's captions", () => {
  it("announce what the learner said, and the tutor's reply only when no audio is playing for it", () => {
    const view = code(app("PracticeCallView.swift"));
    const task = between(view, ".task(id: caption.text) {", "\n            }\n");
    expect(task).toContain("if !caption.mine {");
    expect(task).toContain("if case .speaking = voice.phase { return }");
    expect(task).toContain(
      "UIAccessibility.post(notification: .announcement, argument: caption.text)",
    );
    expect(view).not.toContain(".onChange(of: caption.text)");
  });
});
