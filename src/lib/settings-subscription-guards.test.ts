import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Settings carries "Manage Subscription" and "Restore Purchases" (App Store 3.1.2), and an empty restore says so on
 * both phones instead of looking like a success. Swift and Kotlin build only in CI, so the contract is pinned here.
 */
const root = path.resolve(import.meta.dirname, "../..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");

const IOS_SETTINGS = read("ios/LearnWithAlphonso/Sources/SettingsView.swift");
const AND_SETTINGS = read(
  "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/ui/settings/SettingsScreen.kt",
);

describe("Settings: manage and restore", () => {
  it("iOS follows the Kit's route for Manage and shows Restore to everyone", () => {
    expect(IOS_SETTINGS).toContain("SubscriptionSettingsCard(entitlementStore: entitlementStore)");
    expect(IOS_SETTINGS).toContain(
      "switch ManageSubscriptionRoute(webManagementURL: entitlementStore.webManagementURL)",
    );
    expect(IOS_SETTINGS).toContain("PaywallCopy.giftNothingToManage");
    expect(IOS_SETTINGS).not.toContain("isProIfKnown == true");
    expect(IOS_SETTINGS).toContain("Text(PaywallCopy.restore)");
    expect(IOS_SETTINGS).toContain(".manageSubscriptionsSheet(");
  });

  it("Android has Manage (Pro only) and Restore with an honest empty result", () => {
    expect(AND_SETTINGS).toContain('DsCompactButton("Manage Subscription"');
    expect(AND_SETTINGS).toContain("ManageSubscription.route(");
    expect(AND_SETTINGS).toContain("RestoreNote.of(");
    expect(AND_SETTINGS).not.toContain("entitlement.known && entitlement.isPro");
    expect(AND_SETTINGS).toContain('DsCompactButton("Restore Purchases"');
  });

  it("an empty restore reads the same on iOS and Android", () => {
    const ios = read(
      "ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/PaywallPresentation.swift",
    );
    const kotlin = read(
      "android/LearnWithAlphonso/core/src/main/kotlin/com/obsidianmedia/learnwithalphonso/core/logic/ProPaywall.kt",
    );
    expect(ios).toContain('restoreEmpty = "No purchases to restore"');
    expect(kotlin).toContain('RESTORE_EMPTY = "No purchases to restore"');
    expect(ios).toContain('giftNothingToManage = "Your Pro is a gift, nothing to manage"');
    expect(
      read(
        "android/LearnWithAlphonso/core/src/main/kotlin/com/obsidianmedia/learnwithalphonso/core/logic/ManageSubscriptionRoute.kt",
      ),
    ).toContain('GIFT_NOTE = "Your Pro is a gift, nothing to manage"');
  });
});
