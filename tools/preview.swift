// Makes assets/preview.png, the picture that messages and social apps show for a link to the home page (1200 x 630).
// Run it again after an app's icon changed or an app was added, then run build.py:
//   swift tools/preview.swift
// It uses only what macOS has, and reads the icons and names from this folder.
import AppKit

struct App: Decodable { let slug: String, name: String }
let root = URL(filePath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
let apps = try JSONDecoder().decode([App].self, from: Data(contentsOf: root.appending(path: "apps.json")))

let size = NSSize(width: 1200, height: 630)
let bitmap = NSBitmapImageRep(
    bitmapDataPlanes: nil, pixelsWide: 1200, pixelsHigh: 630, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
    isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
NSGraphicsContext.current?.imageInterpolation = .high

func draw(_ text: String, size: CGFloat, weight: NSFont.Weight, gray: CGFloat, center: CGFloat, y: CGFloat) {
    let line = NSAttributedString(string: text, attributes: [
        .font: NSFont.systemFont(ofSize: size, weight: weight), .foregroundColor: NSColor(white: gray, alpha: 1)])
    line.draw(at: NSPoint(x: center - line.size().width / 2, y: y))
}

NSGradient(starting: NSColor(white: 1, alpha: 1), ending: NSColor(red: 0.91, green: 0.92, blue: 0.94, alpha: 1))!
    .draw(in: NSRect(origin: .zero, size: size), angle: -90)

// Five or more would run off the picture at the full size.
let side: CGFloat = apps.count > 6 ? 120 : apps.count > 5 ? 140 : apps.count > 4 ? 170 : 220, gap: CGFloat = apps.count > 6 ? 38 : apps.count > 5 ? 48 : apps.count > 4 ? 56 : 90
let width = CGFloat(apps.count) * side + CGFloat(apps.count - 1) * gap
for (index, app) in apps.enumerated() {
    let x = (size.width - width) / 2 + CGFloat(index) * (side + gap)
    let box = NSRect(x: x, y: 270, width: side, height: side)
    NSGraphicsContext.saveGraphicsState()
    NSBezierPath(roundedRect: box, xRadius: side * 0.225, yRadius: side * 0.225).addClip()
    NSImage(contentsOf: root.appending(path: "apps/\(app.slug)/icon.png"))!.draw(in: box)
    NSGraphicsContext.restoreGraphicsState()
    draw(app.name, size: apps.count > 6 ? 16.5 : apps.count > 5 ? 19 : apps.count > 4 ? 24 : 34, weight: .semibold, gray: 0.1, center: box.midX, y: apps.count > 5 ? 226 : 206)
}
draw("For iPhone, iPad, Mac and Apple Watch", size: 30, weight: .regular, gray: 0.35, center: size.width / 2, y: 96)

try bitmap.representation(using: .png, properties: [:])!.write(to: root.appending(path: "assets/preview.png"))
