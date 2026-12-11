import AppKit
import Foundation

// Deterministic 1200x630 Open Graph card generator for the Inference Provider API site.
// Matches the "The socket, not the plug" warm paper / ink / ultramarine design system.

struct CardSpec {
    let filename: String
    let eyebrow: String
    let title: String
    let subtitle: String
    let pathLabel: String
    let panelTitle: String
    let panelMode: PanelMode
}

enum PanelMode {
    case homeCode
    case gettingStartedSteps
    case apiCapabilities
    case specSections
    case toolsStack
    case ecosystemNodes
    case faqComparisons
}

let cards: [CardSpec] = [
    CardSpec(
        filename: "home.png",
        eyebrow: "PROPOSED BROWSER API",
        title: "Inference the user controls.",
        subtitle: "Ask the browser via window.inference instead of managing provider keys or backend proxies.",
        pathLabel: "inferenceproviderapi.com",
        panelTitle: "app.js",
        panelMode: .homeCode
    ),
    CardSpec(
        filename: "getting-started.png",
        eyebrow: "GETTING STARTED",
        title: "Adopt IPA in minutes.",
        subtitle: "Feature-detect window.inference, handle permission states, and fall back gracefully.",
        pathLabel: "inferenceproviderapi.com/getting-started/",
        panelTitle: "integration",
        panelMode: .gettingStartedSteps
    ),
    CardSpec(
        filename: "api.png",
        eyebrow: "API REFERENCE",
        title: "Surface, capabilities & errors.",
        subtitle: "Types, optional feature flags, origin-scoped permissions, and copyable examples.",
        pathLabel: "inferenceproviderapi.com/api/",
        panelTitle: "window.inference",
        panelMode: .apiCapabilities
    ),
    CardSpec(
        filename: "spec.png",
        eyebrow: "FORMAL SPECIFICATION",
        title: "Canonical SPEC.md.",
        subtitle: "Normative types, stream invariants, capability discovery, and security requirements.",
        pathLabel: "inferenceproviderapi.com/spec/",
        panelTitle: "SPEC.md",
        panelMode: .specSections
    ),
    CardSpec(
        filename: "tools.png",
        eyebrow: "TOOLS & RESOURCES",
        title: "Helpers, skill & live demos.",
        subtitle: "Use ipa-tools, ipa-prompt-api-fallback, the build-with-ipa agent skill, and 11 demos.",
        pathLabel: "inferenceproviderapi.com/tools/",
        panelTitle: "packages & skill",
        panelMode: .toolsStack
    ),
    CardSpec(
        filename: "ecosystem.png",
        eyebrow: "ECOSYSTEM",
        title: "Implementations and apps.",
        subtitle: "Vendor-neutral browsers, extensions, production apps, and open helper libraries.",
        pathLabel: "inferenceproviderapi.com/ecosystem/",
        panelTitle: "compatibility",
        panelMode: .ecosystemNodes
    ),
    CardSpec(
        filename: "faq.png",
        eyebrow: "FAQ",
        title: "Privacy, billing & comparisons.",
        subtitle: "How IPA differs from Chrome Prompt API, WebLLM, BYOK patterns, and NIP-07.",
        pathLabel: "inferenceproviderapi.com/faq/",
        panelTitle: "key questions",
        panelMode: .faqComparisons
    ),
]

func fail(_ message: String) -> Never {
    fputs("generate-og: \(message)\n", stderr)
    exit(1)
}

func colorHex(_ hex: UInt32, alpha: CGFloat = 1.0) -> NSColor {
    NSColor(
        calibratedRed: CGFloat((hex >> 16) & 0xff) / 255.0,
        green: CGFloat((hex >> 8) & 0xff) / 255.0,
        blue: CGFloat(hex & 0xff) / 255.0,
        alpha: alpha
    )
}

func rect(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat) -> NSRect {
    NSRect(x: x, y: y, width: w, height: h)
}

