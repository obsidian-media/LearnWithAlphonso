import Foundation

// The rules behind the Learn tab "Option A" (lessons first): what Learn draws and in what order, the hero's review chip,
// the placement link, the one-time "Your path is ready" sheet, and where Rehearsals, Journeys, the team mission and the
// weekly challenges live now. The views only draw these answers.

/// A block at the top of the Learn list, in the order it is drawn.
public enum LearnSection: String, Equatable, Sendable {
    case status, hero, map, notices
}

public enum LearnLayout {
    /// The top of Learn. With a climb the Up next hero sits directly on the map: nothing is ever drawn between them
    /// (that was the whole complaint: the lessons were buried under cards). The slim notices come after the map.
    public static func top(hasClimb: Bool) -> [LearnSection] {
        hasClimb ? [.status, .hero, .map, .notices] : [.status, .notices]
    }

    /// "Take placement" in the units header: only while placement is still offered, i.e. the course's placement is not
    /// taken and the check has finished on a settled onboarding.
    public static func showsPlacementLink(placementTaken: Bool, checking: Bool, onboardingSettled: Bool) -> Bool {
        onboardingSettled && !checking && !placementTaken
    }
}

public enum LearnHeroCopy {
    /// "Up next · Unit 2 · The Daily Routine".
    public static func kicker(unitNumber: Int, unitTitle: String) -> String {
        "Up next \u{00B7} Unit \(unitNumber) \u{00B7} \(unitTitle)"
    }

    /// The count in the "+ N to review" chip; nil (no chip at all) when nothing is due.
    public static func reviewChipCount(dueCount: Int) -> String? { ReviewBadge.text(dueCount: dueCount) }

    public static func reviewChipSpoken(dueCount: Int) -> String? {
        guard dueCount > 0 else { return nil }
        return dueCount == 1 ? "1 item to review" : "\(dueCount) items to review"
    }
}

/// "Your path is ready" is a one-time sheet on Learn now, not a card that stays.
public enum PathReadySheet {
    public static func seenKey(userID: String, course: String) -> String { "pathReadySheetSeen.v1.\(userID).\(course)" }

    /// Shown when the goal is only a suggestion and this learner has not met the sheet for this course yet.
    public static func shouldShow(goalIsSuggested: Bool, alreadySeen: Bool) -> Bool { goalIsSuggested && !alreadySeen }
}

/// A row of the "Your rehearsal" / "Your journey" section at the top of Practice.
public enum PracticePlanRow: Hashable, Sendable {
    case rehearsalHero, rehearsalEntry, rehearsalPinned, rehearsalMore, journeyStrip, journeyCard
}

public enum PracticePlan {
    /// The same conditions the Learn tab used. Nothing rehearsal-shaped while Rehearsals are off. On the event day the
    /// warm-up hero is shown (and the pinned row is not repeated). The journey rows depend only on the journey read.
    public static func rows(
        rehearsalsOn: Bool, heroPinned: Bool, pinned: Bool, moreLink: Bool, journeyStrip: Bool, journeyCard: Bool
    ) -> [PracticePlanRow] {
        var out: [PracticePlanRow] = []
        if rehearsalsOn {
            if heroPinned { out.append(.rehearsalHero) }
            out.append(.rehearsalEntry)
            if pinned && !heroPinned { out.append(.rehearsalPinned) }
            if moreLink { out.append(.rehearsalMore) }
        }
        if journeyStrip { out.append(.journeyStrip) }
        if journeyCard { out.append(.journeyCard) }
        return out
    }
}

/// A block of the Profile "This week" section (the team mission and the weekly challenges moved here from Learn).
public enum WeeklyHubSection: Equatable, Sendable {
    case team, loadFailed, challenges, quests
}

public enum WeeklyHub {
    /// The same conditions the Learn rail detail used: the team mission only with a mission, the challenges and quests
    /// only when there are some, and the retry line whenever a read failed.
    public static func sections(missionPresent: Bool, challengeCount: Int, questCount: Int, readFailed: Bool) -> [WeeklyHubSection] {
        var out: [WeeklyHubSection] = []
        if missionPresent { out.append(.team) }
        if readFailed { out.append(.loadFailed) }
        if challengeCount > 0 { out.append(.challenges) }
        if questCount > 0 { out.append(.quests) }
        return out
    }

    /// The dot on the Profile tab: there is no "new" signal for these, so it shows while a weekly quest reward is waiting
    /// to be claimed (the same signal the old rail's dot used).
    public static func showsProfileDot(claimableQuestCount: Int) -> Bool { claimableQuestCount > 0 }
}
