import SwiftUI
import UIKit

/// Seven-segment map from the website LED clock (src/skins/LedClock.tsx).
/// Order is a, b, c, d, e, f, g.
enum LedGlyph {
    static func lit(_ digit: Character) -> [Bool]? { table[digit] }

    private static let table: [Character: [Bool]] = [
        "0": [true, true, true, true, true, true, false],
        "1": [false, true, true, false, false, false, false],
        "2": [true, true, false, true, true, false, true],
        "3": [true, true, true, true, false, false, true],
        "4": [false, true, true, false, false, true, true],
        "5": [true, false, true, true, false, true, true],
        "6": [true, false, true, true, true, true, true],
        "7": [true, true, true, false, false, false, false],
        "8": [true, true, true, true, true, true, true],
        "9": [true, true, true, true, false, true, true],
    ]

    /// Beveled bars in a 64×112 viewBox. Same polygons as the website.
    static let paths = [
        "M 13 8 L 19 3 L 45 3 L 51 8 L 45 14 L 19 14 Z",
        "M 54 11 L 59 16 L 59 48 L 53 54 L 47 48 L 47 17 Z",
        "M 53 58 L 59 64 L 59 96 L 54 101 L 47 95 L 47 64 Z",
        "M 19 98 L 45 98 L 51 104 L 45 109 L 19 109 L 13 104 Z",
        "M 11 58 L 17 64 L 17 95 L 10 101 L 5 96 L 5 64 Z",
        "M 10 11 L 17 17 L 17 48 L 11 54 L 5 48 L 5 16 Z",
        "M 13 56 L 19 50 L 45 50 L 51 56 L 45 62 L 19 62 Z",
    ]
}

/// Fits a row of clock digits inside the screen with the same inset on both sides.
enum RoundClockFit {
    static let portraitSide: CGFloat = 16
    static let landscapeSide: CGFloat = 20

    static func sideInset(landscape: Bool) -> CGFloat { landscape ? landscapeSide : portraitSide }

    /// Fixed horizontal chrome around the LED digits: both side margins, housing padding, and the four gaps.
    /// Digit height is (width − chrome) / (4·64/112 + 0.09). The 0.09 is the colon as a fraction of digit height.
    static func ledChrome(landscape: Bool) -> CGFloat {
        let housingPad: CGFloat = landscape ? 22 : 14
        let gap: CGFloat = landscape ? 10 : 6
        return sideInset(landscape: landscape) * 2 + housingPad * 2 + gap * 4
    }

    static func ledDigitHeight(width: CGFloat, height: CGFloat, landscape: Bool) -> CGFloat {
        let aspectSum = (64 / 112) * 4 + 0.09
        let fromWidth = max(0, (width - ledChrome(landscape: landscape)) / aspectSum)
        // Phone LED digits are 4.15rem wide (`whiteSkins.css` at max-width 480). Height follows the 64×112 viewBox.
        let phoneCap: CGFloat = landscape ? height * 0.62 : 4.15 * 16 * 112 / 64
        let fromHeight = phoneCap
        return min(fromWidth, fromHeight)
    }

    /// Flip cards: (width − 88) / (4·0.72 + 0.3). 88 is the side margins, gaps, and colon slack on a phone.
    /// Landscape still cannot grow past 58% of the short screen.
    static func flipCardHeight(width: CGFloat, height: CGFloat, landscape: Bool) -> CGFloat {
        let fromWidth = max(0, (width - 88) / (0.72 * 4 + 0.3))
        let fromHeight = landscape ? height * 0.58 : 6.2 * 16
        return min(fromWidth, fromHeight)
    }
}

/// The round timer, edge to edge. The clock is the screen. Options open from a tap on the ground.
struct TimerSkinStage: View {
    var skinID: String
    var phaseLine: String
    var time: String
    var progress: Double
    var resting: Bool
    var urgent: Bool
    var backdrop: UIImage?
    var logo: UIImage?
    var onClock: () -> Void
    var onPhase: () -> Void
    var onBackground: () -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var pulseOn = false

