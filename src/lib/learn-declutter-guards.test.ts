import fs from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Learn tab declutter (design "Learn A"): one hero, one "For you" rail, a level menu on the units header, and on
 * iOS/Android a slim status row whose streak pill still reaches the streak-freeze shop. Web has behaviour tests
 * (learn.test.tsx, ForYouRail.test.tsx); the native screens cannot run here, so their wiring is pinned from source.
 */
const read = (p: string) => fs.readFileSync(p, "utf8");
const IOS = "ios/LearnWithAlphonso/Sources";
const KT =
  "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/ui/learn";

describe("web Learn", () => {
  const learn = read("src/routes/_authenticated/learn.tsx");
  it("is lessons first (Learn option A): one hero, then the climbing map, and none of the old cards", () => {
    expect(learn).toContain("<LearnHero");
    expect(learn).toContain("<LearnMap");
    expect(learn.indexOf("<LearnHero")).toBeLessThan(learn.indexOf("<LearnMap"));
    for (const gone of [
      "<ForYouRail",
      "<PathCards",
      "<JourneyCard",
      "<SituationsStrip",
      "<RehearsalHero",
      "<RehearsalFirstRunLine",
      "<PlacementOfferCard",
      "<FreezeSavedCard",
      "<ZeroFreezesLine",
      "Jump to current",
    ])
      expect(learn, gone).not.toContain(gone);
    expect(learn).not.toMatch(/<PathCard\b|<WeeklySocialCards\b|<SegmentedControl\b/);
    expect(learn).not.toContain("Review missed items");
  });
  it("the shell's top bar owns the stats: Learn draws no streak or XP pill of its own", () => {
    expect(learn).not.toContain("streakAriaLabel");
    expect(learn).not.toMatch(/🔥|aria-label=\{`\$\{xp\} XP`\}/);
  });
  it("the level picker is a labelled menu on the units header, next to the quiet placement link", () => {
    expect(learn).toMatch(
      /data-learn-units-header[\s\S]*Take placement[\s\S]*Select CEFR level[\s\S]*<select/,
    );
  });
  it("what left Learn went somewhere: review to the hero chip, the rest to Practice and Profile", () => {
    expect(read("src/components/learn/LearnHero.tsx")).toContain('to: "/review"');
    const practice = read("src/components/practice/PracticeFocus.tsx");
    for (const moved of [
      "<RehearsalHero",
      "<RehearsalRailCard",
      "<PinnedRehearsalRows",
      "<RehearsalFirstRunLine",
      "<SituationsStrip",
      "<JourneyCard",
    ])
      expect(practice, moved).toContain(moved);
    expect(read("src/routes/_authenticated/converse.tsx")).toContain("<PracticeFocus");
    const profile = read("src/components/profile/TeamWeeklySection.tsx");
    for (const card of ["<TeamMissionCard", "<WeeklyChallengesCard", "<WeeklyQuestsCard"])
      expect(profile, card).toContain(card);
    expect(read("src/routes/_authenticated/profile.tsx")).toContain("<TeamWeeklySection");
    expect(read("src/routes/_authenticated/learn.tsx")).toContain("<PathReadySheet");
    expect(read("src/routes/_authenticated/learn.tsx")).toContain("<FreezeSavedToast");
  });
});

