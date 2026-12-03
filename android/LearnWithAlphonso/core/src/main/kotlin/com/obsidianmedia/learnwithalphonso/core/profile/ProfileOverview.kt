package com.obsidianmedia.learnwithalphonso.core.profile

import com.obsidianmedia.learnwithalphonso.core.content.Achievement
import com.obsidianmedia.learnwithalphonso.core.logic.LEAGUES
import com.obsidianmedia.learnwithalphonso.core.logic.LEAGUE_THRESHOLDS
import com.obsidianmedia.learnwithalphonso.core.net.FriendProgress
import java.time.DayOfWeek
import java.time.LocalDate
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * The Profile screen's rules (visual round 6, part 4; src/lib/profile-overview.ts on the web, ProfileOverview.swift on
 * iOS). The rows are read in one batch (ProfileOverviewClient.kt); everything the screen shows is derived here, so no
 * number is typed into a view. A day is the UTC date of the server clock, the same day the streak counts.
 */
data class ProfileActivityDay(val day: String, val xp: Int)
data class ProfileSpeechDay(val day: String, val seconds: Int)
data class ProfileCompletion(val lessonId: String, val language: String, val correct: Int, val total: Int)
data class ProfileWeakItem(val label: String, val display: String, val lapses: Int, val repetitions: Int)
data class ProfileWeaknessEvent(val category: String, val eventType: String, val createdAt: String)
data class ProfileCourseProgress(val course: String, val xp: Int, val cefrLevel: String, val leagueTier: String)
data class ProfileAchievementRow(val id: String, val progress: Int, val unlockedAt: String?)
data class ProfileLearningDay(val day: String, val lessonSeconds: Int, val practiceSeconds: Int)
data class ProfileLeagueStanding(val leagueTier: String, val rank: Int, val size: Int, val weekStart: String, val weekEnd: String, val weekXp: Int)
data class ProfileSkillDay(val day: String, val skill: String, val right: Int, val total: Int)
data class ProfileSkillScore(val skill: String, val answered: Int, val pct: Int?)

data class ProfileOverviewData(
    val today: String,
    val course: String,
    val displayName: String? = null,
    val avatarSeed: String? = null,
    /** Set only while the learner's flag is on. */
    val country: String? = null,
    val courses: List<ProfileCourseProgress> = emptyList(),
    val streak: Int = 0,
    val longestStreak: Int = 0,
    val streakFreezes: Int = 0,
    /** user_progress.last_active_date and day_basis, and the learner's own day: what the shown streak is read from (StreakDisplay). */
    val lastActiveDate: String? = null,
    val dayBasis: String? = null,
    val localToday: String? = null,
    val completions: List<ProfileCompletion> = emptyList(),
    val activity: List<ProfileActivityDay> = emptyList(),
    val bestDayXp: Int = 0,
    val speech: List<ProfileSpeechDay> = emptyList(),
    val weakItems: List<ProfileWeakItem> = emptyList(),
    val savedWords: Int = 0,
    val weaknessEvents: List<ProfileWeaknessEvent> = emptyList(),
    val achievements: List<ProfileAchievementRow> = emptyList(),
    val friends: List<FriendProgress> = emptyList(),
    val learning: List<ProfileLearningDay> = emptyList(),
    val masteredWords: Int = 0,
    val league: ProfileLeagueStanding? = null,
    val timeZone: String? = null,
    val skills: List<ProfileSkillDay> = emptyList(),
)

object ProfileMath {
    const val HEAT_MAP_MONTHS = 3
    const val FRIENDS_WEEK_DAYS = 7
    val LEVEL_ORDER = listOf("A1", "A2", "B1", "B2", "C1", "C2")

    private fun date(day: String): LocalDate = LocalDate.parse(day)
    fun addDays(day: String, n: Int): String = date(day).plusDays(n.toLong()).toString()

