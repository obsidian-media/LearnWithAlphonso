import SwiftUI
import LearnWithAlphonsoKit

/// Ports src/data/achievements.ts's LEAGUE_TIER_META hex values exactly --
/// a different, 5-tier palette (bronze/silver/sapphire/ruby/diamond) from
/// AchievementBadgeView's 4-tier achievement-tier palette, so kept separate
/// rather than merged.
enum LeagueTierPalette {
    static func color(for tier: String) -> Color {
        switch tier {
        case "bronze": return Color(hex: 0xB07242)
        case "silver": return Color(hex: 0x8A9099)
        case "sapphire": return Color(hex: 0x4A6B8A)
        case "ruby": return Color(hex: 0x9A4A4A)
        case "diamond": return Color(hex: 0x4A7F7A)
        default: return Color(white: 0.53)
        }
    }

    /// The words on a tier's colour. White fails on bronze (3.9:1) and silver (3.2:1) and on the default grey (3.6:1),
    /// so those three take black (4.8:1 or better); the other tiers keep white (4.6:1 or better).
    static func textColor(for tier: String) -> Color {
        switch tier {
        case "bronze", "silver": return .black
        case "sapphire", "ruby", "diamond": return .white
        default: return .black
        }
    }

    static func label(for tier: String) -> String {
        LeagueTierCopy.label(for: tier)
    }
}
