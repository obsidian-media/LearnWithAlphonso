import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Source guards for "Pro is unknown while the app checks". Swift and Kotlin cannot be built on every machine, so what
 * must not regress is pinned here: an unread entitlement is neither "free" (paywall, locks, upsell, hearts) nor a
 * purchase ("Welcome to Pro"). The behaviour itself is tested in the Kit, core and app unit tests.
 */
const root = path.resolve(import.meta.dirname, "../..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
const code = (p: string) => read(p).replace(/\/\/.*$/gm, "");

const IOS = "ios/LearnWithAlphonso/Sources";
const AND = "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso";

describe("iOS: unknown Pro is not free", () => {
  it("Hector shows a loading state, then the paywall only for a known free learner", () => {
    const hector = code(`${IOS}/HectorView.swift`);
    expect(hector).toContain("entitlementStore.isProIfKnown == nil && !showingWelcome");
    expect(hector).toContain("HectorProStatusLoadingView(");
    expect(hector).toContain("entitlementStore.isProIfKnown == false || showingWelcome");
  });

  it("the welcome shows only for a known free learner who became Pro, never for an answered read", () => {
    const paywall = code(`${IOS}/PaywallView.swift`);
    expect(paywall).toContain("ProWelcomePolicy.shouldWelcome(from: old, to: new)");
    expect(paywall).not.toMatch(/onChange\(of: entitlementStore\.isPro\)/);
  });

  it("the Practice upsell, the lesson hearts and the Hector button read the tri-state", () => {
    expect(code(`${IOS}/PracticeHubView.swift`)).toContain(
      "if entitlementStore.isProIfKnown == false {",
    );
    const player = code(`${IOS}/LessonPlayerView.swift`);
    expect(player).toContain("return store.isProIfKnown != false");
    expect(player).not.toMatch(/entitlementStore\.isPro\b(?!IfKnown)/);
  });

  it("no screen passes the plain isPro (false while unread) as the Pro answer", () => {
    for (const f of [
      "ProfileHubView",
      "LessonBrowserView",
      "RehearsalViews",
      "RehearsalPartnerSheet",
    ]) {
      expect(code(`${IOS}/${f}.swift`), f).not.toMatch(/entitlementStore\??\.isPro\b(?!IfKnown)/);
    }
  });
});

describe("Android: unknown Pro is not free", () => {
  it("Hector shows a loading state while unknown and the paywall only for FREE", () => {
    const hector = code(`${AND}/ui/hector/HectorScreen.kt`);
    expect(hector).toContain("ProState.UNKNOWN -> ProStatusLoading(container)");
    expect(hector).toContain("ProState.FREE -> ProPaywallScreen(container");
  });

  it("the Practice locks need a known free learner", () => {
    expect(code(`${AND}/ui/practice/PracticeHubScreen.kt`)).toContain(
      "entitlement.known && !entitlement.isPro",
    );
  });

  it("the lesson takes hearts only from a known free learner, and a failed read keeps the last Pro", () => {
    const lesson = code(`${AND}/ui/lesson/LessonScreen.kt`);
    expect(lesson).toContain("isPro = { container.entitlements.heartsUnlimited }");
    expect(lesson).not.toContain("container.entitlements.isPro");
    const store = code(`${AND}/billing/EntitlementStore.kt`);
    expect(store).toContain("val pro = answer.getOrNull() ?: return");
  });
});

describe("web: unknown Pro is not free", () => {
  it("a lesson charges a heart only to a learner known to be free", () => {
    const lesson = code("src/routes/_authenticated/lesson.$id.tsx");
    // The decision lives in lesson-hearts.ts; the lesson must route every charge through it with the live Pro state.
    const hearts = code("src/lib/lesson-hearts.ts");
    expect(hearts).toContain('return state === "free";');
    expect(hearts).not.toContain('state !== "pro"');
    expect(lesson).toContain("if (chargesHeart(proStatus.state)) {");
    expect(lesson).toContain("hudHeartsFor(proStatus.state, state.hearts)");
    expect(lesson).not.toContain('proStatus.state !== "pro"');
  });
});

describe("the checking copy is the same on iOS, Android and web", () => {
  it("says 'Checking your Pro status' everywhere", () => {
    const ios = read("ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/ProStatusPolicy.swift");
    const kotlin = read(
      "android/LearnWithAlphonso/core/src/main/kotlin/com/obsidianmedia/learnwithalphonso/core/logic/ProPaywall.kt",
    );
    const web = read("src/routes/_authenticated/hector.tsx");
    expect(ios).toContain('checking = "Checking your Pro status"');
    expect(kotlin).toContain('CHECKING = "Checking your Pro status"');
    expect(web).toContain('PRO_STATUS_CHECKING = "Checking your Pro status"');
  });
});

describe("an unread Pro is asked again, by login and never by a bare read", () => {
  it("one owner per platform, connectivity-aware, repeating the login", () => {
    // iOS: RootView owns it; the loading view only waits.
    expect(code(`${IOS}/RootView.swift`)).toContain(
      "entitlementStore.retryWhileUnknown(online: networkMonitor.isConnected)",
    );
    expect(code(`${IOS}/EntitlementStore.swift`)).toContain(
      "ProStatusRetry.delayMilliseconds(attempt: attempt)",
    );
    expect(code(`${IOS}/HectorView.swift`)).not.toContain("retryIfUnknown");
    // Android: AppContainer owns it; the loading screen only waits.
    const container = code(`${AND}/AppContainer.kt`);
    expect(container).toContain("entitlements.retryIfUnknown()");
    expect(container).toContain("while (entitlements.shouldRetry())");
    expect(container).toContain("ProStatusRetry.delayMs(attempt++)");
    const loading = code(`${AND}/ui/paywall/ProStatusLoading.kt`);
    expect(loading).not.toContain("retryIfUnknown");
    expect(loading).not.toContain("entitlements.refresh()");
  });
});

describe("no duplicate sign-in at launch", () => {
  it("a login never runs beside another, and the generation is read before queuing", () => {
    const store = code(`${AND}/billing/EntitlementStore.kt`);
    expect(store).toContain(
      "loginInternal(userId, startedGeneration = generation, onlyIfCurrent = false)",
    );
    expect(store).toContain("if (generation != started) return@withLock");
    expect(store).toContain("_state.value.known)) return@withLock");
    expect(code(`${IOS}/EntitlementStore.swift`)).toContain(
      "guard online, !isLoggingIn else { return }",
    );
    expect(
      code("ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/EntitlementController.swift"),
    ).toContain("loginsInFlight == 0");
  });
});
