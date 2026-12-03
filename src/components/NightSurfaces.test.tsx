// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { PreCallSheet } from "./practice/PreCallSheet";
import { PaywallRoomTop } from "./paywall/PaywallParts";

// Owner, 2026-12-02: "everything follows the theme, night included". The Practice call sheet and the Hector upsell
// (the paywall) were pinned to the light values with .ds-light, so they stayed cream in Royal night.
describe("the Practice call sheet follows the theme", () => {
  it("is not pinned light, and outlines with the edge token", () => {
    render(
      <PreCallSheet
        target={{
          title: "Job interview",
          level: "Beginner",
          persona: "Valeria, barista",
          opener: "Hola",
          lang: "es",
        }}
        initialMode="call"
        onClose={vi.fn()}
        onStart={vi.fn()}
      />,
    );
    const dialog = document.querySelector("[data-pre-call]")!.parentElement!;
    expect(dialog.className).not.toContain("ds-light");
    expect(dialog.className).toContain("bg-ds-surface");
    const src = readFileSync("src/components/practice/PreCallSheet.tsx", "utf8");
    expect(src).not.toContain("ds-light");
    expect(src).not.toContain("border-ds-line");
    expect(src).toContain("border-ds-edge");
  });
});

describe("the Hector upsell follows the theme", () => {
  it("no paywall surface is pinned to the light values", () => {
    for (const f of [
      "src/components/WebPaywall.tsx",
      "src/components/WebPaywallDesktop.tsx",
      "src/components/paywall/ProWelcome.tsx",
      "src/components/paywall/PaywallParts.tsx",
    ]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/className="[^"]*\bds-light\b/);
    }
  });

  it("the phone room painting takes the night dimming and Hector the rim light", () => {
    const { container } = render(<PaywallRoomTop name="Sam" />);
    const room = container.querySelector<HTMLImageElement>("[data-paywall-room] img")!;
    expect(room.style.filter).toBe("var(--lesson-room-filter, none)");
    const hector = container.querySelector<HTMLImageElement>(
      'img[src="/paywall/hector-talk.webp"]',
    )!;
    expect(hector.style.filter).toBe("var(--lesson-rim, none)");
  });

  it("tiles and the plan picker outline with the edge token, not the line colour", () => {
    const parts = readFileSync("src/components/paywall/PaywallParts.tsx", "utf8");
    expect(parts).not.toContain("border-ds-line");
    expect(parts).toContain("border-ds-edge");
  });
});

describe("native parity (Hector upsell, Practice call sheet)", () => {
  it("iPhone: the pre-call sheet is no longer pinned to a light colour scheme", () => {
    const hub = readFileSync("ios/LearnWithAlphonso/Sources/PracticeHubView.swift", "utf8");
    expect(hub).not.toMatch(/PracticePreCall\([^\n]*colorScheme, \.light/);
  });
  it("iPhone and Android: the paywall room is dimmed in Royal night", () => {
    const ios = readFileSync("ios/LearnWithAlphonso/Sources/ProPaywallParts.swift", "utf8");
    expect(ios).toContain(".brightness(night ? -0.25 : 0)");
    const and = readFileSync(
      "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/ui/paywall/ProPaywallScreen.kt",
      "utf8",
    );
    expect(and).toContain("ColorFilter.colorMatrix(NIGHT_ROOM_MATRIX)");
    // Hector's rim light: the lesson stage's blurred halo, only in night.
    expect(and).toMatch(
      /if \(night\) \{\s*Image\([^}]*ColorFilter\.tint\(ds\.choice[^}]*\.blur\(10\.dp\)\.alpha\(0\.38f\)/s,
    );
  });
});