    /**
     * Today as the streak counts it: the learner's LOCAL calendar date in their stored zone (learner_time_zones), the day
     * the server books (20261114100000_local_days.sql). With no usable stored zone the server books the UTC date, so this
     * does too (not the device's zone): the week strip, the heat map and the goal rings read this day, and must agree with
     * the streak about which day a lesson counted for. The app sends the zone after sign-in (MainActivity).
     */
    fun streakToday(nowMillis: Long = System.currentTimeMillis(), timeZone: String?): String {
        val stored = timeZone?.takeIf { it.isNotBlank() }?.let { runCatching { java.time.ZoneId.of(it) }.getOrNull() }
        return java.time.Instant.ofEpochMilli(nowMillis).atZone(stored ?: java.time.ZoneOffset.UTC).toLocalDate().toString()
    }

    /** Monday of the week holding [day]. */
    fun weekStart(day: String): String = date(day).with(DayOfWeek.MONDAY).toString()

    /** Exactly [HEAT_MAP_MONTHS] calendar months ending today: the day after the same date 3 months ago (clamped). */
    fun threeMonthsWindow(today: String): Pair<String, String> =
        Pair(date(today).minusMonths(HEAT_MAP_MONTHS.toLong()).plusDays(1).toString(), today)

    data class HeatCell(val day: String, val xp: Int, val level: Int, val inRange: Boolean)
    data class HeatMap(val weeks: List<List<HeatCell>>, val activeDays: Int, val start: String, val end: String)

    /** Monday-first week columns over the 3-month window. Level is the day's XP against the learner's best day in it. */
    fun heatMap(today: String, rows: List<ProfileActivityDay>): HeatMap {
        val (start, end) = threeMonthsWindow(today)
        val xpByDay = HashMap<String, Int>()
        for (r in rows) if (r.day in start..end) xpByDay[r.day] = (xpByDay[r.day] ?: 0) + r.xp
        val maxXp = xpByDay.values.maxOrNull() ?: 0
        val weeks = ArrayList<List<HeatCell>>()
        var w = weekStart(start)
        while (w <= end) {
            weeks.add((0 until 7).map { i ->
                val day = addDays(w, i)
                val inRange = day in start..end
                val xp = if (inRange) xpByDay[day] ?: 0 else 0
                val level = if (xp > 0 && maxXp > 0) min(4, max(1, ceil(4.0 * xp / maxXp).toInt())) else 0
                HeatCell(day, xp, level, inRange)
            })
            w = addDays(w, 7)
        }
        return HeatMap(weeks, xpByDay.values.count { it > 0 }, start, end)
    }

    enum class RingState { DONE, MISSED, TODAY, FUTURE }
    data class RingDay(val day: String, val xp: Int, val seconds: Int, val state: RingState)
    data class Week(val days: List<RingDay>, val activeDays: Int, val minutesSpoken: Int)

    /** This week, Monday to Sunday. A day is done when it earned XP: the rule that keeps the streak alive. */
    fun weekRings(today: String, activity: List<ProfileActivityDay>, speech: List<ProfileSpeechDay>): Week {
        val monday = weekStart(today)
        val xp = HashMap<String, Int>().also { m -> activity.forEach { m[it.day] = (m[it.day] ?: 0) + it.xp } }
        val spoken = HashMap<String, Int>().also { m -> speech.forEach { m[it.day] = (m[it.day] ?: 0) + it.seconds } }
        val days = (0 until 7).map { i ->
            val day = addDays(monday, i)
            val dayXp = xp[day] ?: 0
            val state = when {
                day > today -> RingState.FUTURE
                dayXp > 0 -> RingState.DONE
                day == today -> RingState.TODAY
                else -> RingState.MISSED
            }
            RingDay(day, dayXp, if (day > today) 0 else spoken[day] ?: 0, state)
        }
        return Week(days, days.count { it.xp > 0 }, (days.sumOf { it.seconds } / 60.0).roundToInt())
    }

