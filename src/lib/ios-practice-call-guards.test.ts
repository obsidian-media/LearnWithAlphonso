import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SCENARIOS } from "@/data/scenarios";
import { yamlTarget } from "./ios-project-yml";

/**
 * Source guards for the full-screen Practice call on iOS. The Swift cannot be built on every machine, so what must
 * not regress is pinned here: a room for every scenario, the scenes being bundled, and the accessibility contract.
 */
const root = path.resolve(import.meta.dirname, "../..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
const code = (p: string) => read(p).replace(/\/\/.*$/gm, "");

const APP = "ios/LearnWithAlphonso";
const SCENES = `${APP}/AlphonsoScenes`;
const VIEW = `${APP}/Sources/PracticeCallView.swift`;

describe("the rooms", () => {
  it("has a picture for every scenario in src/data/scenarios.ts, so a new scenario cannot ship without one", () => {
    const files = new Set(fs.readdirSync(path.join(root, SCENES)));
    for (const s of SCENARIOS) expect(files.has(`${s.id}.webp`), s.id).toBe(true);
    expect(files.has("room-light.webp")).toBe(true);
    expect(files.has("room-dark.webp")).toBe(true);
  });

  it("lists every scenario in the Kit's lookup", () => {
    const kit = code("ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/AvatarCall.swift");
    for (const s of SCENARIOS) expect(kit, s.id).toContain(`"${s.id}"`);
  });

  it("bundles the scenes folder as resources", () => {
    const app = yamlTarget(read(`${APP}/project.yml`), "LearnWithAlphonso");
    expect(app).toMatch(/- path: AlphonsoScenes\n\s+type: folder\n\s+buildPhase: resources/);
  });

  it("draws the room as a background, so the fill-scaled picture cannot widen the call's layout", () => {
    // Found on a simulator: with the room inside the ZStack, the stack took the picture's aspect (about 483 pt on a
    // 402 pt screen) and the call bar, the "You" tile and the caption were cut off at both edges.
    const view = code(VIEW);
    expect(view).toContain(".background { room }");
    const stack = view.slice(view.indexOf("ZStack {"), view.indexOf("AlphonsoAvatarView("));
    expect(stack).not.toMatch(/\broom\b/);
  });

  it("dims a scenario picture with navy multiply at half strength in dark mode", () => {
    const view = code(VIEW);
    expect(view).toContain("blendMode(.multiply)");
    expect(view).toContain("CallScenes.eveningOverlayOpacity");
  });
});

describe("accessibility", () => {
  const view = code(VIEW);
  it("hides Alphonso, the room and the You tile from VoiceOver", () => {
    expect((view.match(/\.accessibilityHidden\(true\)/g) ?? []).length).toBeGreaterThanOrEqual(4);
    expect(view).toMatch(/AlphonsoAvatarView\([\s\S]*?\.accessibilityHidden\(true\)/);
  });
  it("labels the three call buttons", () => {
    for (const label of ["Hold to talk", "Show the conversation", "End the call"])
      expect(view).toContain(`"${label}"`);
    expect(view).toContain('"Back to call"');
  });
  it("announces the caption as it changes", () => {
    expect(view).toContain("UIAccessibility.post(notification: .announcement");
  });
  it("keeps the hold-to-talk button on screen: the avatar square is held to 72% of the height", () => {
    expect(view).toContain("min(1.28 * width, 0.72 * height)");
  });
  it("holds the caption to four lines, so a long reply cannot climb over his mouth", () => {
    const caption = view.slice(
      view.indexOf("private var caption"),
      view.indexOf("private var statePill"),
    );
    expect(caption).toMatch(/\.lineLimit\(4\)/);
  });
});

describe("performance", () => {
  const view = code(VIEW);
  it("the caption's timeline is paused unless his words are following the audio", () => {
    const caption = view.slice(
      view.indexOf("private var caption"),
      view.indexOf("private var statePill"),
    );
    expect(caption).toMatch(
      /TimelineView\(\.animation\([^)]*paused: !wordsFollowAudio\(caption\)\)/,
    );
  });
  it("the You tile's meter is paused unless the learner is recording", () => {
    expect(view).toMatch(/TimelineView\(\.animation\([^)]*paused: !recording\)\)/);
  });
});

describe("campaign conversations", () => {
  const campaign = code(`${APP}/Sources/CampaignView.swift`);
  it("use the call too, in the default study room, and keep the classic screen when the setting is off", () => {
    // The Practice hub reads the setting once to pick its initial call/chat mode and hands chatMode to the session.
    expect(code(`${APP}/Sources/PracticeHubView.swift`)).toContain("AvatarPreference.key");
    expect(campaign).toMatch(/if !chatMode \{ callScreen \} else \{ classicScreen \}/);
    expect(campaign).toContain("PracticeHub.room(campaignID: campaign.id");
    const classic = campaign.slice(
      campaign.indexOf("private var classicScreen"),
      campaign.indexOf("private var callScreen"),
    );
    expect(classic).toContain("micButton");
    expect(classic).toContain('Button("Restart scene"');
    expect(classic).not.toContain("PracticeCallView");
  });
  it("keeps ending the scene, Restart scene and the transcript reachable in the call; Next scene is on the result", () => {
    const call = campaign.slice(campaign.indexOf("private var callScreen"));
    expect(call).toContain("onEnd: { Task { await finishCall() } }");
    expect(call).toContain('Button("Restart scene")');
    expect(call).toContain("transcript");
    // The scene moves on from the result screen's forward button (see practice-result-guards.test.ts).
    expect(campaign).toMatch(
      /forward: \{ if result\.stars >= 1 \{ self\.result = nil; continueToNextScene\(\)/,
    );
  });
  it("sends the reply's verdict to the avatar", () => {
    expect(campaign).toContain("client.chatReply(");
    expect(campaign).toMatch(/verdict: chatReply\.verdict/);
  });
  it("no campaign id has a picture of its own, so a campaign gets the default room", async () => {
    const { CAMPAIGNS } = await import("@/data/campaigns");
    const kit = code("ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/AvatarCall.swift");
    for (const c of CAMPAIGNS) expect(kit, c.id).not.toContain(`"${c.id}"`);
  });
});

describe("Hector's call", () => {
  const hector = code(`${APP}/Sources/HectorView.swift`);
  const call = code(`${APP}/Sources/PracticeCallView.swift`);
  it("is the same call with his own kit, controlled by the same setting", () => {
    expect(hector).toContain("@AppStorage(AvatarPreference.key)");
    expect(hector).toMatch(/if showCall \{ callScreen \} else \{ classicScreen \}/);
    expect(hector).toContain("kit: .hector");
    expect(
      code("ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/AvatarLayers.swift"),
    ).toContain('folder: "HectorAvatar"');
  });
  it("bundles his kit folder", () => {
    const app = yamlTarget(read(`${APP}/project.yml`), "LearnWithAlphonso");
    expect(app).toMatch(/- path: HectorAvatar\n\s+type: folder\n\s+buildPhase: resources/);
    const files = fs.readdirSync(path.join(root, APP, "HectorAvatar")).sort();
    expect(files).toEqual(
      [
        "base",
        ...["half", "talk", "ah", "oh", "ee", "fv"].map((m) => `mouth-${m}`),
        ...["neutral", "raised", "lowered"].map((e) => `eyes-${e}`),
      ]
        .map((n) => `${n}.webp`)
        .concat("manifest.json")
        .sort(),
    );
  });
  it("keeps the classic screen, Pro gating and the paywall exactly where they were", () => {
    const classic = hector.slice(
      hector.indexOf("private var classicScreen"),
      hector.indexOf("private var callScreen"),
    );
    expect(classic).toContain("HectorHeader(");
    expect(classic).toContain("composer");
    expect(classic).not.toContain("PracticeCallView");
    // Pro gating lives in HectorView, outside the conversation screen, and is untouched.
    expect(hector).toContain("entitlementStore.isProIfKnown == false || showingWelcome");
    expect(hector).toContain("source: .hectorRefused");
    expect(hector).toContain("if tutorError == .notEntitled { showPaywall = true }");
  });
  it("keeps hands-free reachable in the call: its switch in the sheet, Pause/Resume and the status line on the call", () => {
    const callScreen = hector.slice(
      hector.indexOf("private var callScreen"),
      hector.indexOf("private func endCall"),
    );
    // The sheet's own content: the switch must be in it, and so must the first-use note's alert, because a view
    // under a presented sheet cannot present an alert (the switch would ask for a note that never appears).
    const sheet = callScreen.slice(callScreen.indexOf("sheet: {"), callScreen.indexOf(".toolbar("));
    expect(sheet).toMatch(/VStack\(spacing: 0\) \{\s*handsFreeToggle\s*transcript/);
    expect(sheet).toContain(".alert(HandsFreeCopy.firstUseTitle, isPresented: $showHandsFreeNote)");
    expect(sheet).toContain("voice.learnerSetHandsFree(true)");
    expect(call).toMatch(
      /if voice\.isHandsFreeOn \{\s*handsFreeButton\s*\} else \{\s*HoldToTalkButton\(/,
    );
    expect(call).toContain("voice.toggleHandsFreePause()");
    expect(call).toContain(
      "HandsFreeCopy.statusLine(voice.handsFreeStatus, partner: kit.displayName)",
    );
    expect(call).toContain("HandsFreeCopy.pause");
  });
  it("shows no reactions: his endpoint returns no verdict, so the verdict never changes", () => {
    const callScreen = hector.slice(
      hector.indexOf("private var callScreen"),
      hector.indexOf("private func endCall"),
    );
    expect(callScreen).toContain("replyVerdict: replyVerdict");
    expect(hector).toMatch(/private let replyVerdict = AvatarReplyVerdict\(\)/);
    expect(hector).not.toMatch(/replyVerdict = AvatarReplyVerdict\(serial/);
  });
  it("hangs up by stopping the session and offering to call again", () => {
    expect(hector).toContain("private func endCall()");
    expect(hector).toContain('actionTitle: "Call again"');
  });
  it("gives the bars back once the call has ended, and closes the lesson-complete sheet on hang-up", () => {
    // The call hides the tab bar and the sheet's Done button; without this the learner is stuck on the tab.
    expect(hector).toContain(".toolbar(callEnded ? .visible : .hidden, for: .tabBar)");
    expect(hector).toContain(".toolbar(callEnded ? .visible : .hidden, for: .navigationBar)");
    expect(hector).not.toMatch(/\.toolbar\(\.hidden, for: \.tabBar\)/);
    expect(hector).toMatch(/if let onClose \{ onClose\(\) \} else \{ callEnded = true \}/);
    expect(hector).toMatch(
      /conversationStore: conversationStore,\s*streakDays: streakDays,\s*contentStore: contentStore,\s*onClose: onClose/,
    );
  });
  it("says on the call when the microphone is off or would not start, as the classic screen does", () => {
    expect(call).toMatch(/notice \?\? voice\.failure\?\.userMessage\(\) \?\? microphoneMessage/);
    expect(call).toContain("VoiceCopy.microphoneOff");
    expect(call).toContain("VoiceCopy.microphoneCouldNotStart");
  });
});

/**
 * Owner decision: "Add a type box to the call". Hector's call used to hold only the hands-free switch, the transcript and
 * a hint, so a learner on the call could not type. The conversation sheet now mounts the same HectorComposer (one view,
 * one send path), pinned to the bottom safe area so the field rides above the keyboard.
 */
const callSheetComposerProblems = (src: string): string[] => {
  const problems: string[] = [];
  const callScreen = src.slice(
    src.indexOf("private var callScreen"),
    src.indexOf("private func endCall"),
  );
  const sheet = callScreen.slice(callScreen.indexOf("sheet: {"), callScreen.indexOf(".toolbar("));
  if (!/\.safeAreaInset\(edge: \.bottom, spacing: 0\) \{ composer \}/.test(sheet))
    problems.push(
      "the call's conversation sheet does not mount the composer in the bottom safe area",
    );
  // The classic screen keeps its own composer, and both use the one view whose onSend is sendTyped.
  const classic = src.slice(
    src.indexOf("private var classicScreen"),
    src.indexOf("private var callScreen"),
  );
  if (!/\n\s+composer\n/.test(classic)) problems.push("the classic screen lost its composer");
  const composerDef = src.slice(
    src.indexOf("private var composer: some View"),
    src.indexOf("private func correctionCard"),
  );
  if (
    !composerDef.includes("HectorComposer(") ||
    !composerDef.includes("onSend: { sendTyped(draft) }")
  )
    problems.push("the composer no longer sends through sendTyped");
  if ((src.match(/HectorComposer\(/g) ?? []).length !== 1) problems.push("the composer was forked");
  return problems;
};

describe("Hector's call has a type box", () => {
  const src = code(`${APP}/Sources/HectorView.swift`);
  it("mounts the shared composer in the conversation sheet, sending through the one path", () => {
    expect(callSheetComposerProblems(src)).toEqual([]);
  });
  it("keeps the composer's accessibility id single on screen (classic and call are never shown together)", () => {
    const parts = code(`${APP}/Sources/HectorParts.swift`);
    expect(parts.match(/accessibilityIdentifier\("hectorField"\)/g)).toHaveLength(1);
  });
  it("goes red when the composer is taken out of the call's sheet, or its send path is forked", () => {
    const noComposer = src.replace(".safeAreaInset(edge: .bottom, spacing: 0) { composer }", "");
    expect(noComposer).not.toBe(src);
    expect(callSheetComposerProblems(noComposer)).toHaveLength(1);
    const forked = src.replace("onSend: { sendTyped(draft) }", 'onSend: { draft = "" }');
    expect(forked).not.toBe(src);
    expect(callSheetComposerProblems(forked)).not.toEqual([]);
  });
});
