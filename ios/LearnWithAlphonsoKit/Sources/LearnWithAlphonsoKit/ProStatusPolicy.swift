import Foundation

/// Pro is tri-state while the app starts or is offline: Pro, free, or not read yet. `nil` is "not read yet" and must
/// never be treated as free (paywall, locks, upsells) nor as a purchase (the welcome).
public enum ProWelcomePolicy {
    /// True only for a real transition from a known "free" to "Pro" (purchase, restore, approved Ask to Buy).
    /// An entitlement that was unread and then answers "Pro" is not a purchase, so no "Welcome to Pro".
    public static func shouldWelcome(from old: Bool?, to new: Bool?) -> Bool {
        old == false && new == true
    }
}

/// Copy for the neutral state shown while Pro has not been read. Identical on iOS, Android and web.
public enum ProStatusCopy {
    public static let checking = "Checking your Pro status"
}

/// The pause between asks while Pro is unread: 2 s, 4 s, 8 s ... capped at 30 s. Identical on Android (`ProStatusRetry`).
public enum ProStatusRetry {
    public static func delayMilliseconds(attempt: Int) -> UInt64 {
        let capped = min(max(attempt, 0), 10)
        return min(2_000 << UInt64(capped), 30_000)
    }
}
