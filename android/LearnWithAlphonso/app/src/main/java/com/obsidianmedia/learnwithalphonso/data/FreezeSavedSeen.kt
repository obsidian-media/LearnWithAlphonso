package com.obsidianmedia.learnwithalphonso.data

import android.content.SharedPreferences

/**
 * The last "your freeze saved your streak" day the learner has seen and dismissed, for one signed-in account
 * (`freezeSavedSeen.<userId>`). The card shows again only for a later saved day.
 */
interface FreezeSavedSeen {
    fun seenOn(): String?
    fun markSeen(day: String)
}

class PrefsFreezeSavedSeen(private val prefs: SharedPreferences, userId: String?) : FreezeSavedSeen {
    private val key = "freezeSavedSeen.${userId.orEmpty()}"
    override fun seenOn(): String? = prefs.getString(key, null)
    override fun markSeen(day: String) {
        prefs.edit().putString(key, day).apply()
    }
}

/** Nothing remembered between launches: the default when no store is given (tests, a signed-out build). */
class MemoryFreezeSavedSeen(private var seen: String? = null) : FreezeSavedSeen {
    override fun seenOn(): String? = seen
    override fun markSeen(day: String) {
        seen = day
    }
}
