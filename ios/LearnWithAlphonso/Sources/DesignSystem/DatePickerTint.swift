import SwiftUI
import UIKit
import LearnWithAlphonsoKit

extension AlphonsoDS.Colors {
    /// The tint for a graphical date picker: the choice colour, darkened only as far as needed for the chosen day's
    /// white digits to read on it (4.5:1). Royal light and Meadow come back unchanged; Royal night's light blue does not
    /// (white on it is about 2.4:1).
    var datePickerTint: Color {
        var h: CGFloat = 0, s: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        guard UIColor(choice).getHue(&h, saturation: &s, brightness: &b, alpha: &a) else { return choice }
        let level = ContrastDarken.brightness(hue: Double(h), saturation: Double(s), brightness: Double(b))
        return Color(uiColor: UIColor(hue: h, saturation: s, brightness: CGFloat(level), alpha: 1))
    }
}
