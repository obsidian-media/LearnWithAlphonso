package com.obsidianmedia.learnwithalphonso.ui.paywall

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.LiveRegionMode
import com.obsidianmedia.learnwithalphonso.AppContainer
import com.obsidianmedia.learnwithalphonso.core.logic.ProStatusCopy
import com.obsidianmedia.learnwithalphonso.core.logic.ProStatusRetry
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import kotlinx.coroutines.delay
import com.obsidianmedia.learnwithalphonso.ui.firstrun.BodyType
import com.obsidianmedia.learnwithalphonso.ui.theme.AlphonsoTokens
import com.obsidianmedia.learnwithalphonso.ui.theme.LocalAlphonsoTokens

/**
 * Shown while the store has not answered yet (Pro "unknown"): neither the paywall nor Pro content, so a paying learner
 * never sees the paywall flash or a false "Welcome to Pro". It asks the store again, so the wait ends with the network.
 */
@Composable
fun ProStatusLoading(container: AppContainer) {
    val ds = LocalAlphonsoTokens.current
    // Asks again with a growing pause, and at once when the network comes back (online is the effect's key).
    val online by container.connectivity.isConnected.collectAsState()
    LaunchedEffect(online) {
        var attempt = 0
        while (online && !container.entitlements.state.value.known) {
            container.entitlements.retryIfUnknown()
            if (container.entitlements.state.value.known) break
            delay(ProStatusRetry.delayMs(attempt++))
        }
    }
    Column(
        Modifier.fillMaxSize().background(ds.surface).testTag("pro-status-loading").semantics { liveRegion = LiveRegionMode.Polite },
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(AlphonsoTokens.Space.s3, Alignment.CenterVertically),
    ) {
        CircularProgressIndicator(color = ds.action)
        Text(ProStatusCopy.CHECKING, style = BodyType, color = ds.inkSoft)
    }
}