    private var paint: SkinPaint { SkinCatalog.paint(skinID) }
    private var pulse: Bool { urgent && !reduceMotion && pulseOn }
    /// Red in work and in rest. Amber would be the website's gold-paint bug.
    private var led: Color { Color(hex: SkinCatalog.timerInkHex(id: "LED_GYM_WALL", resting: resting)) }

    var body: some View {
        GeometryReader { geo in
            let landscape = geo.size.width > geo.size.height
            ZStack {
                ground
                    .contentShape(Rectangle())
                    .onTapGesture(perform: onBackground)
                if skinID == "WORK_REST_TATAMI" {
                    VStack {
                        tatamiGlow
                        Spacer()
                        tatamiGlow
                    }
                    .allowsHitTesting(false)
                }
                if let logo {
                    VStack {
                        HStack {
                            Image(uiImage: logo)
                                .resizable()
                                .scaledToFit()
                                .frame(width: 56, height: 56)
                                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                                .padding(.leading, 72)
                                .padding(.top, 8)
                            Spacer()
                        }
                        Spacer()
                    }
                    .allowsHitTesting(false)
                }
                VStack(spacing: landscape ? 12 : 22) {
                    phasePill(landscape: landscape)
                        .onTapGesture(perform: onPhase)
                    clock(in: geo.size, landscape: landscape)
                        .onTapGesture(perform: onClock)
                }
                .padding(.horizontal, RoundClockFit.sideInset(landscape: landscape))
                .padding(.top, landscape ? 44 : 72)
                if showsProgress { progressBar }
                if skinID == "LED_GYM_WALL" {
                    VStack {
                        Spacer()
                        Rectangle()
                            .fill(resting ? Color(hex: 0xFBBF24) : Color(hex: 0xFF3B30))
                            .frame(height: 6)
                            .shadow(color: resting ? Color(hex: 0xFBBF24) : Color(hex: 0xFF3B30), radius: 10)
                    }
                    .allowsHitTesting(false)
                }
                if skinID == "WORK_REST_TATAMI" {
                    VStack {
                        Spacer()
                        Rectangle().fill(resting ? Color(hex: 0x22C55E) : Color(hex: 0x004EBA)).frame(height: 8)
                    }
                    .allowsHitTesting(false)
                }
            }
        }
        .ignoresSafeArea()
        .onAppear { startPulseIfNeeded() }
        .onChange(of: urgent) { _, _ in startPulseIfNeeded() }
    }

    private func startPulseIfNeeded() {
        guard urgent, !reduceMotion else {
            pulseOn = false
            return
        }
        pulseOn = false
        withAnimation(.easeInOut(duration: 1).repeatForever(autoreverses: true)) {
            pulseOn = true
        }
    }