    data class BigNumbers(
        val streak: Int, val longestStreak: Int, val courseXp: Int, val xpThisWeek: Int,
        val wordsLearned: Int, val savedWords: Int, val lessonsDone: Int, val accuracyPct: Int?,
        /** The same displayed streak as the Learn header: protected while a freeze keeps it alive. */
        val streakState: com.obsidianmedia.learnwithalphonso.core.logic.StreakDisplay.State =
            com.obsidianmedia.learnwithalphonso.core.logic.StreakDisplay.State.ACTIVE,
    )

    /** [vocabTerms] maps a finished lesson id to the words it teaches (the app's content), so this stays pure. */
    fun bigNumbers(o: ProfileOverviewData, vocabTerms: (String) -> List<String>): BigNumbers {
        val mine = o.completions.filter { it.language == o.course }
        val correct = mine.sumOf { it.correct }
        val total = mine.sumOf { it.total }
        val monday = weekStart(o.today)
        val shown = com.obsidianmedia.learnwithalphonso.core.logic.StreakDisplay.shown(
            o.streak, o.lastActiveDate, o.streakFreezes, o.dayBasis, o.localToday ?: o.today,
        )
        return BigNumbers(
            streak = shown.streak,
            streakState = shown.state,
            longestStreak = o.longestStreak,
            courseXp = o.courses.firstOrNull { it.course == o.course }?.xp ?: 0,
            xpThisWeek = o.activity.filter { it.day >= monday && it.day <= o.today }.sumOf { it.xp },
            wordsLearned = mine.flatMap { vocabTerms(it.lessonId) }.map { it.lowercase() }.toSet().size,
            savedWords = o.savedWords,
            lessonsDone = mine.size,
            accuracyPct = if (total > 0) (100.0 * correct / total).roundToInt() else null,
        )
    }

    data class Records(val bestDayXp: Int, val bestStreak: Int, val perfectLessons: Int)

    fun personalRecords(o: ProfileOverviewData) =
        Records(o.bestDayXp, o.longestStreak, o.completions.count { it.total > 0 && it.correct == it.total })

    data class LevelProgress(val level: String, val next: String?, val done: Int, val total: Int, val pct: Int, val unitsLeft: Int)

    /** [units] is each unit's lesson ids for the learner's level in this course. */
    fun levelProgress(cefr: String, units: List<List<String>>, completed: Set<String>): LevelProgress {
        val level = if (cefr in LEVEL_ORDER) cefr else "A1"
        val lessons = units.flatten()
        val finished = lessons.count { it in completed }
        return LevelProgress(
            level, LEVEL_ORDER.getOrNull(LEVEL_ORDER.indexOf(level) + 1), finished, lessons.size,
            if (lessons.isEmpty()) 0 else (100.0 * finished / lessons.size).roundToInt(),
            units.count { u -> !u.all { it in completed } },
        )
    }

    /** The weak spots to fix first: the most-missed, then the least-practiced. */
    fun weakSpots(items: List<ProfileWeakItem>, n: Int = 3): Pair<List<ProfileWeakItem>, Int> =
        Pair(items.sortedWith(compareByDescending<ProfileWeakItem> { it.lapses }.thenBy { it.repetitions }).take(n), items.size)

    /** Open weakness categories, most open first (detected minus resolved). */
    fun openMemoryCategories(events: List<ProfileWeaknessEvent>): List<String> {
        class Acc(var open: Int, var last: String)
        val by = LinkedHashMap<String, Acc>()
        for (e in events) {
            val v = by.getOrPut(e.category) { Acc(0, e.createdAt) }
            v.open += if (e.eventType == "detected") 1 else -1
            if (e.createdAt > v.last) v.last = e.createdAt
        }
        return by.entries.filter { it.value.open > 0 }
            .sortedWith(compareByDescending<Map.Entry<String, Acc>> { it.value.open }.thenByDescending { it.value.last }.thenBy { it.key })
            .map { it.key }
    }

    sealed class HectorCard {
        data class Pro(val topics: List<String>) : HectorCard()
        data class Teaser(val topics: List<String>) : HectorCard()
    }

