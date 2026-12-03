import Foundation

/// Darkens a colour just enough for white text on it to reach a contrast ratio. The graphical date picker draws the
/// chosen day's digits in white on its tint, and Royal night's choice colour is a light blue (about 2.4:1 with white);
/// Royal light and Meadow already pass, so for them the colour comes back unchanged.
public enum ContrastDarken {
    /// The WCAG relative luminance of an sRGB colour (each channel 0...1).
    public static func luminance(red: Double, green: Double, blue: Double) -> Double {
        func channel(_ c: Double) -> Double { c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
        return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)
    }

    /// The contrast ratio of white on an sRGB colour.
    public static func contrastWithWhite(red: Double, green: Double, blue: Double) -> Double {
        1.05 / (luminance(red: red, green: green, blue: blue) + 0.05)
    }

    /// HSB (all 0...1) to sRGB.
    public static func rgb(hue: Double, saturation: Double, brightness: Double) -> (red: Double, green: Double, blue: Double) {
        let h = (hue - floor(hue)) * 6
        let i = Int(h) % 6
        let f = h - floor(h)
        let p = brightness * (1 - saturation)
        let q = brightness * (1 - saturation * f)
        let t = brightness * (1 - saturation * (1 - f))
        switch i {
        case 0: return (brightness, t, p)
        case 1: return (q, brightness, p)
        case 2: return (p, brightness, t)
        case 3: return (p, q, brightness)
        case 4: return (t, p, brightness)
        default: return (brightness, p, q)
        }
    }

    /// The highest brightness at or below `brightness` for which white on (hue, saturation, brightness) reaches
    /// `minimum` (4.5 by default); `brightness` itself when it already does.
    public static func brightness(hue: Double, saturation: Double, brightness: Double, minimum: Double = 4.5) -> Double {
        var level = brightness
        while level > 0.05 {
            let c = rgb(hue: hue, saturation: saturation, brightness: level)
            if contrastWithWhite(red: c.red, green: c.green, blue: c.blue) >= minimum { return level }
            level -= 0.02
        }
        return level
    }
}