    @ViewBuilder private var ground: some View {
        ZStack {
            if let backdrop {
                Image(uiImage: backdrop).resizable().scaledToFill()
            }
            switch skinID {
            case "classic":
                Color(hex: 0x050505)
            case "themed":
                MatBackground()
                if resting { Color(hex: 0x122032).opacity(0.45) }
            case "OLD_SCHOOL":
                MatBackground()
            case "LED_GYM_WALL":
                RadialGradient(
                    colors: resting
                        ? [Color(hex: 0x1F1406), Color(hex: 0x090603)]
                        : [Color(hex: 0x12151C), Color(hex: 0x05070A)],
                    center: .center, startRadius: 20, endRadius: 780
                )
            case "TRUE_FLIP_INTERVAL":
                LinearGradient(colors: resting ? [Color(hex: 0x0B2217), Color(hex: 0x05110B)] : [Color(hex: 0x11151D), Color(hex: 0x07090D)], startPoint: .top, endPoint: .bottom)
            case "WORK_REST_TATAMI":
                MatBackground()
                if resting {
                    LinearGradient(colors: [Color(hex: 0x16A34A), Color(hex: 0x059669)], startPoint: .top, endPoint: .bottom)
                        .blendMode(.color)
                        .opacity(0.85)
                }
            case "heavy-metal":
                LinearGradient(colors: [Color(hex: 0x0B0506), Color(hex: 0x1B0A06)], startPoint: .top, endPoint: .bottom)
                RadialGradient(colors: [Color(hex: 0xFF6012).opacity(0.55), .clear], center: .bottom, startRadius: 10, endRadius: 420)
            case "kids-arcade":
                RadialGradient(colors: [Color(hex: 0x4B2FD6), Color(hex: 0x1A1155)], center: .topLeading, startRadius: 20, endRadius: 700)
            case "kids-sticker":
                Color(hex: 0xFFF6FB)
            case "brasil":
                RadialGradient(colors: [Color(hex: 0x00B347), Color(hex: 0x002776)], center: .center, startRadius: 20, endRadius: 640)
            case "calcadao":
                CalcadaoGround()
            default:
                if let name = SkinCatalog.timerBackgroundAsset(skinID) {
                    Image(name).resizable().scaledToFill()
                    paint.bg.opacity(0.45)
                } else {
                    paint.bg
                }
            }
        }
    }

    private func phaseFont(landscape: Bool) -> Font {
        let size: CGFloat = landscape ? 22 : 18
        switch skinID {
        case "heavy-metal": return .custom("PirataOne-Regular", size: landscape ? 26 : 22)
        case "woodblock": return .custom(BoardCatalog.SiteFace.dmSerif, size: size)
        case "kids-arcade": return .custom(BoardCatalog.SiteFace.fredokaBold, size: size)
        case "kids-sticker": return .custom(BoardCatalog.SiteFace.luckiest, size: size)
        default: return .system(size: size, weight: .heavy)
        }
    }

    /// Classic, Advantage, and Old School use the website's plain phase line, not a colored pill.
    private var plainPhase: Bool { skinID == "classic" || skinID == "themed" || skinID == "OLD_SCHOOL" }

    /// The LED, flip, broadcast, daylight, split-flap, and tatami clocks have a bar. Classic does not.
    private var showsProgress: Bool { !plainPhase }

    /// Work/Rest Tatami: a light line along the top and bottom of the mat.
    private var tatamiGlow: some View {
        LinearGradient(
            colors: [Color(hex: 0x7EB6FF).opacity(0.15), Color(hex: 0xF0C24B), Color(hex: 0x7EB6FF).opacity(0.15)],
            startPoint: .leading,
            endPoint: .trailing
        )
        .frame(height: 3)
        .shadow(color: Color(hex: 0xF0C24B).opacity(0.9), radius: 8)
        .padding(.horizontal, 18)
        .padding(.vertical, 10)
    }

    @ViewBuilder private func phasePill(landscape: Bool) -> some View {
        if plainPhase {
            plainPhaseLabel(landscape: landscape)
        } else {
            decoratedPhase(landscape: landscape)
        }
    }