    /**
     * "Hector noticed". Pro: the open weakness categories Hector is primed with. Free: a teaser built ONLY from the
     * learner's own weak spots on this course; it never reads Hector's memory, and with no weak spot there is no card.
     */
    /** [pro] is null while the entitlement has not been read: no card then, never the free teaser for a paying learner. */
    fun hectorCard(pro: Boolean?, weakItems: List<ProfileWeakItem>, weaknessEvents: List<ProfileWeaknessEvent>): HectorCard? {
        if (pro == null) return null
        if (pro) {
            val topics = openMemoryCategories(weaknessEvents).take(2).map { it.replace("-", " ") }
            return if (topics.isEmpty()) null else HectorCard.Pro(topics)
        }
        val topics = weakSpots(weakItems, 2).first.map { it.display }
        return if (topics.isEmpty()) null else HectorCard.Teaser(topics)
    }

    /** "a", "a and b", "a, b and c". */
    fun joinTopics(topics: List<String>): String =
        if (topics.size <= 1) topics.firstOrNull() ?: "" else topics.dropLast(1).joinToString(", ") + " and " + topics.last()

    fun achievementStats(o: ProfileOverviewData): Map<String, Int> = mapOf(
        "streak" to o.streak,
        // A badge unlocks when any one course's XP passes the threshold.
        "xp" to (o.courses.maxOfOrNull { it.xp } ?: 0),
        "perfect" to personalRecords(o).perfectLessons,
        "lessons" to o.completions.size,
        "league" to (o.achievements.filter { it.id.startsWith("league_") }.maxOfOrNull { it.progress } ?: 0),
        "freeze" to o.streakFreezes,
    )

    /** The locked badge closest to done. The team badge is granted by the server only, so never "in reach". */
    fun nextAchievement(stats: Map<String, Int>, unlocked: Set<String>, catalog: List<Achievement>): Pair<Achievement, Int>? {
        var best: Triple<Achievement, Int, Double>? = null
        for (a in catalog) {
            if (a.category == "team" || a.id in unlocked || a.threshold <= 0) continue
            val value = stats[a.category] ?: 0
            val ratio = value.toDouble() / a.threshold
            if (ratio >= 1) continue
            if (best == null || ratio > best.third) best = Triple(a, value, ratio)
        }
        return best?.let { Pair(it.first, it.second) }
    }

    data class LeagueStatus(val tier: String, val next: String?, val xpToNext: Int)

    /** Tiers are promoted by this course's XP passing LEAGUE_THRESHOLDS, never demoted. */
    fun leagueStatus(tier: String, courseXp: Int): LeagueStatus {
        val idx = max(0, LEAGUES.indexOf(tier))
        val next = LEAGUES.getOrNull(idx + 1)
        return LeagueStatus(tier, next, if (next == null) 0 else max(0, LEAGUE_THRESHOLDS[idx + 1] - courseXp))
    }

    /** The friends board's week: the last 7 days including today. */
    fun rollingWeekXp(today: String, activity: List<ProfileActivityDay>): Int {
        val from = addDays(today, -(FRIENDS_WEEK_DAYS - 1))
        return activity.filter { it.day >= from && it.day <= today }.sumOf { it.xp }
    }

    data class FriendWeekRow(val key: String, val displayName: String, val avatarSeed: String, val weekXp: Int, val isYou: Boolean)

    fun friendsWeek(friends: List<FriendProgress>, meName: String, meSeed: String, meWeekXp: Int, max: Int = 5): List<FriendWeekRow> {
        val rows = (friends.map { FriendWeekRow(it.userId, it.displayName, it.avatarSeed, it.weekXp, false) } +
            FriendWeekRow("you", meName, meSeed, meWeekXp, true))
            .sortedWith(compareByDescending<FriendWeekRow> { it.weekXp }.thenByDescending { it.isYou })
        if (rows.size <= max) return rows
        val you = rows.indexOfFirst { it.isYou }
        return if (you < max) rows.take(max) else rows.take(max - 1) + rows[you]
    }

