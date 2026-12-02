import SwiftUI
import StoreKit
import LearnWithAlphonsoKit

/// The Pro paywall (reached from the Hector tab). Every string, state and text role comes
/// from the Kit's `PaywallPresentation`. This view only lays it out, and it states no
/// price, period, trial or product name of its own.
///
/// Prominence rule (App Store 3.1.2): the price line and the trial line use
/// `presentation.priceStyle` / `trialStyle` through `font(_:)` and nothing else. The Kit
/// test `PaywallPresentationTests.testInvariantsHoldInEveryState` pins that the price
/// style is at least the trial style.
struct PaywallView: View {
    let entitlementStore: EntitlementStore
    /// Why it opened; recorded on the RevenueCat customer when a purchase starts.
    let source: PaywallSource
    /// Set when the paywall is a sheet: a Close button, and it closes itself once Pro is active.
    var onClose: (() -> Void)? = nil

    // Apple's own recommendation is a direct in-app path to subscription management, not
    // just instructions to go find Settings yourself. manageSubscriptionsSheet is the
    // StoreKit 2 modifier for exactly this: no navigation, no Settings.
    @State private var isPresentingManageSubscriptions = false
    @Environment(\.openURL) private var openURL

    @Environment(\.alphonsoDS) private var ds
    @Environment(\.paywallLearner) private var learner
    /// Pro just landed (a purchase or a restore): show Hector's welcome.
    @State private var welcome = false
    /// Tells a host that swaps this view away once Pro is active (the Hector tab) to keep it for the welcome.
    var onWelcome: ((Bool) -> Void)? = nil

    var body: some View {
        let presentation = entitlementStore.presentation
        let state = entitlementStore.state
        Group {
            if welcome {
                ProWelcomeView(name: learner.name, course: learner.course) {
                    welcome = false
                    onWelcome?(false)
                    onClose?()
                }
            } else {
                paywall(presentation, state: state)
            }
        }
        .task {
            entitlementStore.presented(from: source)
            Analytics.track(.paywallViewed, ["source": source.rawValue])
            await entitlementStore.loadOffering()
        }
        .onChange(of: state.notice) { _, notice in
            // Purchase and restore results appear below the buttons; tell VoiceOver.
            guard let notice else { return }
            switch notice {
            case .info(let text), .error(let text):
                AccessibilityNotification.Announcement(text).post()
            }
        }
        .manageSubscriptionsSheet(isPresented: $isPresentingManageSubscriptions)
        // The welcome is for a learner who was free and became Pro in this session (a purchase, a restore, an approved
        // Ask to Buy). An entitlement that was merely unread and then answered "Pro" is not a purchase.
        .onChange(of: entitlementStore.isProIfKnown) { old, new in
            if ProWelcomePolicy.shouldWelcome(from: old, to: new) {
                welcome = true
                onWelcome?(true)
            }
        }
        .overlay(alignment: .topTrailing) {
            if let onClose {
                Button(action: onClose) {
                    Image(systemName: "xmark")
                        .dsText(.headline)
                        .foregroundStyle(ds.brand)
                        .frame(width: AlphonsoDS.Space.minTouch, height: AlphonsoDS.Space.minTouch)
                        .background(ds.card.opacity(0.9), in: Circle())
                }
                .padding(AlphonsoDS.Space.s3)
                .accessibilityLabel("Close")
                .accessibilityIdentifier("paywallClose")
            }
        }
    }

