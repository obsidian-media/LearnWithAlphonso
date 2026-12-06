// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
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

// Owner, 2026-12-02: every screen follows the theme (Royal light, Royal night, Meadow). Path and Practice screens
// were the last ones pinned light or outlined with the light-only line colour.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}
const stripComments = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** Files allowed to pin the light values with `ds-light`. Empty: the desktop paywall room (owner-approved light, option A) is a light picture, not a pinned class. */
const DS_LIGHT_ALLOWLIST: string[] = [];

describe("no screen is pinned light", () => {
  it("no web component or route uses ds-light outside the allowlist", () => {
    const offenders = [...sourceFiles("src/components"), ...sourceFiles("src/routes")]
      .map((f) => f.replace(/\\/g, "/"))
      .filter((f) => !DS_LIGHT_ALLOWLIST.includes(f))
      .filter((f) => /\bds-light\b/.test(stripComments(readFileSync(f, "utf8"))));
    expect(offenders).toEqual([]);
  });
});

describe("path and practice screens follow the theme", () => {
  it("the path frame is not pinned light", () => {
    const src = readFileSync("src/components/path/PathScreens.tsx", "utf8");
    expect(src).not.toMatch(/ds-light/);
    expect(src).toContain("bg-ds-surface");
  });

  it("path, practice call, hub, result and say-the-picture outline with the edge token", () => {
    for (const f of [
      "path/PathScreens",
      "practice/ConverseCall",
      "practice/PracticeHub",
      "practice/PracticeResult",
      "practice/SayThePicture",
    ]) {
      const src = readFileSync(`src/components/${f}.tsx`, "utf8");
      expect(src.match(/(?:border|ring)-ds-line/g) ?? [], f).toEqual([]);
      expect(src, f).toContain("-ds-edge");
    }
  });

  it("empty stars are visible in night (edge token, not line)", () => {
    for (const f of ["PracticeResult", "PracticeStars"]) {
      expect(readFileSync(`src/components/practice/${f}.tsx`, "utf8"), f).not.toMatch(
        /text-ds-line/,
      );
    }
  });

  it("the say-the-picture bubble is a themed card, not white under light ink", () => {
    const src = readFileSync("src/components/practice/SayThePicture.tsx", "utf8");
    expect(src).not.toMatch(/bg-white px-3 py-2/);
    expect(src).not.toContain("before:bg-white");
  });
});

describe("native parity (path and practice)", () => {
  const and = "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/ui";
  it("Android: practice and path outlines use ds.edge, the picture bubble ds.card", () => {
    for (const f of [
      "practice/CallRecapUi.kt",
      "practice/PracticeHubScreen.kt",
      "practice/PronunciationScreen.kt",
      "practice/SayThePictureScreen.kt",
      "path/PathUi.kt",
    ]) {
      const src = readFileSync(`${and}/${f}`, "utf8");
      expect(src, f).not.toMatch(/(\.border\(|BorderStroke\()[^\n]*ds\.line/);
      expect(src, f).toContain("ds.edge");
    }
    const stp = readFileSync(`${and}/practice/SayThePictureScreen.kt`, "utf8");
    expect(stp).not.toContain(".background(Color.White, SpeechBubbleShape");
  });
  it("iPhone: practice and path outlines use ds.edge, the picture bubble ds.card", () => {
    for (const f of ["PracticeHubView", "PathViews", "PracticePlanSection", "PracticeReplyBar"]) {
      const src = readFileSync(`ios/LearnWithAlphonso/Sources/${f}.swift`, "utf8");
      expect(src, f).not.toMatch(/(strokeBorder|\.stroke)\([^\n]*ds\.line/);
    }
    const stp = readFileSync("ios/LearnWithAlphonso/Sources/SayThePictureView.swift", "utf8");
    expect(stp).not.toContain(".fill(Color.white)");
    expect(stp).toContain(".fill(ds.card)");
  });
  it("Android: no comment still says the first-run screens stay light", () => {
    const fr = readFileSync(`${and}/firstrun/FirstRunParts.kt`, "utf8");
    expect(fr).not.toContain("stay light");
  });
});
