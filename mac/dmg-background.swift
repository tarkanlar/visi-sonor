// Draw the installer window in Finder points. Icon centers match dmg-settings.py.
import AppKit

let destination = URL(fileURLWithPath: CommandLine.arguments[1])
let width = 660, height = 430
let gold = NSColor(srgbRed: 1, green: 0.86, blue: 0.61, alpha: 1)
let cream = NSColor(srgbRed: 1, green: 0.97, blue: 0.88, alpha: 1)
let mint = NSColor(srgbRed: 0.58, green: 0.97, blue: 0.89, alpha: 1)
let ink = NSColor(srgbRed: 0.022, green: 0.070, blue: 0.072, alpha: 1)

func draw() {
    func text(_ title: String, y: CGFloat, size: CGFloat, weight: NSFont.Weight,
              color: NSColor = cream, tracking: CGFloat = 0) {
        let line = NSAttributedString(string: title, attributes: [
            .font: NSFont.systemFont(ofSize: size, weight: weight),
            .foregroundColor: color,
            .kern: tracking
        ])
        line.draw(at: NSPoint(x: (660 - line.size().width + tracking) / 2, y: y))
    }
    func stroke(_ points: [(CGFloat, CGFloat)], color: NSColor, thickness: CGFloat) {
        let path = NSBezierPath()
        path.lineWidth = thickness
        path.lineCapStyle = .round
        path.lineJoinStyle = .round
        for (i,p) in points.enumerated() {
            let at = NSPoint(x: p.0, y: p.1)
            if i == 0 { path.move(to: at) } else { path.line(to: at) }
        }
        color.setStroke()
        path.stroke()
    }
    let area = NSRect(x: 0, y: 0, width: width, height: height)
    ink.setFill()
    area.fill()
    // Soft pools of light behind Finder's real icons and filenames.
    for x in [170.0,490.0] {
        let glow = NSGradient(starting: NSColor(srgbRed: 0.41, green: 0.54, blue: 0.51, alpha: 1),
                              ending: ink.withAlphaComponent(0))!
        glow.draw(fromCenter: NSPoint(x: x, y: 236), radius: 32,
                  toCenter: NSPoint(x: x, y: 220), radius: 186, options: [.drawsBeforeStartingLocation])
    }
    for i in 0..<90 {
        let x = CGFloat((i * 73 + i * i * 7) % 660)
        let y = CGFloat(96 + (i * 43 + 3 * i * i) % 177)
        let r: CGFloat = i % 4 == 0 ? 2 : 1
        gold.withAlphaComponent(0.42).setFill()
        NSBezierPath(ovalIn: NSRect(x: x, y: y, width: r, height: r)).fill()
    }
    for corner in [0,1] {
        for i in -5...5 {
            var points = [(CGFloat, CGFloat)]()
            for u in 0...124 {
                let t = Double(u) / 124
                let y = 176 + (1 - t) * (37 * sin(7 * t + Double(i) * 0.26) + 3 * Double(i))
                points.append((CGFloat(corner == 0 ? u : width - u), y))
            }
            stroke(points, color: (corner == 0 ? mint : gold).withAlphaComponent(0.45), thickness: 0.65)
        }
    }
    for x in [218.0,442.0] {
        stroke([(x - 30, 41),(x + 30,41)], color: gold.withAlphaComponent(0.54), thickness: 0.8)
        stroke([(x,37),(x,45)], color: gold, thickness: 1.5)
    }
    text("VISI-SONOR", y: 32, size: 14, weight: .semibold, color: gold, tracking: 3.8)
    text("Drag Visi-Sonor to Applications", y: 62, size: 26, weight: .semibold, tracking: -0.5)
    stroke([(278,190),(381,190)], color: gold, thickness: 3)
    stroke([(366,175),(381,190),(366,205)], color: gold, thickness: 3)
    stroke([(56,300),(604,300)], color: mint.withAlphaComponent(0.22), thickness: 0.8)
    text("Open Visi-Sonor from Applications.", y: 320, size: 17, weight: .semibold)
    text("Press T to play. Press Esc to release the trackpad.", y: 347, size: 15, weight: .regular)
    text("First-open help   ·   visi-sonor.pumpit.app/#mac", y: 387, size: 13, weight: .medium, color: mint)
}
for scale in 1...2 {
    let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width * scale, pixelsHigh: height * scale,
                                  bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                                  colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    let surface = NSGraphicsContext(bitmapImageRep: bitmap)!
    surface.cgContext.translateBy(x: 0, y: CGFloat(height * scale))
    surface.cgContext.scaleBy(x: CGFloat(scale), y: -CGFloat(scale))
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(cgContext: surface.cgContext, flipped: true)
    draw()
    NSGraphicsContext.restoreGraphicsState()
    bitmap.size = NSSize(width: width, height: height)
    let path = scale == 1 ? destination : URL(fileURLWithPath: destination.deletingPathExtension().path + "@2x.png")
    try bitmap.representation(using: .png, properties: [:])!.write(to: path)
}