    /** The learner's flag, only while they turned it on (profiles.country is set only then). null hides it. */
    fun flagEmoji(country: String?, showFlag: Boolean = true): String? {
        val code = country?.uppercase() ?: return null
        if (!showFlag || code.length != 2 || !code.all { it in 'A'..'Z' }) return null
        return code.map { String(Character.toChars(127397 + it.code)) }.joinToString("")
    }

    /** What TalkBack says for a leaderboard row's flag: the code stays available though the flag is a picture. */
    fun flagAccessibilityLabel(country: String?): String? =
        if (flagEmoji(country) == null) null else "Country ${country!!.uppercase()}"

    const val SKILL_WINDOW_DAYS = 28
    val SKILLS = listOf("listening", "speaking", "vocabulary", "grammar", "reading")

    /** Always the five skills, in order; pct is null until the skill has an answer in the window. */
    fun skillScores(rows: List<ProfileSkillDay>, today: String, windowDays: Int = SKILL_WINDOW_DAYS): List<ProfileSkillScore> {
        val from = addDays(today, -(windowDays - 1))
        val inWindow = rows.filter { it.day >= from && it.day <= today }
        return SKILLS.map { skill ->
            val mine = inWindow.filter { it.skill == skill }
            val answered = mine.sumOf { it.total }
            val right = mine.sumOf { it.right }
            // Half up, like JS Math.round.
            ProfileSkillScore(skill, answered, if (answered > 0) Math.floor(100.0 * right / answered + 0.5).toInt() else null)
        }
    }

    /** Whole minutes learned on [day] (lessons plus practice), floored. */
    fun learningMinutes(rows: List<ProfileLearningDay>, day: String): Int =
        rows.filter { it.day == day }.sumOf { it.lessonSeconds + it.practiceSeconds } / 60

    data class DailyGoal(val minutes: Int, val goalMinutes: Int, val reached: Boolean)

    fun dailyGoalProgress(rows: List<ProfileLearningDay>, day: String, goalMinutes: Int): DailyGoal {
        val minutes = learningMinutes(rows, day)
        return DailyGoal(minutes, goalMinutes, goalMinutes > 0 && minutes >= goalMinutes)
    }

    data class GoalRingDay(val day: String, val minutes: Int, val goalMinutes: Int, val state: RingState)
    data class GoalRings(val days: List<GoalRingDay>, val metDays: Int)

    /**
     * This week's rings against the learner's own daily goal in learning minutes. A day is done when its minutes reach
     * the goal. The streak is NOT computed here: it keeps its XP rule.
     */
    fun goalRings(today: String, learning: List<ProfileLearningDay>, goalMinutes: Int): GoalRings {
        val monday = weekStart(today)
        val days = (0 until 7).map { i ->
            val day = addDays(monday, i)
            val p = dailyGoalProgress(learning, day, goalMinutes)
            val state = when {
                day > today -> RingState.FUTURE
                p.reached -> RingState.DONE
                day == today -> RingState.TODAY
                else -> RingState.MISSED
            }
            GoalRingDay(day, if (day > today) 0 else p.minutes, goalMinutes, state)
        }
        return GoalRings(days, days.count { it.state == RingState.DONE })
    }

    /** "ends Mon, Nov 9": when the league week closes (the last moment of its Sunday UTC), in the learner's zone. Display only. */
    fun leagueWeekEnds(weekEnd: String, timeZone: String?): String {
        val zone = runCatching { java.time.ZoneId.of(timeZone!!) }.getOrDefault(java.time.ZoneOffset.UTC)
        val end = LocalDate.parse(weekEnd).atTime(23, 59, 59).atZone(java.time.ZoneOffset.UTC).withZoneSameInstant(zone)
        val fmt = java.time.format.DateTimeFormatter.ofPattern("EEE, MMM d", java.util.Locale.US)
        return "ends " + fmt.format(end)
    }