describe("iOS Learn", () => {
  const browser = read(`${IOS}/LessonBrowserView.swift`);
  const status = read(`${IOS}/StatusHeaderView.swift`);
  it("one map: the climbing map under one Up next hero, no path map, one Continue lesson button in its sheet", () => {
    expect(browser).toContain("LearnClimbMap(");
    expect(browser).toContain("LearnUpNextHero(");
    expect(browser).not.toContain("LearnHeroStage(");
    expect(browser).not.toContain("LearnPathMap(");
    const climb = read(`${IOS}/LearnClimbMap.swift`);
    expect(climb).toContain('"Continue lesson"');
    expect(climb).toContain('"Start lesson"');
    expect(climb.match(/Text\(ctaLabel\)/g)?.length).toBe(1);
  });
  it("the For you rail is gone: Review is the hero's chip, My path opens from its kicker, the rest moved", () => {
    expect(browser).not.toContain("LearnForYouRail(");
    expect(browser).not.toContain("forYouDetail");
    expect(browser).toContain("onReview: { openReviewChip() }");
    expect(browser).toContain("openedPath = OpenedPath(route: .road)");
    expect(browser).toContain("if railPath?.hasNoPath == true { showingPathBuild = true }");
    // The team mission and the weekly challenges are on Profile, Rehearsals and Journeys on Practice.
    expect(read(`${IOS}/ProfileHubView.swift`)).toContain("ProfileWeeklySection(");
    expect(read(`${IOS}/PracticeHubView.swift`)).toContain("PracticePlanSection(");
  });
  it("the rehearsal reminders are kept by an always-on hub, not only by Practice", () => {
    const hub = read(`${IOS}/RehearsalHub.swift`);
    const practice = read(`${IOS}/PracticePlanSection.swift`);
    // The planner feed, the forget and the feature switch live in the hub RootView owns...
    for (const call of [
      "scheduler.updateRehearsals(",
      "scheduler?.forgetRehearsals()",
      "scheduler?.setRehearsalsFeature(",
    ])
      expect(hub, call).toContain(call);
    expect(read(`${IOS}/RootView.swift`)).toContain("LearnSideStateKeeper(");
    expect(read(`${IOS}/RootView.swift`)).toContain("queueRevision: syncQueueStore.queueRevision");
    // ...and the keeper refreshes it on launch, on returning to the foreground and after a lesson.
    const keeper = read(`${IOS}/RehearsalHub.swift`);
    expect(keeper).toContain("if phase == .active");
    expect(keeper).toContain(".onChange(of: queueRevision)");
    expect(keeper).toContain("weekly.loadAll(");
    // Practice no longer feeds or probes on its own (it would only run while that tab is opened).
    for (const gone of [
      "updateRehearsals(",
      "forgetRehearsals(",
      "setRehearsalsFeature(",
      "RehearsalFeature.probe",
    ])
      expect(practice, gone).not.toContain(gone);
    // The anchor that keeps the section's tasks alive while no row is shown.
    expect(practice).toContain("Color.clear.frame(height: 0)");
    // The hub empties itself for another account or course BEFORE its first await, so nothing stale is ever shown.
    const refresh = hub.slice(
      hub.indexOf("func refresh(session: Session"),
      hub.indexOf("func refreshCurrent("),
    );
    expect(refresh.indexOf("adoptIdentity()")).toBeGreaterThan(-1);
    expect(refresh.indexOf("adoptIdentity()")).toBeLessThan(refresh.indexOf("await "));
    // A lesson's signal is never throttled; the foreground return is. Both go through refreshCurrent.
    expect(keeper).toMatch(/onChange\(of: scenePhase\)[\s\S]*?refreshAll\(force: false\)/);
    expect(keeper).toMatch(/onChange\(of: queueRevision\)[\s\S]*?refreshAll\(force: true\)/);
    expect(keeper).toContain("await hub.refreshCurrent(force: force)");
    // Goal changes reach the planner through the hub.
    const browser = read(`${IOS}/LessonBrowserView.swift`);
    expect(browser).toContain("onSaved: { Task { await rehearsalHub.reload() } }");
  });
  it("the hero's review chip is a button with one spoken label, absent at zero", () => {
    const hero = read(`${IOS}/LearnUpNextHero.swift`);
    expect(hero).toContain("if let count = LearnHeroCopy.reviewChipCount(dueCount: dueCount)");
    expect(hero).toContain(
      '.accessibilityLabel(LearnHeroCopy.reviewChipSpoken(dueCount: dueCount) ?? "Review")',
    );
  });
  it("the level picker is a menu on the units header, not a row of capsules", () => {
    expect(browser).toMatch(/LearnUnitsHeader\(\s*selectedLevel: \$selectedLevel/);
    expect(browser).not.toContain("LevelBandPicker");
    expect(browser).toMatch(/struct LearnUnitsHeader[\s\S]*Menu \{[\s\S]*Picker\("Level"/);
  });
  it("the streak pill still reaches the freeze shop, and keeps its protected wording", () => {
    expect(status).toContain("var onStreakTap: (() -> Void)? = nil");
    expect(status).toContain("StreakDisplay.accessibilityLabel(shown)");
    expect(status).toContain("shown.state == .protected");
    expect(browser).toContain("showingFreezeShop.toggle()");
    expect(browser).toContain(
      "if showingFreezeShop, let progress = syncQueueStore.lastKnownProgress()",
    );
  });
});

describe("Android Learn", () => {
  const screen = read(`${KT}/LearnScreen.kt`);
  const climbMap = read(`${KT}/LearnClimbMap.kt`);
  it("the climbing map replaces the hero: one map item, one Continue lesson CTA (in the start sheet), no room hero", () => {
    // One item draws the map from the shared model; the old CurrentUnitCard and its second CTA are gone.
    expect(screen.match(/item\(key = "learn-climb"\)/g)?.length).toBe(1);
    expect(screen).not.toContain('item(key = "current-unit")');
    expect(screen).not.toContain("CurrentUnitCard");
    expect(screen).toContain("LearnMap.of(climbUnits, completedSet, it)");
    // Continue lesson only when the map's next lesson is the course-wide one; the CTA text lives only in the sheet.
    expect(screen).toContain("continueLessonId = currentUnit?.lessonId");
    expect(climbMap).toContain(
      'if (next.lessonId == continueLessonId) "Continue lesson" else "Start lesson"',
    );
    expect(screen).not.toContain('Text("Continue lesson"');
    expect(climbMap.match(/"Continue lesson"/g)?.length).toBe(1);
  });
  it("lessons first: no rail, the hero's review chip and kicker replace it, and each rail detail has its own home", () => {
    // The For you rail is gone (Option A): Review is the hero's chip, My path is the hero's kicker, and the team mission and the
    // weekly challenges and quests are Profile's "This week". Rehearsals went to Practice, first in their section.
    expect(screen).not.toContain("ForYouRail");
    expect(screen).not.toContain('item(key = "review")');
    expect(screen).not.toContain('item(key = "team-mission")');
    expect(screen).toContain("onOpenReview(state.course)");
    expect(screen).toContain("onReview = ::openReviewChip");
    expect(screen).toContain("LearnHeroCopy.reviewTap(dueCount, fixLessonIds)");
    expect(screen).toContain(
      "onPath = { if (pathUi is PathUi.None) onBuildPath() else onOpenPath() }",
    );
    const profile = read(`${KT.replace(/\/learn$/, "/profile")}/WeeklyHubUi.kt`);
    for (const detail of [
      "TeamMissionCard(",
      "ChallengesCard(",
      "QuestsCard(",
      "WeeklyLoadFailedCard(",
    ])
      expect(profile, detail).toContain(detail);
    expect(read(`${KT.replace(/\/learn$/, "/profile")}/ProfileHubScreen.kt`)).toContain(
      "ProfileWeeklySection(container, learn)",
    );
  });
  it("every fold row and the hero's review chip is a button with one spoken label (and an expanded state on the folds)", () => {
    const fold = screen.slice(screen.indexOf("private fun FoldHeaderRow"));
    expect(fold).toContain("clickable(role = Role.Button");
    expect(fold).toContain('contentDescription = "$kind, $label"');
    expect(fold).toContain('"Expanded" else "Collapsed"');
    const hero = read(`${KT}/LearnUpNextHero.kt`);
    const chip = hero.slice(hero.indexOf("private fun ReviewChip"));
    expect(chip).toContain("clickable(role = Role.Button");
    expect(chip).toContain('LearnHeroCopy.reviewChipSpoken(total) ?: "Review"');
  });
  it("the level picker is a menu on the units header", () => {
    expect(screen).toContain("private fun UnitsHeader");
    expect(screen).toContain("DropdownMenu(");
    expect(screen).not.toContain("LevelBandPicker");
  });
  it("the streak pill still reaches the freeze shop, with the protected wording", () => {
    expect(screen).toContain("onToggleFreezeShop");
    expect(screen).toMatch(/if \(onBuyStreakFreeze != null && showFreezeShop\)/);
    expect(screen).toContain("StreakDisplay.accessibilityLabel(streak)");
    expect(screen).toContain("Buy freeze ($STREAK_FREEZE_XP_COST XP)");
  });
  it("the map's start sheet is a bottom sheet with the lesson's chips and both buttons, in a scrolling column", () => {
    const sheet = climbMap.slice(climbMap.indexOf("private fun ClimbStartSheet"));
    expect(sheet).toContain("ModalBottomSheet(");
    expect(sheet).toContain("skipPartiallyExpanded = true");
    expect(sheet).toContain("verticalScroll(rememberScrollState())");
    expect(sheet).toContain("FlowRow(");
    for (const chip of ['"Time"', '"XP"', '"Words"', '"Not now"'])
      expect(sheet, chip).toContain(chip);
  });
  it("the map's next node bobs only on an inner face, never on the clickable node, and not under Reduce Motion", () => {
    const face = climbMap.slice(climbMap.indexOf("private fun BobBox"));
    expect(face).toContain("translationY = dy * density");
    // The clickable node is built where the nodes are placed; it carries no bob.
    const placed = climbMap.slice(
      climbMap.indexOf("climb.nodes.forEachIndexed"),
      climbMap.indexOf("// The summit chest"),
    );
    expect(placed).toContain("clickable(role = Role.Button");
    expect(placed).not.toContain("graphicsLayer");
    expect(climbMap).toContain("val bob = !reduceMotion");
    expect(screen).toContain("rememberReduceMotion()");
  });
});

describe("iOS map is one unit on its own night hill", () => {
  it("the map gets the course-wide Continue lesson and the open-lesson callback", () => {
    const browser = read(`${IOS}/LessonBrowserView.swift`);
    expect(browser).toMatch(
      /LearnClimbMap\(\s*climb: climb,\s*continueLessonID: courseContinueLessonID,\s*userID: session\.userID,\s*covered: [^,]+,\s*onOpenLesson:/,
    );
    expect(read(`${IOS}/LearnFoldViews.swift`)).not.toContain("LessonArt.room");
  });
  it("lessons first: the hero then the map with nothing between, and no rail or path cards", () => {
    const browser = read(`${IOS}/LessonBrowserView.swift`);
    // The order is the Kit's LearnLayout.top, which its own XCTest pins (hero directly followed by map).
    expect(browser).toContain("ForEach(LearnLayout.top(hasClimb: climb != nil), id: \\.self)");
    const kit = read("ios/LearnWithAlphonsoKit/Sources/LearnWithAlphonsoKit/LearnOptionA.swift");
    expect(kit).toContain("hasClimb ? [.status, .hero, .map, .notices]");
    for (const gone of [
      "LearnForYouRail",
      "LearnPathCards",
      "PlacementBannerSection",
      "RehearsalHeroCard",
      "FreezeSavedCard",
      "TeamMissionSection",
    ])
      expect(browser, gone).not.toContain(gone);
  });
});

describe("review follow-ups", () => {
  it("iOS and Android: the streak pill shows a chevron, the Weekly card a claim dot, the path reloads after the planner", () => {
    const status = read(`${IOS}/StatusHeaderView.swift`);
    expect(status).toContain("trailingChevron");
    const browser = read(`${IOS}/LessonBrowserView.swift`);
    // The claim dot moved with the weekly card: it is the Profile tab's badge now.
    expect(read(`${IOS}/RootView.swift`)).toContain(
      "WeeklyHub.showsProfileDot(claimableQuestCount: weeklyHub.claimableCount)",
    );
    expect(browser).toMatch(
      /\.sheet\(isPresented: \$showingPathBuild, onDismiss:[\s\S]*rehearsalHub\.reload\(\)/,
    );
    const screen = read(`${KT}/LearnScreen.kt`);
    // The claim dot moved with the weekly card: it is the Profile tab's badge now (the tab host draws it).
    expect(
      read(
        "android/LearnWithAlphonso/app/src/main/java/com/obsidianmedia/learnwithalphonso/ui/RootScreen.kt",
      ),
    ).toContain("WeeklyHub.showsProfileDot(learnStateHolder.value.quests.count { it.claimable })");
    expect(screen).toContain("LocalDensity.current.fontScale");
    expect(read(`${IOS}/LearnUpNextHero.swift`)).toContain("@ScaledMetric");
  });
  it("web: only the nested card suppresses retry-on-mount, so the Profile section retries a failed load on return", () => {
    expect(read("src/lib/use-team-mission.ts")).toContain("nested ? { retryOnMount: false }");
    expect(read("src/components/profile/TeamWeeklySection.tsx")).toContain(
      "<TeamMissionCard nested />",
    );
  });
});

describe("Learn does not scroll its own hero out of view", () => {
  it("Android: nothing scrolls the list by itself (the Jump to current button went with the current unit's list)", () => {
    const screen = read(`${KT}/LearnScreen.kt`);
    expect(screen).not.toContain("animateScrollToItem");
    expect(screen).not.toContain("Jump to current");
    expect(screen).not.toContain("var scrolled by remember");
  });
  it("iOS: no first-show scroll to the next lesson (the status row and hero are the top)", () => {
    const browser = read(`${IOS}/LessonBrowserView.swift`);
    expect(browser).not.toContain("hasScrolledToContinue");
    expect(browser).not.toContain("scrollProxy.scrollTo(newValue");
  });
});

describe("the hero's unit count is per level on every platform", () => {
  it("web, iOS and Android all count the units of the unit's own level", () => {
    // Web: the climbing map's strip counts the units of the level on screen (learn.test.tsx renders "Unit 1 of N").
    const learn = read("src/routes/_authenticated/learn.tsx");
    expect(learn).toContain("curriculum.filter((u) => u.level === level)");
    expect(learn).toContain("learnMap(mapUnits, completedSet)");
    expect(read(`${IOS}/LessonBrowserView.swift`)).toContain("filter { $0.level == unit.level }");
    // The map is built from the level on screen: the screen's own level-filtered units, and the strip reads "Unit N of M".
    expect(read(`${KT}/LearnScreen.kt`)).toContain("state.unitsForLevel(container.content)");
    expect(read(`${KT}/LearnScreen.kt`)).toContain("climbUnitsOf(units, ");
    expect(read(`${KT}/LearnClimbMap.kt`)).toContain('"Unit ${strip.number} of ${strip.count}');
  });
});

describe("the hero's room is the unit's mapped room on iOS (web and Android draw the climbing map)", () => {
  it("unit u1 (Everyday Basics) maps to one room, and iOS and Android bundle the same table", async () => {
    const { UNIT_ROOMS } = await import("../data/unit-rooms");
    const room = UNIT_ROOMS.u1;
    expect(room).toBeTruthy();
    // iOS and Android bundle the same table, so unit 1 is the same room on all three.
    for (const path of [
      "ios/LearnWithAlphonso/Resources/unit-rooms.json",
      "android/LearnWithAlphonso/app/src/main/assets/content/unit-rooms.json",
    ])
      expect(JSON.parse(read(path)).units.u1, path).toBe(room);
    // The web and Android heroes and their room are gone: the climbing map draws its own night-hill scene
    // (PARITY-SPEC-6). iOS keeps its room hero until its map lands.
    expect(read(`${IOS}/LessonBrowserView.swift`)).toContain(
      "LessonData.roomMap?.roomID(forUnit: unit.id)",
    );
    // Android's Up next hero paints the unit's mapped room behind it (the same bundled table), under the hero-a to hero-b scrim.
    expect(read(`${KT}/LearnScreen.kt`)).toContain(
      'context.assets.open("content/unit-rooms.json")',
    );
    expect(read(`${KT}/LearnScreen.kt`)).toContain("unitRooms[it.id]");
    expect(read(`${KT}/LearnUpNextHero.kt`)).toContain(
      'rememberFirstRunAsset("scenes/$roomId.webp")',
    );
    expect(read(`${KT}/LearnClimbMap.kt`)).toContain(
      "Brush.verticalGradient(listOf(ds.heroA, ds.heroB))",
    );
  });
});
