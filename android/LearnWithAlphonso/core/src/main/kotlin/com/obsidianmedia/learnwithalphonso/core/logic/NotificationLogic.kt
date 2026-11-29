package com.obsidianmedia.learnwithalphonso.core.logic

import com.obsidianmedia.learnwithalphonso.core.net.ReviewItem

/**
 * What is left of NotificationLogic.swift after notifications N2: the local reminders are decided by
 * [NotificationPolicy.plan] (one study slot a day, quiet hours, a cap of 2), so the old fixed 8 pm, 3-hours-after-the-queue,
 * 10 am and "next Monday" calculations are gone. Review due dates are UTC dates, as the server counts them.
 */
fun dueReviewCount(items: List<ReviewItem>, today: String): Int = items.count { it.dueOn <= today }