    private func paywall(_ presentation: PaywallPresentation, state: EntitlementState) -> some View {
        ScrollView {
            VStack(spacing: AlphonsoDS.Space.s4) {
                PaywallRoomTop(name: learner.name)
                VStack(spacing: AlphonsoDS.Space.s4) {
                    PaywallHeadline()
                    PaywallExampleCall(course: learner.course)
                    PaywallFacts()
                    if presentation.state == .loaded { ProCardBanner(name: learner.name) }
                    PaywallFreeRow()

                    offer(presentation, state: state)

                    if let notice = state.notice {
                        noticeText(notice)
                        // A purchase or restore that failed: the message stays and "Get help" sits under it (the
                        // approved Help mock), shown only when the app can open the chat.
                        if case .error = notice { GetHelpButton() }
                    }

                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: AlphonsoSpacing.md) { restoreButton(state); manageButton }
                        VStack(spacing: AlphonsoSpacing.sm) { restoreButton(state); manageButton }
                    }
                    .dsText(.footnote)
                    .tint(ds.choice)

                    Text(presentation.renewalDisclosure)
                        .font(font(presentation.disclosureStyle))
                        .foregroundStyle(ds.inkSoft)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)

                    legalLinks
                }
                .padding(.horizontal, AlphonsoDS.Space.s4)
            }
            .padding(.bottom, AlphonsoDS.Space.s4)
            .frame(maxWidth: 480)
            .frame(maxWidth: .infinity)
        }
        .background(ds.surface.ignoresSafeArea())
    }

    @ViewBuilder
    private func offer(_ presentation: PaywallPresentation, state: EntitlementState) -> some View {
        switch presentation.state {
        case .loading:
            // Skeleton: same shapes as the loaded offer, redacted. Placeholder text only,
            // never a price.
            VStack(spacing: AlphonsoSpacing.sm) {
                Text("Loading the price").font(font(presentation.priceStyle))
                Text("Loading the free trial details").font(font(presentation.trialStyle))
                Text("Loading").dsText(.headline)
                    .padding(.vertical, AlphonsoSpacing.sm)
            }
            .redacted(reason: .placeholder)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(PaywallCopy.loadingAccessibilityLabel)

        case .failed(let message):
            VStack(spacing: AlphonsoSpacing.sm) {
                Text(message)
                    .dsText(.body)
                    .foregroundStyle(ds.ink)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                Button(presentation.retryTitle ?? PaywallCopy.tryAgain) {
                    Task { await entitlementStore.loadOffering() }
                }
                .buttonStyle(.alphonsoSecondary)
            }

        case .loaded:
            VStack(spacing: AlphonsoSpacing.sm) {
                if !presentation.options.isEmpty {
                    PaywallPlanPicker(options: presentation.options, disabled: state.isPurchasing || state.isRestoring) {
                        entitlementStore.select(productID: $0)
                    }
                }
                if let priceLine = presentation.priceLine {
                    Text(priceLine)
                        .font(font(presentation.priceStyle))
                        .foregroundStyle(ds.ink)
                        .multilineTextAlignment(.center)
                }
                if let trialLine = presentation.trialLine {
                    Text(trialLine)
                        .font(font(presentation.trialStyle))
                        .foregroundStyle(ds.ink)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                }
                if let when = presentation.whenLine {
                    PaywallWhenRow(line: when)
                }
                if let ctaTitle = presentation.ctaTitle {
                    Button {
                        Analytics.track(.purchaseStarted, ["source": source.rawValue])
                        Task { await entitlementStore.purchase() }
                    } label: {
                        if state.isPurchasing {
                            ProgressView().tint(ds.onAction)
                        } else {
                            Text(ctaTitle)
                        }
                    }
                    .buttonStyle(.alphonsoEmber)
                    .disabled(state.isPurchasing || state.isRestoring)
                    .accessibilityLabel(ctaTitle)
                }
            }
        }
    }

    private func restoreButton(_ state: EntitlementState) -> some View {
        Button(PaywallCopy.restore) {
            Task { await entitlementStore.restorePurchases() }
        }
        .disabled(state.isPurchasing || state.isRestoring)
    }

    private var manageButton: some View {
        Button(PaywallCopy.manage) {
            // A subscription bought on the website does not appear in Apple's sheet, so it opens its own
            // management page. This only routes an existing subscriber; the paywall never shows web prices or checkout.
            switch ManageSubscriptionRoute(webManagementURL: entitlementStore.webManagementURL) {
            case .web(let url):
                openURL(url)
            case .appleSheet:
                isPresentingManageSubscriptions = true
            }
        }
    }

    private var legalLinks: some View {
        VStack(spacing: AlphonsoSpacing.xs) {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: AlphonsoSpacing.md) { termsLink; privacyLink }
                VStack(spacing: AlphonsoSpacing.xs) { termsLink; privacyLink }
            }
            Link(PaywallCopy.appleEULA, destination: PaywallLinks.appleStandardEULA)
        }
        .dsText(.caption)
        .tint(ds.inkSoft)
    }

    // Same domain the rest of the app trusts for these pages (AppConfig.apiBaseURL).
    private var termsLink: some View {
        Link(PaywallCopy.termsOfUse, destination: AppConfig.apiBaseURL.appendingPathComponent("terms"))
    }

    private var privacyLink: some View {
        Link(PaywallCopy.privacyPolicy, destination: AppConfig.apiBaseURL.appendingPathComponent("privacy"))
    }

    private func noticeText(_ notice: EntitlementState.Notice) -> some View {
        let (text, color): (String, Color) = {
            switch notice {
            case .info(let text): return (text, ds.inkSoft)
            case .error(let text): return (text, ds.wrong)
            }
        }()
        return Text(text)
            .dsText(.footnote)
            .foregroundStyle(color)
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.updatesFrequently)
    }

    /// The ONLY place a `PaywallTextStyle` becomes a font. AlphonsoFont scales every size
    /// with Dynamic Type by the same factor, so the Kit's prominence order holds at every
    /// text size.
    private func font(_ style: PaywallTextStyle) -> Font {
        AlphonsoFont.sans(CGFloat(style.pointSize), weight: AlphonsoFont.Weight(rawValue: CGFloat(style.weight)) ?? .regular)
    }
}