    private func plainPhaseLabel(landscape: Bool) -> some View {
        let ink: Color = skinID == "OLD_SCHOOL" ? Color(hex: 0xEF3D2C) : .white
        return Text(phaseLine)
            .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: landscape ? 16 : 13))
            .tracking(landscape ? 2.2 : 1.6)
            .foregroundStyle(ink)
            .multilineTextAlignment(.center)
            .lineLimit(2)
            .minimumScaleFactor(0.7)
            .accessibilityAddTraits(.isButton)
            .accessibilityHint("Full screen")
    }

    private func decoratedPhase(landscape: Bool) -> some View {
        let ledPill = skinID == "LED_GYM_WALL"
        let solidBlue = skinID == "TRUE_FLIP_INTERVAL" || skinID == "WORK_REST_TATAMI"
        let ink: Color = solidBlue ? .white : (ledPill ? (resting ? Color(hex: 0xFBBF24) : Color(hex: SkinCatalog.ledWorkPhaseHex)) : (resting ? paint.rest : paint.work))
        let fill: Color = solidBlue
            ? (resting && skinID == "WORK_REST_TATAMI" ? Color(hex: 0x16A34A) : Color(hex: 0x004EBA))
            : (ledPill ? (resting ? Color(hex: 0xF59E0B).opacity(0.18) : Color(hex: 0xFF3B30).opacity(0.16)) : ink.opacity(0.16))
        let edge: Color = solidBlue ? fill : (ledPill ? (resting ? Color(hex: 0xF59E0B).opacity(0.65) : Color(hex: 0xFF3B30).opacity(0.6)) : ink.opacity(0.9))
        return Text(phaseLine)
            .font(phaseFont(landscape: landscape))
            .tracking(landscape ? 1.4 : 1.1)
            .foregroundStyle(ink)
            .multilineTextAlignment(.center)
            .lineLimit(2)
            .minimumScaleFactor(0.6)
            .padding(.horizontal, landscape ? 28 : 18)
            .padding(.vertical, 10)
            .background(Capsule().fill(fill))
            .overlay(Capsule().stroke(edge, lineWidth: 2))
            .opacity(pulse ? 0.65 : 1)
            .animation(pulse ? .easeInOut(duration: 1).repeatForever(autoreverses: true) : .default, value: pulse)
            .accessibilityAddTraits(.isButton)
            .accessibilityHint("Full screen")
    }

    @ViewBuilder private func clock(in size: CGSize, landscape: Bool) -> some View {
        switch skinID {
        case "classic":
            plainClock(in: size, landscape: landscape, plate: false)
        case "themed", "OLD_SCHOOL":
            plainClock(in: size, landscape: landscape, plate: true)
        case "LED_GYM_WALL":
            ledHousing(in: size, landscape: landscape)
        case "TRUE_FLIP_INTERVAL":
            flipRow(in: size, landscape: landscape)
        case "WORK_REST_TATAMI":
            tatamiPlate(in: size, landscape: landscape)
        case "woodblock":
            woodblockClock(in: size, landscape: landscape)
        default:
            polishedDigits(in: size, landscape: landscape)
        }
    }

    /// Website `.training__clock`: Inter at weight 800, white, tracking 0.04em. Advantage and Old School sit on the dark plate.
    private func plainClock(in size: CGSize, landscape: Bool, plate: Bool) -> some View {
        let sizePt = min(landscape ? size.height * 0.42 : size.width * 0.28, size.height * 0.34)
        return Text(time)
            .font(.custom(BoardCatalog.SiteFace.interBlack, size: sizePt))
            .tracking(sizePt * 0.04)
            .foregroundStyle(Color.white)
            .minimumScaleFactor(0.4)
            .lineLimit(1)
            .padding(.horizontal, plate ? 22 : 4)
            .padding(.vertical, plate ? 10 : 0)
            .background(plate ? Color(hex: 0x08101C).opacity(0.82) : Color.clear, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
            .shadow(color: .black.opacity(plate ? 0.45 : 0), radius: 18, y: 8)
            .frame(maxWidth: .infinity)
            .accessibilityLabel(time)
    }

    private func ledHousing(in size: CGSize, landscape: Bool) -> some View {
        let digitH = RoundClockFit.ledDigitHeight(width: size.width, height: size.height, landscape: landscape)
        return HStack(spacing: landscape ? 10 : 6) {
            ForEach(Array(time.enumerated()), id: \.offset) { _, ch in
                if ch == ":" {
                    ledColon(height: digitH)
                } else {
                    LedDigit(character: ch, color: led)
                        .frame(width: digitH * 64 / 112, height: digitH)
                }
            }
        }
        .padding(.horizontal, landscape ? 28 : 18)
        .padding(.vertical, landscape ? 18 : 14)
        .frame(maxWidth: .infinity)
        .background(Color(hex: 0x050608), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .stroke(Color(hex: SkinCatalog.ledHousingBorderHex(resting: resting, finalTen: urgent)), lineWidth: 4)
        )
        .shadow(color: .black.opacity(0.9), radius: 16)
        .shadow(color: .black.opacity(0.7), radius: 25, y: 20)
        .shadow(color: (urgent ? Color(hex: 0xFF3B30) : led).opacity(urgent ? 0.55 : (resting ? 0.2 : 0.18)), radius: urgent ? 32 : 22)
        .scaleEffect(pulse ? 1.018 : 1)
        .animation(pulse ? .easeInOut(duration: 1).repeatForever(autoreverses: true) : .default, value: pulse)
        .accessibilityLabel(time)
    }

    private func ledColon(height: CGFloat) -> some View {
        VStack(spacing: height * 0.18) {
            RoundedRectangle(cornerRadius: 3, style: .continuous).fill(led).frame(width: height * 0.09, height: height * 0.09)
                .shadow(color: led, radius: 6)
            RoundedRectangle(cornerRadius: 3, style: .continuous).fill(led).frame(width: height * 0.09, height: height * 0.09)
                .shadow(color: led, radius: 6)
        }
        .frame(height: height)
    }

    private func flipRow(in size: CGSize, landscape: Bool) -> some View {
        let cardH = RoundClockFit.flipCardHeight(width: size.width, height: size.height, landscape: landscape)
        return HStack(spacing: landscape ? 12 : 8) {
            ForEach(Array(time.enumerated()), id: \.offset) { _, ch in
                if ch == ":" {
                    Text(":")
                        .font(.custom(BoardCatalog.SiteFace.interBlack, size: cardH * 0.5))
                        .foregroundStyle(Color(hex: 0xF5F1E8))
                        .frame(width: cardH * 0.3, height: cardH)
                } else {
                    FlipDigitCard(character: ch, rest: resting)
                        .frame(width: cardH * 0.72, height: cardH)
                }
            }
        }
        .padding(12)
        .background(Color(hex: 0x10141C), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .accessibilityLabel(time)
    }

    private func woodblockClock(in size: CGSize, landscape: Bool) -> some View {
        let sizePt = min(landscape ? size.height * 0.4 : size.width * 0.22, size.height * 0.28)
        return VStack(spacing: 4) {
            Text(time)
                .font(.custom(BoardCatalog.SiteFace.interBlack, size: sizePt))
                .foregroundStyle(Color(hex: 0x1A120C))
            Text(resting ? "次・REST" : "次・WORK")
                .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 16))
                .tracking(1)
                .foregroundStyle(Color(hex: 0xC8102E))
        }
        .padding(.horizontal, 28)
        .padding(.vertical, 12)
        .background(Color(hex: 0xF6EED8), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
        .overlay(alignment: .leading) {
            Rectangle().fill(Color(hex: 0xC8102E)).frame(width: 8)
        }
        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        .accessibilityLabel(time)
    }

    private func tatamiPlate(in size: CGSize, landscape: Bool) -> some View {
        let sizePt = min(landscape ? size.height * 0.5 : size.width * 0.28, landscape ? size.width * 0.16 : size.height * 0.22)
        return Text(time)
            .font(.custom(BoardCatalog.SiteFace.interBlack, size: sizePt))
            .foregroundStyle(resting ? Color(hex: 0xECFDF5) : Color.white)
            .minimumScaleFactor(0.4)
            .lineLimit(1)
            .padding(.horizontal, landscape ? 36 : 22)
            .padding(.vertical, 8)
            .background(
                (resting ? Color(hex: 0x062016).opacity(0.86) : Color(hex: 0x08101C).opacity(0.84)),
                in: RoundedRectangle(cornerRadius: 32, style: .continuous)
            )
            .overlay(RoundedRectangle(cornerRadius: 32, style: .continuous).stroke(resting ? Color(hex: 0x86EFAC).opacity(0.45) : Color.white.opacity(0.16), lineWidth: 2))
            .shadow(color: .black.opacity(0.45), radius: 22, y: 14)
            .frame(maxWidth: .infinity)
            .accessibilityLabel(time)
    }

    private func polishedDigits(in size: CGSize, landscape: Bool) -> some View {
        let sizePt = min(landscape ? size.height * 0.46 : size.width * 0.26, size.height * 0.28)
        let name = SkinCatalog.timerFontName(skinID)
        return ZStack {
            if skinID == "visionary" || skinID == "stage" || skinID == "brasil" || skinID == "kids-arcade" {
                Circle()
                    .trim(from: 0, to: progress)
                    .stroke(resting ? paint.rest : paint.work, style: StrokeStyle(lineWidth: landscape ? 16 : 12, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                    .padding(8)
                    .allowsHitTesting(false)
            }
            Text(time)
                .font(name.map { Font.custom($0, size: sizePt) } ?? .system(size: sizePt, weight: .black, design: skinID == "woodblock" ? .serif : .default))
                .foregroundStyle(resting ? paint.rest : paint.digit)
                .shadow(color: (resting ? paint.rest : paint.accent).opacity(0.45), radius: skinID == "heavy-metal" || skinID == "visionary" ? 16 : 0)
                .minimumScaleFactor(0.35)
                .lineLimit(1)
                .padding(.horizontal, 12)
                .frame(maxWidth: .infinity)
        }
        .frame(maxWidth: .infinity)
        .frame(height: landscape ? size.height * 0.62 : size.height * 0.38)
        .accessibilityLabel(time)
    }

    private var progressBar: some View {
        let colors: [Color] = skinID == "LED_GYM_WALL"
            ? (resting ? [Color(hex: 0xD97706), Color(hex: 0xFBBF24)] : [Color(hex: 0xEF4444), Color(hex: 0xFF3B30)])
            : [resting ? paint.rest : paint.work]
        let glow = colors.last ?? paint.work
        return VStack {
            Spacer()
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Color.white.opacity(0.10)
                    LinearGradient(colors: colors, startPoint: .leading, endPoint: .trailing)
                        .frame(width: max(0, g.size.width * progress))
                        .shadow(color: glow.opacity(0.65), radius: 8)
                }
            }
            .frame(height: 7)
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

struct LedDigit: View {
    var character: Character
    var color: Color

    var body: some View {
        Canvas { context, size in
            let sx = size.width / 64
            let sy = size.height / 112
            let lit = LedGlyph.lit(character) ?? LedGlyph.lit("0")!
            for (index, d) in LedGlyph.paths.enumerated() where index >= lit.count || !lit[index] {
                context.fill(svgPath(d, sx: sx, sy: sy), with: .color(color.opacity(0.08)))
            }
            var glow = context
            glow.addFilter(.shadow(color: color.opacity(0.95), radius: size.width * 0.12))
            for (index, d) in LedGlyph.paths.enumerated() where index < lit.count && lit[index] {
                glow.fill(svgPath(d, sx: sx, sy: sy), with: .color(color))
            }
        }
        .accessibilityHidden(true)
    }
}

/// Website `flap-turn` (`src/index.css`, `src/skins/whiteSkins.css`). The leaf starts at -72°
/// and the hinge is the seam, so only the top flap moves. The bottom half stays put.
enum FlipMotion {
    static let startDegrees: Double = -72
    static let hingeIsTopLeaf = true
}

/// Tatami plate face. The website inherits Inter (`src/index.css` on `.training--wt-tatami .training__clock`).
/// Inter's OFL file is not in this repo, so the plate uses Oswald, the bundled OFL face the site already uses for Stage.
enum TatamiPlate {
    /// `.training--wt-tatami .training__clock` inherits Inter at weight 900.
    static let face = BoardCatalog.SiteFace.interBlack
}

struct FlipDigitCard: View {
    var character: Character
    var rest: Bool
    @State private var leaf: Character = "0"
    @State private var angle: Double = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geo in
            let leafHeight = geo.size.height / 2
            let ringW = geo.size.width * 0.92
            let ringH = ringW * 0.32
            ZStack(alignment: .top) {
                ZStack {
                    VStack(spacing: 0) {
                        half(character, top: true, height: leafHeight)
                        half(character, top: false, height: leafHeight)
                    }
                    VStack(spacing: 0) {
                        half(leaf, top: true, height: leafHeight)
                            .rotation3DEffect(.degrees(angle), axis: (x: 1, y: 0, z: 0), anchor: .bottom, perspective: 0.5)
                        Color.clear.frame(height: leafHeight)
                    }
                    seam
                }
                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                FlipRingsView(variant: .oldSchool)
                    .frame(width: ringW, height: ringH)
                    .offset(y: -ringH * 0.43)
                    .allowsHitTesting(false)
            }
        }
        .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Color.black.opacity(0.45), lineWidth: 1))
        .shadow(color: .black.opacity(0.55), radius: 0, y: 5)
        .onAppear { leaf = character }
        .onChange(of: character) { _, new in
            guard new != leaf else { return }
            if reduceMotion {
                leaf = new
                angle = 0
                return
            }
            angle = 0
            withAnimation(.timingCurve(0.2, 0.75, 0.2, 1, duration: 0.32)) { angle = FlipMotion.startDegrees }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.32) {
                leaf = new
                angle = 0
            }
        }
    }

    private func half(_ glyph: Character, top: Bool, height: CGFloat) -> some View {
        let hi = rest ? Color(hex: 0x229C50) : Color(hex: 0x2478EA)
        let mid = rest ? Color(hex: 0x15803D) : Color(hex: 0x1D6FE0)
        let lo = rest ? Color(hex: 0x147438) : Color(hex: 0x1860C8)
        return ZStack {
            LinearGradient(colors: [hi, mid, lo], startPoint: .top, endPoint: .bottom)
            Text(String(glyph))
                .font(.system(size: height * 1.7, weight: .heavy))
                .minimumScaleFactor(0.2)
                .lineLimit(1)
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                // The glyph is centered on the seam, so each flap keeps its own half.
                .offset(y: top ? height * 0.5 : -height * 0.5)
        }
        .frame(maxWidth: .infinity)
        .frame(height: height)
        .clipped()
    }

    private var seam: some View {
        Rectangle().fill(Color.black.opacity(0.34)).frame(height: 2)
            .shadow(color: .white.opacity(0.2), radius: 0, y: 1)
    }

    }

