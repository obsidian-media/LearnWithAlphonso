import SwiftUI
import SwiftData
import LearnWithAlphonsoKit
import RevenueCat

@main
struct LearnWithAlphonsoApp: App {
    // V4 candidate #2 (real push) -- bridges UIApplicationDelegate's
    // callback-based remote-notification registration into this
    // otherwise pure-SwiftUI app. See AppDelegate.swift's doc comment.
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @State private var session: Session
    /// The learner's AI consent, from the account (see AIConsentStore), shared by every screen that asks.
    @StateObject private var aiConsentStore: AIConsentStore
    @Environment(\.scenePhase) private var scenePhase
    @State private var entitlementStore: EntitlementStore
    @State private var notificationScheduler: NotificationScheduler
    @State private var remotePushRegistrar: RemotePushRegistrar
    @State private var networkMonitor = NetworkMonitor()
    /// A friend invite opened from a Universal Link, waiting for a signed-in learner (FriendInviteAccept.swift).
    @State private var pendingInvite = PendingInvite()
    private let contentStore: ContentStore?
    private let syncQueueStore: SyncQueueStore
    private let podcastDownloadManager: PodcastDownloadManager
    /// The app's one SessionLifecycle. Created here so every store's cleanup is registered
    /// before any view, and so before any sign-out can happen.
    private let sessionLifecycle: SessionLifecycle

    init() {
        // First, so a crash during the rest of startup is captured. Release builds only (see CrashReporting).
        CrashReporting.start()
        // Usage analytics start only if the learner already opted in (see Analytics).
        Analytics.start()
        Analytics.track(.appOpen)
        // A voice clip left in tmp by a process killed mid-decode (Say it right) is removed at launch.
        PronunciationClips.sweepLeftovers()
        // ContentStore reads JSON bundled at build time (see that type's
        // doc comment) -- a failure here means the bundled resources are
        // missing, a build configuration problem, not a runtime one. Still
        // surfaced as a view rather than a crash, since a bad build should
        // fail visibly in TestFlight, not silently terminate on launch.
        contentStore = try? ContentStore()
        // Skip configure entirely when no key resolved (see
        // AppConfig.revenueCatAPIKey's doc comment) -- no provider is built in
        // that case, so nothing touches `Purchases.shared`, which fatalErrors
        // if accessed pre-configure. RevenueCatPurchases and EntitlementStore
        // are inert until start() or a call, so building them below is safe.
        //
        // An under-13 device (FirstRunDevice) never configures RevenueCat: configuring it talks to RevenueCat.
        // With no provider, EntitlementStore and RevenueCatPurchases stay inert.
        let purchasesKey = FirstRunDevice.isBlocked ? nil : AppConfig.revenueCatAPIKey
        if let revenueCatAPIKey = purchasesKey {
            Purchases.configure(withAPIKey: revenueCatAPIKey)
        }

        // Versioned schema and migration plan, with a logged fallback chain (SyncSchema.swift): migrate, else open
        // without the plan, else memory. The persistent store is never abandoned silently.
        let (container, isPersistent) = SyncStoreFactory.makeContainer()
        let queue = SyncQueueStore(modelContext: ModelContext(container), isPersistent: isPersistent)
        syncQueueStore = queue
        // Same container, its own context: the download manager and the
        // sync queue touch different models and should not contend for
        // one context's pending changes.
        let podcastDownloads = PodcastDownloadManager(modelContext: ModelContext(container))
        podcastDownloadManager = podcastDownloads

        let lifecycle = SessionLifecycle()
        let entitlements = EntitlementStore(provider: purchasesKey == nil ? nil : RevenueCatPurchases())
        // The Session is built below, after the core handlers; the queue handler reads the leaving account from it
        // when it runs, which is always after this init.
        let sessionRef = SessionRef()
        AccountDataCleanup.register(
            on: lifecycle,
            queue: queue,
            retiringUserID: { sessionRef.session?.retiringUserID },
            caches: AccountLocalCaches(),
            clearWidget: { WidgetProgressPublisher.clear() },
            // RevenueCat's log-out is a call to RevenueCat: skipped once the device answered Under 13.
            entitlements: BlockAwareEntitlements(inner: entitlements)
        )
        // The first run's answers on this device and "Not now this launch" belong to the account that is leaving
        // (sign-out and account deletion). The under-13 block is the device's, not an account's, and stays.
        lifecycle.register("firstRun") { _ in
            FirstRunDevice.store.clearDraft()
            CompleteProfileSkip.reset()
        }
        // After the core handlers. The player registers PodcastLifecycleHooks.stopPlayback from RootView with
        // the one player it keeps; before that exists there is nothing to stop.
        PodcastAccountCleanup.register(
            on: lifecycle,
            stopPlayback: { PodcastLifecycleHooks.stopPlayback?() },
            removeDownloads: { podcastDownloads.removeAllDownloads() }
        )
        sessionLifecycle = lifecycle
        let session = Session(lifecycle: lifecycle)
        sessionRef.session = session
        let scheduler = NotificationScheduler()
        let pushRegistrar = RemotePushRegistrar()
        // After the handlers above, so the queue and caches are already gone when these run.
        AuthAccountCleanup.register(
            on: lifecycle,
            deviceToken: { pushRegistrar.deviceTokenHex },
            retiringAccessToken: { session.retiringAccessToken },
            unregisterDeviceToken: { token, accessToken in
                guard !FirstRunDevice.isBlocked else { return }
                try await ProgressSyncClient(
                    supabaseURL: AppConfig.supabaseURL,
                    anonKey: AppConfig.supabasePublishableKey,
                    accessToken: accessToken
                ).unregisterDeviceToken(token)
            },
            endServerSession: { accessToken in
                guard !FirstRunDevice.isBlocked else { return }
                try await SupabaseAuthClient(
                    supabaseURL: AppConfig.supabaseURL,
                    publishableKey: AppConfig.supabasePublishableKey
                ).logout(accessToken: accessToken)
            },
            clearLocalNotifications: { await scheduler.cancelAll() },
            appleCredentials: AppleCredentialStore(),
            appleGivenNames: AppleGivenNameStore()
        )
        _session = State(initialValue: session)
        _notificationScheduler = State(initialValue: scheduler)
        // A changed preference re-plans at once (the phone keeps its own copy, so this works offline).
        NotificationPrefsStore.shared.onChange = { [scheduler] in scheduler.replan() }
        _remotePushRegistrar = State(initialValue: pushRegistrar)
        _aiConsentStore = StateObject(wrappedValue: AIConsentStore(backend: SessionAIConsentBackend(session: session)))
        _entitlementStore = State(initialValue: entitlements)
        // A learner on Meadow who updates keeps the snapshot an older build wrote (no theme): hand the widget the
        // theme at every launch, not only when it changes.
        WidgetProgressPublisher.themeChanged(to: AlphonsoThemeManager.shared.themeID.rawValue)
    }