    /** How far through this tier's XP span the learner is, 0 to 100; 100 at the top tier. Never outside that range. */
    fun leaguePct(tier: String, courseXp: Int): Int {
        val idx = max(0, LEAGUES.indexOf(tier))
        if (idx + 1 >= LEAGUES.size) return 100
        val floor = LEAGUE_THRESHOLDS[idx]
        val ceiling = LEAGUE_THRESHOLDS[idx + 1]
        val raw = (courseXp - floor) * 100.0 / max(1, ceiling - floor)
        return raw.roundToInt().coerceIn(0, 100)
    }

    /**
     * The lessons still to finish at the learner's CEFR level. Alphonso has no numbered XP level, so the hero's ring
     * and bar show this level's lesson progress and never state an "XP to next level" the app does not track.
     */
    fun lessonsLeft(p: LevelProgress): Int = max(0, p.total - p.done)

    data class StripDay(val day: String, val state: RingState, val spoken: String)

    /** [measuredInMinutes] is true when the days are measured against the learner's goal; false for the XP rule. */
    data class WeekStrip(val days: List<StripDay>, val doneDays: Int, val measuredInMinutes: Boolean, val minutesSpoken: Int)

    /**
     * The seven days of this week as the Overview strip shows them: against the learner's own daily goal in learning
     * minutes when they chose one, otherwise by the XP rule the streak uses.
     */
    fun weekStrip(
        today: String, activity: List<ProfileActivityDay>, speech: List<ProfileSpeechDay>,
        learning: List<ProfileLearningDay>, goalMinutes: Int?,
    ): WeekStrip {
        val week = weekRings(today, activity, speech)
        fun word(s: RingState) = when (s) {
            RingState.FUTURE -> "still to come"
            RingState.TODAY -> "not yet today"
            else -> "goal not met"
        }
        if (goalMinutes != null && goalMinutes > 0) {
            val g = goalRings(today, learning, goalMinutes)
            val days = g.days.map { StripDay(it.day, it.state, if (it.state == RingState.DONE) "${it.minutes} min, goal met" else word(it.state)) }
            return WeekStrip(days, g.metDays, true, week.minutesSpoken)
        }
        val days = week.days.map { StripDay(it.day, it.state, if (it.state == RingState.DONE) "${it.xp} XP" else word(it.state)) }
        return WeekStrip(days, days.count { it.state == RingState.DONE }, false, week.minutesSpoken)
    }

    /**
     * The countries whose flag Profile draws (res/drawable/flag_<cc>.xml; scripts/generate-profile-flags.mjs). Any other
     * country shows its two-letter code in a chip, never the flag emoji.
     */
    val DRAWN_FLAGS: Set<String> = setOf(
        "AR", "AT", "AU", "BE", "BG", "BR", "CA", "CH", "CN", "CO", "DE", "EE",
        "ES", "FR", "GB", "HU", "ID", "IE", "IN", "IR", "IT", "JP", "KR", "LT",
        "LU", "MC", "MX", "NL", "PE", "PL", "PT", "RO", "RU", "SE", "TR", "UA",
        "US",
    )

    /** The drawn flag's code for a country, or null when there is no drawing (or no flag to show at all). */
    fun drawnFlagCode(country: String?): String? = country?.uppercase()?.takeIf { it in DRAWN_FLAGS }

    const val SHARE_APP_NAME = "Learn with Alphonso"

    /** Every line of text on the share card: real stats only, no link. */
    fun shareCardLines(name: String, courseLabel: String, level: String, streak: Int, minutesSpoken: Int, xpThisWeek: Int): List<String> = listOf(
        SHARE_APP_NAME, "$name's week", "$courseLabel $level",
        streak.toString(), "day streak",
        minutesSpoken.toString(), if (minutesSpoken == 1) "minute spoken" else "minutes spoken",
        xpThisWeek.toString(), "XP this week",
    )
}
