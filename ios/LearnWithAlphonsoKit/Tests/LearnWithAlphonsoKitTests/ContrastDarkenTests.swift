import XCTest
@testable import LearnWithAlphonsoKit

final class ContrastDarkenTests: XCTestCase {
    private func contrast(_ hex: UInt32, brightness: Double? = nil) -> Double {
        let r = Double((hex >> 16) & 255) / 255, g = Double((hex >> 8) & 255) / 255, b = Double(hex & 255) / 255
        return ContrastDarken.contrastWithWhite(red: r, green: g, blue: b)
    }

    /// The three looks' choice colours, as HSB.
    private func hsb(_ hex: UInt32) -> (Double, Double, Double) {
        let r = Double((hex >> 16) & 255) / 255, g = Double((hex >> 8) & 255) / 255, b = Double(hex & 255) / 255
        let mx = max(r, g, b), mn = min(r, g, b), d = mx - mn
        var h = 0.0
        if d > 0 {
            if mx == r { h = ((g - b) / d).truncatingRemainder(dividingBy: 6) }
            else if mx == g { h = (b - r) / d + 2 } else { h = (r - g) / d + 4 }
            h /= 6; if h < 0 { h += 1 }
        }
        return (h, mx == 0 ? 0 : d / mx, mx)
    }

    func testRoyalLightAndMeadowAlreadyPassAndComeBackUnchanged() {
        for hex in [UInt32(0x2D47B0), 0x23412F] {
            let (h, s, v) = hsb(hex)
            XCTAssertEqual(ContrastDarken.brightness(hue: h, saturation: s, brightness: v), v, accuracy: 0.0001)
        }
    }

    func testRoyalNightsLightBlueIsDarkenedUntilWhiteReadsOnIt() {
        XCTAssertLessThan(contrast(0x8EA2F5), 3)
        let (h, s, v) = hsb(0x8EA2F5)
        let darker = ContrastDarken.brightness(hue: h, saturation: s, brightness: v)
        XCTAssertLessThan(darker, v)
        let c = ContrastDarken.rgb(hue: h, saturation: s, brightness: darker)
        XCTAssertGreaterThanOrEqual(ContrastDarken.contrastWithWhite(red: c.red, green: c.green, blue: c.blue), 4.5)
    }
}