    var body: some Scene {
        WindowGroup {
            if let contentStore {
                RootView(
                    session: session,
                    contentStore: contentStore,
                    entitlementStore: entitlementStore,
                    notificationScheduler: notificationScheduler,
                    remotePushRegistrar: remotePushRegistrar,
                    networkMonitor: networkMonitor,
                    syncQueueStore: syncQueueStore,
                    podcastDownloadManager: podcastDownloadManager
                )
                .task { if !FirstRunDevice.isBlocked { await entitlementStore.start() } }
                .environment(\.sessionLifecycle, sessionLifecycle)
                .environmentObject(aiConsentStore)
                .environment(networkMonitor)
                .environment(pendingInvite)
                .onOpenURL { url in
                    if let code = FriendInviteLink.code(from: url) {
                        pendingInvite.code = code
                    } else {
                        // A referral link (/r/<code>, or the older /?ref=<code>) that reached the app: kept until the account exists. The
                        // site's app-link association covers /invite/* and /r/* (see ReferralLink).
                        ReferralPending.capture(ReferralLink.code(from: url), store: UserDefaultsReferralStore())
                    }
                }
                // Account consent follows the signed-in account and is re-read whenever the app comes forward, so a
                // withdrawal on the web takes effect here without a relaunch.
                .task(id: session.userID) {
                    await aiConsentStore.refresh()
                    await ReferralAutoClaim.run(session: session)
                    await TimeZoneSync.run(session: session)
                }
                .onChange(of: scenePhase) { _, phase in
                    if phase == .active {
                        Task {
                            await aiConsentStore.refresh()
                            await TimeZoneSync.run(session: session)
                            // The permission or the zone may have changed while the app was away.
                            notificationScheduler.replan()
                        }
                    }
                }
            } else {
                DSEmptyState(
                    art: "Alphonso-encouraging", title: "Couldn't load lesson content", message: "Please reinstall the app.")
                    .padding(AlphonsoDS.Space.gutter)
            }
        }
    }
}

/// Account cleanup's entitlement reset, silent on an under-13 device (no RevenueCat call after the choice).
@MainActor
private final class BlockAwareEntitlements: EntitlementResetting {
    let inner: EntitlementStore
    init(inner: EntitlementStore) { self.inner = inner }
    func reset() async {
        guard !FirstRunDevice.isBlocked else { return }
        await inner.reset()
    }
}

/// Lets a lifecycle handler registered before the Session exists read it once it does.
@MainActor
private final class SessionRef {
    weak var session: Session?
}