func drawRoundedRect(_ r: NSRect, radius: CGFloat, fill: NSColor?, stroke: NSColor? = nil, lineWidth: CGFloat = 1) {
    let path = NSBezierPath(roundedRect: r, xRadius: radius, yRadius: radius)
    if let fill {
        fill.setFill()
        path.fill()
    }
    if let stroke {
        stroke.setStroke()
        path.lineWidth = lineWidth
        path.stroke()
    }
}

func drawSocketMark(x: CGFloat, y: CGFloat, size: CGFloat, ink: NSColor, paper: NSColor, accent: NSColor) {
    let scale = size / 32.0
    drawRoundedRect(rect(x, y, size, size), radius: 9.0 * scale, fill: ink)
    // AppKit origin is bottom-left: SVG y=8.5, height=9 -> top=17.5 -> bottom-left y = (32 - 17.5) = 14.5
    drawRoundedRect(rect(x + 10.0 * scale, y + 14.5 * scale, 3.25 * scale, 9.0 * scale), radius: 1.6 * scale, fill: paper)
    drawRoundedRect(rect(x + 18.75 * scale, y + 14.5 * scale, 3.25 * scale, 9.0 * scale), radius: 1.6 * scale, fill: paper)
    // SVG cy=22.5 -> bottom-left cy = 9.5; r=2.25 -> origin = 9.5 - 2.25 = 7.25
    let dotRect = rect(x + (16.0 - 2.25) * scale, y + 7.25 * scale, 4.5 * scale, 4.5 * scale)
    accent.setFill()
    NSBezierPath(ovalIn: dotRect).fill()
}

func drawText(_ text: String, x: CGFloat, y: CGFloat, font: NSFont, color: NSColor) {
    (text as NSString).draw(at: NSPoint(x: x, y: y), withAttributes: [
        .font: font,
        .foregroundColor: color,
    ])
}

func drawPill(text: String, x: CGFloat, y: CGFloat, font: NSFont, textColor: NSColor, bgColor: NSColor, borderColor: NSColor, padX: CGFloat = 12, height: CGFloat = 28) -> CGFloat {
    let size = (text as NSString).size(withAttributes: [.font: font])
    let width = ceil(size.width) + padX * 2
    drawRoundedRect(rect(x, y, width, height), radius: height / 2.0, fill: bgColor, stroke: borderColor, lineWidth: 1)
    let textY = y + (height - size.height) / 2.0 + 0.5
    drawText(text, x: x + padX, y: textY, font: font, color: textColor)
    return width
}

// Palette matching site/src/assets/site.css
let paper = colorHex(0xFBFAF7)
let surface = colorHex(0xF3F1EB)
let ink = colorHex(0x15171C)
let muted = colorHex(0x585D68)
let lineColor = colorHex(0xE5E2DA)
let lineStrong = colorHex(0xCDC9BE)
let accent = colorHex(0x294BD6)
let accentSoft = colorHex(0xE9EDFC)
let signal = colorHex(0x22864A)
let signalSoft = colorHex(0x22864A, alpha: 0.20)
let draftBg = colorHex(0xFBF3E2)
let draftText = colorHex(0x9A5B13)
let draftBorder = colorHex(0xE5CF9F)
let codeBg = colorHex(0x0F1115)
let codeBar = colorHex(0x14171D)
let codeLine = colorHex(0x252A33)
let codeInk = colorHex(0xE5E8EE)
let codeMuted = colorHex(0x848D9D)
let codeAccent = colorHex(0x8EA4FF)
let codeSignal = colorHex(0x6EE798)

