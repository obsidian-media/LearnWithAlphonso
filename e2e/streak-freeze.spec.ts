import { expect, test, type Page } from "@playwright/test";
import { fakeServerFns, signInAsFakeUser } from "./lesson-helpers";

/**
 * Streak freezes on the Learn page with no backend: the shield opens the explainer (a bottom sheet on a phone, the same
 * dialog beside the panel on a desktop), "your freeze saved your streak" shows once after a recorded spend, and the
 * zero-freezes line names the next milestone. Set STREAK_FREEZE_SHOTS_DIR to also write each state in Royal light,
 * Royal night and Meadow.
 */
const SHOTS = process.env.STREAK_FREEZE_SHOTS_DIR;
const PHONE = { width: 393, height: 852 };
const NARROW = { width: 360, height: 740 };
const DESKTOP = { width: 1280, height: 800 };

const today = () => new Date().toISOString().slice(0, 10);

async function setup(page: Page, progress: Record<string, unknown>, savedOn: string | null) {
  await signInAsFakeUser(page);
  await fakeServerFns(page, {
    getMyProfile: { display_name: "Sam Rivera" },
    getAiConsent: { grantedAt: "2026-11-01T00:00:00Z" },
    getNameStatus: { displayName: "Sam Rivera", needsPrompt: false, prefill: "" },
    fetchProgress: {
      cefrLevel: "A1",
      placementTakenAt: "2026-11-01T00:00:00Z",
      streak: 13,
      lastActiveDate: today(),
      dayBasis: "local",
      streakFreezes: 1,
      ...progress,
    },
    getFreezeSavedOn: { savedOn },
  });
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  const themes: [string, () => void][] = [
    [
      "royal-light",
      () => {
        delete document.documentElement.dataset.dsMode;
        delete document.documentElement.dataset.palette;
      },
    ],
    [
      "royal-night",
      () => {
        delete document.documentElement.dataset.palette;
        document.documentElement.dataset.dsMode = "night";
      },
    ],
    [
      "meadow",
      () => {
        delete document.documentElement.dataset.dsMode;
        document.documentElement.dataset.palette = "meadow";
      },
    ],
  ];
  for (const [theme, apply] of themes) {
    await page.evaluate(apply);
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${SHOTS}/${name}-${theme}.png` });
  }
  await page.evaluate(() => {
    delete document.documentElement.dataset.dsMode;
    delete document.documentElement.dataset.palette;
  });
}

const noSideScroll = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

test("phone: the shield opens the explainer with the count and the four facts", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await setup(page, { streakFreezes: 2 }, null);
  await page.goto("/learn");
  const shield = page.getByRole("button", { name: "2 streak freezes. What are streak freezes?" });
  await expect(shield).toBeVisible();
  await noSideScroll(page);
  await shot(page, "a1-phone-learn");
  await shield.click();
  const sheet = page.getByRole("dialog", { name: "Streak freezes" });
  await expect(sheet).toContainText("2 streak freezes");
  await expect(sheet).toContainText("Each one covers one missed day");
  for (const t of [
    "Miss one day, keep your streak.",
    "Earn one every 10 days.",
    "Only covers one day.",
    "Friends can gift one.",
  ]) {
    await expect(sheet).toContainText(t);
  }
  await shot(page, "a1-phone-sheet");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
});

test("a narrow phone does not scroll sideways with the shield in the top bar", async ({ page }) => {
  await page.setViewportSize(NARROW);
  await setup(page, { streakFreezes: 12, streak: 104 }, null);
  await page.goto("/learn");
  await expect(page.getByRole("button", { name: /streak freezes\. What are/ })).toBeVisible();
  await noSideScroll(page);
});

test("the saved toast shows once after a recorded spend and stays gone after Nice", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await setup(page, { streak: 13, streakFreezes: 1 }, today());
  await page.goto("/learn");
  const card = page.getByRole("status", { name: "Your freeze saved your streak" });
  await expect(card).toContainText("Streak saved");
  await expect(card).toContainText(
    "You missed yesterday, so a freeze covered it. Streak still 13. 1 freeze left.",
  );
  await expect(card.locator('img[src="/mascots/alphonso-levelup-cheer.webp"]')).toBeVisible();
  await shot(page, "a2-phone-saved");
  await card.getByRole("button", { name: "Nice" }).click();
  await expect(card).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Learn", exact: true })).toBeVisible();
  await expect(card).toBeHidden();
});

test("no recorded spend, no card", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await setup(page, {}, null);
  await page.goto("/learn");
  await expect(page.getByRole("heading", { name: "Learn", exact: true })).toBeVisible();
  await expect(page.getByRole("status", { name: "Your freeze saved your streak" })).toBeHidden();
});

test("zero freezes: tapping the shield names the next real milestone", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await setup(page, { streak: 4, streakFreezes: 0 }, null);
  await page.goto("/learn");
  await page.getByRole("button", { name: "0 streak freezes. What are streak freezes?" }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Streak freezes" })
      .getByText("Reach a 10-day streak to earn one."),
  ).toBeVisible();
  await shot(page, "a3-phone-zero");
});

test("desktop: the shield in the streak card opens the same explainer", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await setup(page, { streak: 4, streakFreezes: 0 }, null);
  await page.goto("/learn");
  const panel = page.locator("aside");
  await expect(panel.getByText("Reach a 10-day streak to earn one.")).toBeVisible();
  await shot(page, "a3-desktop-zero");
  await panel.getByRole("button", { name: "0 streak freezes. What are streak freezes?" }).click();
  const sheet = page.getByRole("dialog", { name: "Streak freezes" });
  await expect(sheet).toContainText("Friends can gift one.");
  await shot(page, "a1-desktop-sheet");
});