/// Portuguese pavement stripes for Calçadão.
struct CalcadaoGround: View {
    var body: some View {
        Canvas { context, size in
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(Color(hex: 0x0E0E0E)))
            let band = size.width / 18
            for i in 0..<18 {
                let x = CGFloat(i) * band
                let color = i % 3 == 0 ? Color(hex: 0xF4F1EA) : (i % 3 == 1 ? Color(hex: 0x009C3B) : Color(hex: 0xFFDF00))
                context.fill(Path(CGRect(x: x, y: 0, width: band * 0.92, height: size.height)), with: .color(color.opacity(i % 3 == 0 ? 0.16 : 0.22)))
            }
        }
    }
}

private func svgPath(_ d: String, sx: CGFloat, sy: CGFloat) -> Path {
    var path = Path()
    let parts = d.split(separator: " ")
    var i = 0
    func num() -> CGFloat {
        let v = CGFloat(Double(parts[i]) ?? 0)
        i += 1
        return v
    }
    while i < parts.count {
        let cmd = parts[i]
        i += 1
        if cmd == "M" {
            path.move(to: CGPoint(x: num() * sx, y: num() * sy))
        } else if cmd == "L" {
            path.addLine(to: CGPoint(x: num() * sx, y: num() * sy))
        } else if cmd == "Z" {
            path.closeSubpath()
        }
    }
    return path
}