func drawPanelContent(_ mode: PanelMode, panelRect: NSRect) {
    let px = panelRect.origin.x + 26
    let topY = panelRect.origin.y + panelRect.height - 76

    switch mode {
    case .homeCode:
        let mono = NSFont.monospacedSystemFont(ofSize: 16, weight: .regular)
        let lines: [(String, NSColor)] = [
            ("if (window.inference?.request) {", codeAccent),
            ("  for await (const chunk of", codeInk),
            ("    window.inference.request({", codeInk),
            ("      method: \"chat\",", codeSignal),
            ("      messages: [{ role: \"user\",", codeInk),
            ("        content: \"Hello\" }]", codeInk),
            ("    })) {", codeInk),
            ("    if (chunk.type === \"delta\")", codeAccent),
            ("      reply += chunk.content;", codeInk),
            ("  }", codeInk),
            ("}", codeAccent),
        ]
        for (i, (text, color)) in lines.enumerated() {
            drawText(text, x: px, y: topY - CGFloat(i) * 26, font: mono, color: color)
        }
        let chipFont = NSFont.monospacedSystemFont(ofSize: 13, weight: .medium)
        var cx = px
        let cy = panelRect.origin.y + 24
        cx += drawPill(text: "accepted", x: cx, y: cy, font: chipFont, textColor: codeSignal, bgColor: colorHex(0x162920), borderColor: colorHex(0x28563D), padX: 10, height: 26) + 8
        cx += drawPill(text: "delta", x: cx, y: cy, font: chipFont, textColor: codeInk, bgColor: colorHex(0x1B202B), borderColor: codeLine, padX: 10, height: 26) + 8
        _ = drawPill(text: "done", x: cx, y: cy, font: chipFont, textColor: codeAccent, bgColor: colorHex(0x1B223B), borderColor: colorHex(0x364785), padX: 10, height: 26)

    case .gettingStartedSteps:
        let steps: [(String, String, String)] = [
            ("01", "Feature detect", "window.inference?.request"),
            ("02", "Wait for accepted", "Origin-scoped prompt -> stream"),
            ("03", "Stream or fall back", "createInference({ fallbacks })"),
        ]
        for (i, (num, label, sub)) in steps.enumerated() {
            let boxY = panelRect.origin.y + panelRect.height - 64 - 78 - CGFloat(i) * 98
            drawRoundedRect(rect(px, boxY, panelRect.width - 52, 78), radius: 10, fill: colorHex(0x161A22), stroke: codeLine)
            drawText(num, x: px + 16, y: boxY + 42, font: NSFont.monospacedSystemFont(ofSize: 14, weight: .bold), color: codeAccent)
            drawText(label, x: px + 52, y: boxY + 42, font: NSFont.systemFont(ofSize: 17, weight: .semibold), color: codeInk)
            drawText(sub, x: px + 52, y: boxY + 16, font: NSFont.monospacedSystemFont(ofSize: 13, weight: .regular), color: codeMuted)
        }

    case .apiCapabilities:
        let chips: [(String, Bool)] = [
            ("toolCalling", true),
            ("webSearch", true),
            ("imageInput", false),
            ("imageOutput", false),
            ("decide", true),
            ("decisionMedia", false),
            ("transcribe", false),
            ("synthesize", false),
            ("options", true),
        ]
        let chipFont = NSFont.monospacedSystemFont(ofSize: 14, weight: .medium)
        var x = px
        var y = topY - 12
        let maxX = panelRect.origin.x + panelRect.width - 26
        for (name, highlight) in chips {
            let size = (name as NSString).size(withAttributes: [.font: chipFont])
            let w = ceil(size.width) + 22
            if x + w > maxX {
                x = px
                y -= 42
            }
            let textC = highlight ? codeAccent : codeInk
            let bgC = highlight ? colorHex(0x1B223B) : colorHex(0x171B23)
            let borderC = highlight ? colorHex(0x3B4D93) : codeLine
            _ = drawPill(text: name, x: x, y: y, font: chipFont, textColor: textC, bgColor: bgC, borderColor: borderC, padX: 11, height: 32)
            x += w + 10
        }
        drawRoundedRect(rect(px, panelRect.origin.y + 34, panelRect.width - 52, 108), radius: 10, fill: colorHex(0x161A22), stroke: codeLine)
        drawText("ERROR CODES", x: px + 16, y: panelRect.origin.y + 114, font: NSFont.monospacedSystemFont(ofSize: 12, weight: .semibold), color: codeMuted)
        drawText("permission_denied · invalid_request", x: px + 16, y: panelRect.origin.y + 82, font: NSFont.monospacedSystemFont(ofSize: 14, weight: .regular), color: codeSignal)
        drawText("unavailable · provider_error · aborted", x: px + 16, y: panelRect.origin.y + 54, font: NSFont.monospacedSystemFont(ofSize: 14, weight: .regular), color: codeInk)

    case .specSections:
        let sections: [(String, String)] = [
            ("§1", "Surface & window.inference"),
            ("§3", "Behavior & stream chunks"),
            ("§5", "Typed decisions (System One)"),
            ("§6", "Bounded speech"),
            ("§8", "Capabilities & getFeatures()"),
            ("§12", "Security & origin grants"),
        ]
        for (i, (num, title)) in sections.enumerated() {
            let rowY = topY - 10 - CGFloat(i) * 48
            drawRoundedRect(rect(px, rowY - 8, panelRect.width - 52, 38), radius: 8, fill: colorHex(0x161A22), stroke: codeLine)
            drawText(num, x: px + 14, y: rowY + 3, font: NSFont.monospacedSystemFont(ofSize: 14, weight: .bold), color: codeAccent)
            drawText(title, x: px + 56, y: rowY + 3, font: NSFont.systemFont(ofSize: 15, weight: .medium), color: codeInk)
        }
        drawText("Single source of truth from SPEC.md", x: px, y: panelRect.origin.y + 24, font: NSFont.monospacedSystemFont(ofSize: 13, weight: .regular), color: codeSignal)

    case .toolsStack:
        let rows: [(String, String)] = [
            ("ipa-tools", "complete(), runTools(), createAgent()"),
            ("ipa-prompt-api-fallback", "Chrome Prompt API fallback backend"),
            ("build-with-ipa", "npx skills add ... --skill build-with-ipa"),
            ("11 live examples", "Chat, Tools, Speech, Decisions, Research"),
        ]
        for (i, (pkg, desc)) in rows.enumerated() {
            let boxY = topY - 36 - CGFloat(i) * 74
            drawRoundedRect(rect(px, boxY, panelRect.width - 52, 60), radius: 9, fill: colorHex(0x161A22), stroke: codeLine)
            drawText(pkg, x: px + 14, y: boxY + 32, font: NSFont.monospacedSystemFont(ofSize: 15, weight: .semibold), color: codeAccent)
            drawText(desc, x: px + 14, y: boxY + 10, font: NSFont.systemFont(ofSize: 13.5, weight: .regular), color: codeMuted)
        }

    case .ecosystemNodes:
        let items: [(String, String, String)] = [
            ("INJECTOR", "Inference Bridge", "Chrome · Firefox · Safari"),
            ("APP", "Trending Nostr", "IPA-first + hosted fallback"),
            ("APP", "Advanced Nostr Search", "IPA-first + hosted fallback"),
        ]
        let boxW = panelRect.width - 52
        let metaFont = NSFont.monospacedSystemFont(ofSize: 12, weight: .regular)
        for (i, (tag, name, meta)) in items.enumerated() {
            let boxY = panelRect.origin.y + panelRect.height - 64 - 78 - CGFloat(i) * 98
            drawRoundedRect(rect(px, boxY, boxW, 78), radius: 10, fill: colorHex(0x161A22), stroke: codeLine)
            _ = drawPill(text: tag, x: px + 14, y: boxY + 42, font: NSFont.monospacedSystemFont(ofSize: 11, weight: .semibold), textColor: i == 0 ? codeSignal : codeAccent, bgColor: colorHex(0x1C2230), borderColor: codeLine, padX: 9, height: 22)
            drawText(name, x: px + 14, y: boxY + 14, font: NSFont.systemFont(ofSize: 17, weight: .semibold), color: codeInk)
            let metaWidth = ceil((meta as NSString).size(withAttributes: [.font: metaFont]).width)
            drawText(meta, x: px + boxW - 14 - metaWidth, y: boxY + 46, font: metaFont, color: codeMuted)
        }

    case .faqComparisons:
        let rows: [(String, String)] = [
            ("vs. Prompt API", "Provider-agnostic cloud or local"),
            ("vs. WebLLM", "User picks runtime, no app bundle"),
            ("vs. BYOK", "Keys stay in injector, never per-site"),
            ("vs. NIP-07", "Same separation pattern for AI"),
        ]
        for (i, (lhs, rhs)) in rows.enumerated() {
            let boxY = topY - 36 - CGFloat(i) * 74
            drawRoundedRect(rect(px, boxY, panelRect.width - 52, 60), radius: 9, fill: colorHex(0x161A22), stroke: codeLine)
            drawText(lhs, x: px + 14, y: boxY + 32, font: NSFont.monospacedSystemFont(ofSize: 15, weight: .semibold), color: codeSignal)
            drawText(rhs, x: px + 14, y: boxY + 10, font: NSFont.systemFont(ofSize: 14, weight: .regular), color: codeInk)
        }
    }
}

