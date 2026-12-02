package com.obsidianmedia.learnwithalphonso.core.logic

import kotlin.test.Test
import kotlin.test.assertEquals

class ProStatusRetryTest {
    @Test fun `the pause grows and is capped, the same as iOS`() {
        assertEquals(2_000L, ProStatusRetry.delayMs(0))
        assertEquals(4_000L, ProStatusRetry.delayMs(1))
        assertEquals(16_000L, ProStatusRetry.delayMs(3))
        assertEquals(30_000L, ProStatusRetry.delayMs(4))
        assertEquals(30_000L, ProStatusRetry.delayMs(99))
    }
}