func renderCard(_ spec: CardSpec, outputDir: URL) {
    let width = 1200
    let height = 630

    guard let bitmap = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: width,
        pixelsHigh: height,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ), let context = NSGraphicsContext(bitmapImageRep: bitmap) else {
        fail("Could not create bitmap context for \(spec.filename)")
    }

    bitmap.size = NSSize(width: width, height: height)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context
    context.cgContext.setShouldAntialias(true)

    // Warm paper background
    paper.setFill()
    rect(0, 0, CGFloat(width), CGFloat(height)).fill()

    // Subtle surface grid band on right half
    surface.setFill()
    rect(680, 0, 520, CGFloat(height)).fill()

    // Vertical hairline divider
    lineColor.setFill()
    rect(680, 0, 1, CGFloat(height)).fill()

    // Top ultramarine accent stripe
    accent.setFill()
    rect(0, CGFloat(height - 6), CGFloat(width), 6).fill()

    // Outer subtle hairline frame
    drawRoundedRect(rect(16, 16, CGFloat(width - 32), CGFloat(height - 38)), radius: 16, fill: nil, stroke: lineColor, lineWidth: 1)

    // Top-left header: Socket icon + wordmark + Experimental Draft pill
    let topRowY: CGFloat = 532
    drawSocketMark(x: 64, y: topRowY, size: 36, ink: ink, paper: paper, accent: accent)
    drawText("Inference Provider API", x: 112, y: topRowY + 7, font: NSFont.systemFont(ofSize: 20, weight: .semibold), color: ink)
    _ = drawPill(
        text: "Experimental Draft",
        x: 344,
        y: topRowY + 4,
        font: NSFont.monospacedSystemFont(ofSize: 12.5, weight: .semibold),
        textColor: draftText,
        bgColor: draftBg,
        borderColor: draftBorder,
        padX: 11,
        height: 28
    )

    // Eyebrow
    drawText(
        spec.eyebrow,
        x: 64,
        y: 454,
        font: NSFont.monospacedSystemFont(ofSize: 14, weight: .semibold),
        color: accent
    )

    // Headline (left column width <= 575, wrapping gracefully up to 2 lines)
    let titleParagraph = NSMutableParagraphStyle()
    titleParagraph.lineSpacing = 4
    titleParagraph.lineBreakMode = .byWordWrapping

    var titleSize: CGFloat = 52
    var titleAttrs: [NSAttributedString.Key: Any] = [:]
    var titleBounds = NSRect.zero
    while titleSize >= 38 {
        titleAttrs = [
            .font: NSFont.systemFont(ofSize: titleSize, weight: .bold),
            .foregroundColor: ink,
            .paragraphStyle: titleParagraph,
        ]
        titleBounds = (spec.title as NSString).boundingRect(
            with: NSSize(width: 575, height: CGFloat.greatestFiniteMagnitude),
            options: [.usesLineFragmentOrigin, .usesFontLeading],
            attributes: titleAttrs
        )
        if ceil(titleBounds.height) <= 136 {
            break
        }
        titleSize -= 2
    }
    let titleHeight = ceil(titleBounds.height)
    let titleTopY: CGFloat = 434
    let titleRect = rect(64, titleTopY - titleHeight, 575, titleHeight + 6)
    (spec.title as NSString).draw(in: titleRect, withAttributes: titleAttrs)

    // Subtitle below title
    let subParagraph = NSMutableParagraphStyle()
    subParagraph.lineSpacing = 7
    subParagraph.lineBreakMode = .byWordWrapping
    let subAttrs: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: 23, weight: .regular),
        .foregroundColor: muted,
        .paragraphStyle: subParagraph,
    ]
    let subTopY = titleTopY - titleHeight - 24
    let subBounds = (spec.subtitle as NSString).boundingRect(
        with: NSSize(width: 575, height: CGFloat.greatestFiniteMagnitude),
        options: [.usesLineFragmentOrigin, .usesFontLeading],
        attributes: subAttrs
    )
    let subHeight = ceil(subBounds.height)
    guard subTopY - subHeight >= 110 else {
        fail("Subtitle overlaps footer for \(spec.filename)")
    }
    (spec.subtitle as NSString).draw(in: rect(64, subTopY - subHeight, 575, subHeight + 6), withAttributes: subAttrs)

    // Bottom left path badge
    let footerFont = NSFont.monospacedSystemFont(ofSize: 15, weight: .medium)
    _ = drawPill(
        text: spec.pathLabel,
        x: 64,
        y: 54,
        font: footerFont,
        textColor: ink,
        bgColor: surface,
        borderColor: lineStrong,
        padX: 14,
        height: 34
    )

    // Right column dark card
    let panelRect = rect(704, 118, 436, 394)
    drawRoundedRect(panelRect, radius: 14, fill: codeBg, stroke: codeLine, lineWidth: 1.5)

    // Code card top bar
    let barRect = rect(panelRect.origin.x + 1, panelRect.origin.y + panelRect.height - 44, panelRect.width - 2, 43)
    let barPath = NSBezierPath(roundedRect: barRect, xRadius: 12, yRadius: 12)
    codeBar.setFill()
    barPath.fill()
    codeLine.setFill()
    rect(panelRect.origin.x, panelRect.origin.y + panelRect.height - 44, panelRect.width, 1).fill()

    // Window dots + label
    for (idx, dotColor) in [colorHex(0x525866), colorHex(0x525866), colorHex(0x525866)].enumerated() {
        dotColor.setFill()
        NSBezierPath(ovalIn: rect(panelRect.origin.x + 18 + CGFloat(idx) * 16, panelRect.origin.y + panelRect.height - 27, 9, 9)).fill()
    }
    drawText(
        spec.panelTitle,
        x: panelRect.origin.x + 76,
        y: panelRect.origin.y + panelRect.height - 30,
        font: NSFont.monospacedSystemFont(ofSize: 13.5, weight: .medium),
        color: codeMuted
    )

    drawPanelContent(spec.panelMode, panelRect: panelRect)

    NSGraphicsContext.restoreGraphicsState()

    guard let png = bitmap.representation(using: .png, properties: [:]) else {
        fail("Could not encode PNG for \(spec.filename)")
    }
    let outURL = outputDir.appendingPathComponent(spec.filename)
    do {
        try png.write(to: outURL, options: .atomic)
        print("Generated \(outURL.path)")
    } catch {
        fail("Failed to write \(outURL.path): \(error.localizedDescription)")
    }
}

let scriptDir = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
let siteDir = scriptDir.deletingLastPathComponent()
let outputDir = siteDir.appendingPathComponent("src/assets/site-og", isDirectory: true)

do {
    try FileManager.default.createDirectory(at: outputDir, withIntermediateDirectories: true)
} catch {
    fail("Could not create \(outputDir.path): \(error.localizedDescription)")
}

for card in cards {
    renderCard(card, outputDir: outputDir)
}
