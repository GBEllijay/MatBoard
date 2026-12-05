import SwiftUI

/// One competitor on a designed board.
struct BoardAthlete: Equatable {
    var name: String
    var belt: Belt
    var gym: String
    var points: Int
    var advantages: Int
    var penalties: Int
}

/// Live Bout and the TV board. The family picks the layout; colors come from the website paint.
struct DesignedBoard: View {
    var skinID: String
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var mat: String
    var division: String
    var status: String
    var interactive: Bool
    var showMascot: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void
    var onCall: (Corner, WinMethod) -> Void
    /// Tap the match clock. The tournament board uses the digits as Start and Pause.
    var onClock: () -> Void = {}

    private var paint: SkinPaint { SkinCatalog.paint(skinID) }
    private var frame: BoardFrame { BoardCatalog.frame(skinID) }

    var body: some View {
        framed
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
    }

    @ViewBuilder private var framed: some View {
        switch frame {
        case .mock:
            MockBoard(skinID: skinID, paint: paint, blue: blue, white: white, clock: clock, clockOver: clockOver,
                      status: status, calls: BoardCatalog.family(skinID) == .quickResult, interactive: interactive,
                      onBump: onBump, onName: onName, onCall: onCall, onClock: onClock)
        case .flaps:
            FlapBoard(paint: paint, blue: blue, white: white, clock: clock, clockOver: clockOver,
                      split: false, interactive: interactive, onBump: onBump, onName: onName)
        case .splitFlap:
            FlapBoard(paint: paint, blue: blue, white: white, clock: clock, clockOver: clockOver,
                      split: true, interactive: interactive, onBump: onBump, onName: onName)
        case .broadcast:
            BroadcastBoard(paint: paint, blue: blue, white: white, clock: clock, clockOver: clockOver,
                           interactive: interactive, onBump: onBump, onName: onName)
        case .daylight:
            DaylightBoard(paint: paint, blue: blue, white: white, clock: clock, clockOver: clockOver,
                          interactive: interactive, onBump: onBump, onName: onName)
        case .metal:
            MetalBoard(paint: paint, blue: blue, white: white, clock: clock, clockOver: clockOver,
                       mat: mat, division: division, status: status, interactive: interactive, onBump: onBump, onName: onName)
        case .sticker:
            StickerBoard(paint: paint, blue: blue, white: white, clock: clock, clockOver: clockOver,
                         mat: mat, division: division, status: status, interactive: interactive, onBump: onBump, onName: onName)
        case .woodblock:
            WoodblockBoard(paint: paint, blue: blue, white: white, clock: clock, clockOver: clockOver,
                           mat: mat, division: division, status: status, interactive: interactive, onBump: onBump, onName: onName)
        case .brasil:
            BrasilBoard(paint: paint, blue: blue, white: white, clock: clock, clockOver: clockOver,
                        mat: mat, division: division, status: status, interactive: interactive, onBump: onBump, onName: onName)
        case .arcadeFighter:
            ArcadeFighterBoard(paint: paint, blue: blue, white: white, clock: clock, clockOver: clockOver,
                               mat: mat, division: division, status: status, interactive: interactive, onBump: onBump, onName: onName)
        case .poster:
            PosterBoard(skinID: skinID, paint: paint, blue: blue, white: white, clock: clock, clockOver: clockOver,
                        mat: mat, division: division, status: status, interactive: interactive, onBump: onBump, onName: onName)
        case .kidsWallpaper:
            KidsWallpaperBoard(skinID: skinID, blue: blue, white: white, clock: clock, clockOver: clockOver,
                               showMascot: showMascot, interactive: interactive, onBump: onBump, onName: onName)
        case .arcadeKids, .stage, .reggae, .psychedelic, .visionary:
            StandardPolishedBoard(skinID: skinID, frame: frame, paint: paint, blue: blue, white: white,
                                  clock: clock, clockOver: clockOver, mat: mat, division: division, status: status,
                                  interactive: interactive, onBump: onBump, onName: onName)
        }
    }
}

// MARK: - Shared tiles

private struct ScorePress: View {
    var value: Int
    var label: String
    var color: Color
    var ink: Color
    var fontName: String?
    var labelFont: String? = nil
    var radius: CGFloat
    var big: Bool
    var enabled: Bool
    var onAdd: () -> Void
    var onSub: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            Text("\(value)")
                .font(face(big ? 54 : 36))
                .foregroundStyle(ink)
                .minimumScaleFactor(0.4)
                .lineLimit(1)
            Text(label)
                .font(labelFace(11))
                .tracking(0.8)
                .foregroundStyle(ink.opacity(0.9))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
        }
        .frame(maxWidth: .infinity, minHeight: big ? 92 : 76)
        .background(color, in: RoundedRectangle(cornerRadius: radius, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
        .holdToAdjust(onTap: { if enabled { onAdd() } }, onHold: { if enabled { onSub() } })
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(label) \(value). Tap to add, hold to subtract.")
        .accessibilityAddTraits(.isButton)
    }

    private func face(_ size: CGFloat) -> Font {
        if let fontName { return .custom(fontName, size: size) }
        return .system(size: size, weight: .heavy)
    }

    private func labelFace(_ size: CGFloat) -> Font {
        if let labelFont { return .custom(labelFont, size: size) }
        return face(size)
    }
}

private struct NameButton: View {
    var name: String
    var belt: Belt
    var gym: String
    var ink: Color
    var fontName: String?
    var gymFont: String? = nil
    var enabled: Bool
    var action: () -> Void

    var body: some View {
        Button(action: { if enabled { action() } }) {
            HStack(spacing: 8) {
                BeltChip(belt: belt)
                VStack(alignment: .leading, spacing: 0) {
                    Text(name)
                        .font(fontName.map { .custom($0, size: 26) } ?? .title2.weight(.heavy))
                        .foregroundStyle(ink)
                        .lineLimit(1)
                        .minimumScaleFactor(0.5)
                    if !gym.isEmpty {
                        Text(gym)
                            .font(gymFont.map { .custom($0, size: 13) } ?? .caption.weight(.semibold))
                            .foregroundStyle(ink.opacity(0.75))
                            .lineLimit(1)
                    }
                }
                Spacer(minLength: 0)
            }
            .frame(minHeight: 44)
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
    }
}

// MARK: - Mock-Tournament and Quick Result

/// Website Match Display for the default board (`src/pages/MatchDisplay.tsx`, `.bout` in `src/index.css`).
/// One field, two competitor bands, and the match clock between them. The digits start and pause the clock.
private struct MockBoard: View {
    var skinID: String
    var paint: SkinPaint
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var status: String
    var calls: Bool
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void
    var onCall: (Corner, WinMethod) -> Void
    var onClock: () -> Void

    var body: some View {
        GeometryReader { geo in
            let landscape = geo.size.width > geo.size.height
            VStack(spacing: landscape ? 6 : 8) {
                lane(.a, blue, paint.laneA, paint.laneAInk, landscape: landscape)
                clockBand(landscape: landscape)
                lane(.b, white, paint.laneB, paint.laneBInk, landscape: landscape)
            }
            .padding(.horizontal, landscape ? 8 : 10)
            .padding(.vertical, landscape ? 6 : 8)
        }
    }

    private func clockBand(landscape: Bool) -> some View {
        let paused = status == "Paused"
        let digit = landscape ? geoDigit(landscape) : 64
        return VStack(spacing: 2) {
            Button(action: onClock) {
                Text(clock)
                    .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: landscape ? 56 : digit))
                    .foregroundStyle(clockOver ? Color(hex: 0xC8102E) : Color.white)
                    .minimumScaleFactor(0.4)
                    .lineLimit(1)
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Match clock \(clock). \(status)")
            Button(action: onClock) {
                Text(status.uppercased())
                    .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: paused ? (landscape ? 22 : 28) : 13))
                    .tracking(paused ? 2 : 1.4)
                    .foregroundStyle(Color.white)
                    .padding(.horizontal, paused ? 14 : 0)
                    .padding(.vertical, paused ? 6 : 0)
                    .background(paused ? Color(hex: 0xC41E1E) : Color.clear, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            }
            .buttonStyle(.plain)
        }
        .frame(maxWidth: .infinity)
    }

    private func geoDigit(_ landscape: Bool) -> CGFloat { landscape ? 56 : 64 }

    private func lane(_ corner: Corner, _ athlete: BoardAthlete, _ bg: Color, _ ink: Color, landscape: Bool) -> some View {
        let who = NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: ink, fontName: BoardCatalog.SiteFace.interExtraBold, enabled: interactive) {
            onName(corner)
        }
        let scores = HStack(spacing: landscape ? 8 : 6) {
            tile(athlete.points, landscape ? "Points" : "Points", paint.points, .points, corner)
            tile(athlete.advantages, landscape ? "Advantages" : "Adv", paint.advantage, .advantages, corner)
            tile(athlete.penalties, landscape ? "Penalties" : "Pen", paint.penalty, .penalties, corner)
        }
        return VStack(alignment: .leading, spacing: 8) {
            if landscape {
                HStack(alignment: .center, spacing: 12) {
                    who.frame(maxWidth: .infinity, alignment: .leading)
                    scores.frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            } else {
                who
                scores.frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            if calls {
                HStack(spacing: 8) {
                    call("Win", Color(hex: 0x16A34A)) { onCall(corner, .points) }
                    call("DQ", Color(hex: 0xF5544F)) { onCall(corner, .disqualification) }
                }
            }
        }
        .padding(landscape ? 8 : 12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(bg, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private func tile(_ value: Int, _ label: String, _ color: Color, _ field: ScoreState.Field, _ corner: Corner) -> some View {
        VStack(spacing: 0) {
            Text(label)
                .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 11))
                .tracking(1.2)
                .textCase(.uppercase)
                .foregroundStyle(Color.white)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            Text("\(value)")
                .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 48))
                .foregroundStyle(Color.white)
                .minimumScaleFactor(0.3)
                .lineLimit(1)
                .frame(maxHeight: .infinity)
        }
        .padding(.vertical, 6)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(color, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .holdToAdjust(onTap: { if interactive { onBump(corner, field, 1) } }, onHold: { if interactive { onBump(corner, field, -1) } })
        .accessibilityLabel("\(label) \(value). Tap to add, hold to subtract.")
    }

    private func call(_ title: String, _ color: Color, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 17))
                .foregroundStyle(title == "Win" ? Color(hex: 0x0E1726) : Color.white)
                .frame(maxWidth: .infinity, minHeight: 44)
                .background(color, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
        .disabled(!interactive)
    }
}

// MARK: - Old School and Split-Flap Pro

private struct FlapBoard: View {
    var paint: SkinPaint
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var split: Bool
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void

    var body: some View {
        VStack(spacing: 10) {
            flapLane(.a, blue, split ? Color(hex: 0x2A2E36) : Color(hex: 0x1A68D4), split ? Color(hex: 0xF7F4EE) : .white)
            Text(clock)
                .font(.system(size: 42, weight: .heavy).monospacedDigit())
                .foregroundStyle(clockOver ? paint.penalty : Color(hex: 0xF7F4EE))
            flapLane(.b, white, split ? Color(hex: 0xF4F1EA) : Color(hex: 0xE44534), split ? Color(hex: 0x1A1C22) : .white)
        }
        .padding(12)
        .background(Color(hex: split ? 0x121418 : 0x0A0A0A), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(Color(hex: 0x2A2A2A), lineWidth: split ? 0 : 8))
    }

    private func flapLane(_ corner: Corner, _ athlete: BoardAthlete, _ bg: Color, _ ink: Color) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: ink, fontName: nil, enabled: interactive) {
                onName(corner)
            }
            .padding(.horizontal, split ? 8 : 0)
            .frame(maxWidth: .infinity)
            .background(split ? Color.black.opacity(0.18) : Color.clear, in: RoundedRectangle(cornerRadius: 4))
            HStack(alignment: .bottom, spacing: 8) {
                flap(athlete.points, "PTS", .points, corner, tall: true, card: split ? Color(hex: 0x1C1C1C) : bg)
                flap(athlete.advantages, "ADV", .advantages, corner, tall: false, card: split ? Color(hex: 0x2A2A2A) : bg.opacity(0.85))
                flap(athlete.penalties, "PEN", .penalties, corner, tall: false, card: split ? Color(hex: 0x3A1216) : bg.opacity(0.7))
            }
        }
        .padding(8)
        .background(bg.opacity(split ? 1 : 0.25), in: RoundedRectangle(cornerRadius: 6))
    }

    private func flap(_ value: Int, _ label: String, _ field: ScoreState.Field, _ corner: Corner, tall: Bool, card: Color) -> some View {
        VStack(spacing: 4) {
            Text(label).font(.caption2.weight(.heavy)).tracking(1).foregroundStyle(Color(hex: 0xF2F2F2))
            FlapDigits(value: value, tall: tall, card: card, lightInk: false, split: split)
                .frame(height: tall ? 88 : 58)
        }
        .frame(maxWidth: .infinity)
        .holdToAdjust(onTap: { if interactive { onBump(corner, field, 1) } }, onHold: { if interactive { onBump(corner, field, -1) } })
        .accessibilityLabel("\(label) \(value)")
    }
}

/// Top-hinged flap. The website `flap-turn` rotates the tile from the top edge, not around its middle.
private struct FlapDigits: View {
    var value: Int
    var tall: Bool
    var card: Color
    var lightInk: Bool
    var split: Bool = false

    var body: some View {
        let text = String(format: "%02d", abs(value) % 100)
        HStack(spacing: 4) {
            ForEach(Array(text.enumerated()), id: \.offset) { _, ch in
                ZStack {
                    card
                    VStack(spacing: 0) {
                        Color.white.opacity(0.18)
                        Color.black.opacity(0.15)
                    }
                    Text(String(ch))
                        .font(.system(size: tall ? 48 : 28, weight: .heavy).monospacedDigit())
                        .foregroundStyle(lightInk ? Color(hex: 0x1A1C22) : .white)
                    Rectangle().fill(Color.black.opacity(0.34)).frame(height: 2)
                    FlipRingsView(variant: split ? .splitFlap : .oldSchool)
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                        .offset(y: -10)
                }
                .clipShape(RoundedRectangle(cornerRadius: 2))
                .shadow(color: .black.opacity(0.55), radius: 0, y: 4)
            }
        }
    }

    }

// MARK: - Clean Mat Broadcast

private struct BroadcastBoard: View {
    var paint: SkinPaint
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void

    var body: some View {
        VStack(spacing: 0) {
            strip(.a, blue)
            Text(clock)
                .font(.system(size: 84, weight: .heavy).monospacedDigit())
                .foregroundStyle(clockOver ? paint.penalty : .white)
                .minimumScaleFactor(0.4)
                .lineLimit(1)
                .frame(maxWidth: .infinity, minHeight: 120)
                .background(Color(hex: 0x06101F))
            strip(.b, white)
        }
        .background(Color(hex: 0x0B1B36))
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color(hex: 0x7EB6FF).opacity(0.45), lineWidth: 2))
    }

    private func strip(_ corner: Corner, _ athlete: BoardAthlete) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: .white, fontName: nil, enabled: interactive) {
                onName(corner)
            }
            HStack(spacing: 6) {
                ScorePress(value: athlete.points, label: "PTS", color: paint.points, ink: .white, fontName: nil, radius: 4, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .points, 1) }, onSub: { onBump(corner, .points, -1) })
                ScorePress(value: athlete.advantages, label: "ADV", color: paint.advantage, ink: .white, fontName: nil, radius: 4, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .advantages, 1) }, onSub: { onBump(corner, .advantages, -1) })
                ScorePress(value: athlete.penalties, label: "PEN", color: paint.penalty, ink: .white, fontName: nil, radius: 4, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .penalties, 1) }, onSub: { onBump(corner, .penalties, -1) })
            }
        }
        .padding(10)
        .background(Color(hex: corner == .a ? 0x0E2A5C : 0x12315F))
    }
}

// MARK: - High-Contrast Daylight

private struct DaylightBoard: View {
    var paint: SkinPaint
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void

    var body: some View {
        VStack(spacing: 12) {
            Text(clock)
                .font(.system(size: 64, weight: .black).monospacedDigit())
                .foregroundStyle(clockOver ? paint.penalty : Color(hex: 0x14161C))
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8)
                .overlay(Rectangle().stroke(Color(hex: 0x14161C), lineWidth: 3))
            lane(.a, blue, Color(hex: 0x102048), .white)
            lane(.b, white, Color(hex: 0xFFFCF6), Color(hex: 0x14161C))
        }
        .padding(12)
        .background(Color(hex: 0xF6F1E4))
        .overlay(Rectangle().stroke(Color(hex: 0x14161C), lineWidth: 4))
    }

    private func lane(_ corner: Corner, _ athlete: BoardAthlete, _ bg: Color, _ ink: Color) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: ink, fontName: nil, enabled: interactive) { onName(corner) }
            HStack(spacing: 6) {
                ScorePress(value: athlete.points, label: "POINTS", color: paint.points, ink: .white, fontName: nil, radius: 0, big: true, enabled: interactive,
                           onAdd: { onBump(corner, .points, 1) }, onSub: { onBump(corner, .points, -1) })
                ScorePress(value: athlete.advantages, label: "ADV", color: paint.advantage, ink: .white, fontName: nil, radius: 0, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .advantages, 1) }, onSub: { onBump(corner, .advantages, -1) })
                ScorePress(value: athlete.penalties, label: "PEN", color: paint.penalty, ink: .white, fontName: nil, radius: 0, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .penalties, 1) }, onSub: { onBump(corner, .penalties, -1) })
            }
        }
        .padding(10)
        .background(bg)
        .overlay(Rectangle().stroke(Color(hex: 0x14161C), lineWidth: 2))
    }
}

// MARK: - Polished families

private struct StandardPolishedBoard: View {
    var skinID: String
    var frame: BoardFrame
    var paint: SkinPaint
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var mat: String
    var division: String
    var status: String
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void

    var body: some View {
        VStack(spacing: 8) {
            header
            if frame == .reggae { reggaeStripes }
            row(.a, blue)
            band
            row(.b, white)
        }
        .padding(10)
        .background { backdrop }
        .clipShape(RoundedRectangle(cornerRadius: frame == .visionary ? 18 : 12, style: .continuous))
    }

    @ViewBuilder private var backdrop: some View {
        if let name = BoardCatalog.wallpaper(skinID) {
            ZStack {
                Image(name).resizable().scaledToFill()
                paint.bg.opacity(0.72)
            }
        } else if frame == .psychedelic {
            LinearGradient(colors: [Color(hex: 0x2A0060), Color(hex: 0x0E0024), Color(hex: 0xFF4AD8).opacity(0.45)], startPoint: .topLeading, endPoint: .bottomTrailing)
        } else if frame == .arcadeKids {
            RadialGradient(colors: [Color(hex: 0x4B2FD6), Color(hex: 0x1A1155)], center: .top, startRadius: 10, endRadius: 500)
        } else {
            paint.bg
        }
    }

    private var reggaeStripes: some View {
        HStack(spacing: 0) {
            Color(hex: 0x1B7A3A); Color(hex: 0xF2B705); Color(hex: 0xC62222)
        }
        .frame(height: 8)
        .clipShape(Capsule())
    }

    private var header: some View {
        HStack {
            Image("AdvantageMark").resizable().scaledToFit().frame(width: 28, height: 28)
            VStack(alignment: .leading, spacing: 0) {
                Text(mat.isEmpty ? "Mat 1" : mat)
                    .font(face(16))
                    .foregroundStyle(frame == .visionary ? Color(hex: 0xFFF1D6) : paint.ink)
                Text(division.isEmpty ? "Open division" : division)
                    .font(.caption.weight(.bold))
                    .tracking(1)
                    .foregroundStyle(paint.muted)
            }
            Spacer()
        }
    }

    private var band: some View {
        HStack {
            Text(status.isEmpty ? "LIVE" : status)
                .font(.caption.weight(.heavy)).tracking(1.2).foregroundStyle(paint.ink).lineLimit(1)
            Spacer()
            Text(clock)
                .font(face(frame == .visionary ? 36 : 32))
                .foregroundStyle(clockOver ? paint.penalty : paint.digit)
                .padding(.horizontal, frame == .arcadeKids ? 18 : 8)
                .padding(.vertical, 4)
                .background(frame == .arcadeKids ? Color(hex: 0x140B3D) : (frame == .visionary ? Color.white.opacity(0.12) : Color.clear),
                            in: Capsule())
            Spacer()
            Text(clockOver ? "FINAL" : "ROUND")
                .font(.caption.weight(.heavy)).tracking(1.2).foregroundStyle(paint.ink)
        }
    }

    private func row(_ corner: Corner, _ athlete: BoardAthlete) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym,
                       ink: corner == .a ? paint.laneAInk : paint.laneBInk,
                       fontName: BoardCatalog.wordFace(skinID), enabled: interactive) {
                onName(corner)
            }
            HStack(spacing: 6) {
                press(athlete.points, "POINTS", paint.points, .points, corner, true)
                press(athlete.advantages, "ADV", paint.advantage, .advantages, corner, false)
                press(athlete.penalties, "PEN", paint.penalty, .penalties, corner, false)
            }
        }
        .padding(8)
        .background(corner == .a ? paint.laneA.opacity(0.92) : paint.laneB.opacity(0.92), in: RoundedRectangle(cornerRadius: 10))
    }

    private func press(_ value: Int, _ label: String, _ color: Color, _ field: ScoreState.Field, _ corner: Corner, _ big: Bool) -> some View {
        ScorePress(value: value, label: label, color: color, ink: .white, fontName: BoardCatalog.numberFace(skinID),
                   radius: frame == .visionary ? 14 : 8, big: big, enabled: interactive,
                   onAdd: { onBump(corner, field, 1) }, onSub: { onBump(corner, field, -1) })
    }

    private func face(_ size: CGFloat) -> Font {
        if let name = BoardCatalog.wordFace(skinID) { return .custom(name, size: size) }
        return .system(size: size, weight: .heavy)
    }
}

private struct MetalBoard: View {
    var paint: SkinPaint
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var mat: String
    var division: String
    var status: String
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void

    var body: some View {
        VStack(spacing: 6) {
            HStack {
                Text("Advantage")
                    .font(.custom("PirataOne-Regular", size: 28))
                    .foregroundStyle(Color(hex: 0xFFC53A))
                Spacer()
                Text(mat.isEmpty ? "Round 1" : mat)
                    .font(.custom("PirataOne-Regular", size: 18))
                    .foregroundStyle(Color(hex: 0xFFF3D6))
            }
            flame
            metalRow(.a, blue, "BLUE")
            HStack {
                Text(status.isEmpty ? "LIVE" : status).font(.custom("Oswald-Bold", size: 14)).foregroundStyle(Color(hex: 0xFF8A22))
                Spacer()
                Text(clock).font(.custom("Anton-Regular", size: 40)).foregroundStyle(clockOver ? paint.penalty : .white)
                Spacer()
                Text(division.isEmpty ? "OPEN" : division).font(.custom("Oswald-Bold", size: 14)).foregroundStyle(Color(hex: 0xFFF3D6)).lineLimit(1)
            }
            .padding(.vertical, 4)
            .background(Color(hex: 0x1B0A06))
            metalRow(.b, white, "WHITE")
            flame
        }
        .padding(10)
        .background(LinearGradient(colors: [Color(hex: 0x140806), Color(hex: 0x050506)], startPoint: .top, endPoint: .bottom))
    }

    private var flame: some View {
        LinearGradient(colors: [Color(hex: 0xFF3B30), Color(hex: 0xFF8A22), Color(hex: 0xFFC53A), Color(hex: 0xFF3B30)], startPoint: .leading, endPoint: .trailing)
            .frame(height: 6)
            .clipShape(Capsule())
    }

    private func metalRow(_ corner: Corner, _ athlete: BoardAthlete, _ side: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(side).font(.custom("Oswald-Bold", size: 12)).tracking(1).foregroundStyle(Color(hex: 0xFFC53A))
                NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: Color(hex: 0xFFF3D6), fontName: "PirataOne-Regular", enabled: interactive) {
                    onName(corner)
                }
            }
            HStack(spacing: 6) {
                ScorePress(value: athlete.points, label: "PTS", color: paint.points, ink: Color(hex: 0x1B0A06), fontName: "Anton-Regular", radius: 2, big: true, enabled: interactive,
                           onAdd: { onBump(corner, .points, 1) }, onSub: { onBump(corner, .points, -1) })
                ScorePress(value: athlete.advantages, label: "ADV", color: paint.advantage, ink: Color(hex: 0x061018), fontName: "Anton-Regular", radius: 2, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .advantages, 1) }, onSub: { onBump(corner, .advantages, -1) })
                ScorePress(value: athlete.penalties, label: "PEN", color: paint.penalty, ink: .white, fontName: "Anton-Regular", radius: 2, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .penalties, 1) }, onSub: { onBump(corner, .penalties, -1) })
            }
        }
        .padding(8)
        .background(Color(hex: 0x1B0A06))
        .overlay(Rectangle().stroke(Color(hex: 0xFF6012).opacity(0.7), lineWidth: 1))
    }
}

private struct StickerBoard: View {
    var paint: SkinPaint
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var mat: String
    var division: String
    var status: String
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void

    var body: some View {
        VStack(spacing: 10) {
            Text(mat.isEmpty ? "MAT" : mat)
                .font(.custom(BoardCatalog.SiteFace.luckiest, size: 18))
                .foregroundStyle(Color(hex: 0x1B1B2F))
                .padding(.horizontal, 12)
                .padding(.vertical, 4)
                .background(Color.white, in: RoundedRectangle(cornerRadius: 10))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color(hex: 0x1B1B2F), lineWidth: 3))
                .rotationEffect(.degrees(-2))
            stickerRow(.a, blue, paint.laneA)
            Text(clock)
                .font(.custom("LilitaOne", size: 48))
                .foregroundStyle(Color(hex: 0x1B1B2F))
                .padding(.horizontal, 16)
                .background(Color.white, in: RoundedRectangle(cornerRadius: 14))
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color(hex: 0x1B1B2F), lineWidth: 4))
                .shadow(color: Color(hex: 0x1B1B2F), radius: 0, x: 4, y: 4)
                .rotationEffect(.degrees(-1))
            stickerRow(.b, white, paint.laneB)
            Text(status.isEmpty ? (clockOver ? "FINAL" : "LIVE") : status)
                .font(.custom(BoardCatalog.SiteFace.luckiest, size: 16))
                .foregroundStyle(Color(hex: 0x1B1B2F))
        }
        .padding(12)
        .background(
            Color(hex: 0x8FD3FF)
                .overlay(Canvas { ctx, size in
                    let step: CGFloat = 18
                    var y: CGFloat = 0
                    while y < size.height {
                        var x: CGFloat = (Int(y / step) % 2 == 0) ? 0 : step / 2
                        while x < size.width {
                            ctx.fill(Path(ellipseIn: CGRect(x: x, y: y, width: 6, height: 6)), with: .color(.white.opacity(0.55)))
                            x += step
                        }
                        y += step
                    }
                })
        )
    }

    private func stickerRow(_ corner: Corner, _ athlete: BoardAthlete, _ bg: Color) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: Color(hex: 0x1B1B2F), fontName: "LilitaOne", gymFont: BoardCatalog.SiteFace.luckiest, enabled: interactive) {
                onName(corner)
            }
            HStack(spacing: 6) {
                ScorePress(value: athlete.points, label: "PTS", color: paint.points, ink: .white, fontName: "LilitaOne", radius: 12, big: true, enabled: interactive,
                           onAdd: { onBump(corner, .points, 1) }, onSub: { onBump(corner, .points, -1) })
                ScorePress(value: athlete.advantages, label: "ADV", color: paint.advantage, ink: Color(hex: 0x1B1B2F), fontName: "LilitaOne", radius: 12, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .advantages, 1) }, onSub: { onBump(corner, .advantages, -1) })
                ScorePress(value: athlete.penalties, label: "PEN", color: paint.penalty, ink: .white, fontName: "LilitaOne", radius: 12, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .penalties, 1) }, onSub: { onBump(corner, .penalties, -1) })
            }
        }
        .padding(8)
        .background(bg, in: RoundedRectangle(cornerRadius: 16))
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color(hex: 0x1B1B2F), lineWidth: 3))
        .shadow(color: Color(hex: 0x1B1B2F), radius: 0, x: 4, y: 4)
    }
}

private struct WoodblockBoard: View {
    var paint: SkinPaint
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var mat: String
    var division: String
    var status: String
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void

    var body: some View {
        VStack(spacing: 8) {
            HStack {
                Text((mat.isEmpty ? "MAT" : mat).uppercased())
                    .font(.custom(BoardCatalog.SiteFace.frauncesExtraBold, size: 14))
                    .tracking(2)
                    .foregroundStyle(Color(hex: 0xB8352B))
                Spacer()
                Text(division.isEmpty ? "OPEN" : division.uppercased())
                    .font(.custom(BoardCatalog.SiteFace.frauncesBold, size: 12))
                    .foregroundStyle(Color(hex: 0x1F3A5F))
            }
            paperRow(.a, blue)
            Text(clock)
                .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 36))
                .foregroundStyle(clockOver ? paint.penalty : Color(hex: 0x1F3A5F))
                .padding(.horizontal, 16)
                .padding(.vertical, 4)
                .overlay(RoundedRectangle(cornerRadius: 4).stroke(Color(hex: 0x1F3A5F), lineWidth: 3))
                .background(Color(hex: 0xFBF6E7))
            paperRow(.b, white)
            Text(status.isEmpty ? (clockOver ? "FINAL" : "LIVE") : status)
                .font(.custom(BoardCatalog.SiteFace.frauncesExtraBold, size: 13))
                .tracking(2)
                .foregroundStyle(Color(hex: 0x1F3A5F))
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .background(Color(hex: 0xF6EED8))
                .overlay(RoundedRectangle(cornerRadius: 2).stroke(Color(hex: 0x1F3A5F), lineWidth: 2))
        }
        .padding(12)
        .background {
            ZStack {
                if let name = BoardCatalog.wallpaper(skinIDPlaceholder) {
                    Image(name).resizable().scaledToFill()
                }
                Color(hex: 0xEFE4C8).opacity(0.88)
            }
        }
    }

    /// Woodblock's photograph is keyed by the slug, not by this view's paint id.
    private var skinIDPlaceholder: String { "woodblock" }

    private func paperRow(_ corner: Corner, _ athlete: BoardAthlete) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: Color(hex: 0x1F3A5F), fontName: BoardCatalog.SiteFace.dmSerif, gymFont: BoardCatalog.SiteFace.dmSerifItalic, enabled: interactive) {
                onName(corner)
            }
            HStack(spacing: 6) {
                ScorePress(value: athlete.points, label: "PTS", color: paint.points, ink: Color(hex: 0xF6EED8), fontName: BoardCatalog.SiteFace.interExtraBold, labelFont: BoardCatalog.SiteFace.frauncesExtraBold, radius: 2, big: true, enabled: interactive,
                           onAdd: { onBump(corner, .points, 1) }, onSub: { onBump(corner, .points, -1) })
                ScorePress(value: athlete.advantages, label: "ADV", color: paint.advantage, ink: Color(hex: 0xF6EED8), fontName: BoardCatalog.SiteFace.interExtraBold, labelFont: BoardCatalog.SiteFace.frauncesExtraBold, radius: 2, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .advantages, 1) }, onSub: { onBump(corner, .advantages, -1) })
                ScorePress(value: athlete.penalties, label: "PEN", color: paint.penalty, ink: Color(hex: 0xF6EED8), fontName: BoardCatalog.SiteFace.interExtraBold, labelFont: BoardCatalog.SiteFace.frauncesExtraBold, radius: 2, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .penalties, 1) }, onSub: { onBump(corner, .penalties, -1) })
            }
        }
        .padding(8)
        .background(Color(hex: 0xFBF6E7).opacity(0.92))
        .overlay(Rectangle().stroke(Color(hex: 0x1F3A5F), lineWidth: 1))
    }
}

private struct BrasilBoard: View {
    var paint: SkinPaint
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var mat: String
    var division: String
    var status: String
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 0) { Color(hex: 0x009C3B); Color(hex: 0xFFDF00) }.frame(height: 8)
            VStack(spacing: 8) {
                Text(mat.isEmpty ? "BRASIL" : mat)
                    .font(.system(size: 16, weight: .black))
                    .tracking(2)
                    .foregroundStyle(Color(hex: 0xFFDF00))
                lane(.a, blue, Color(hex: 0x009C3B), .white)
                ZStack {
                    Text(clock)
                        .font(.system(size: 40, weight: .black).monospacedDigit())
                        .foregroundStyle(clockOver ? paint.penalty : Color(hex: 0x002776))
                        .padding(.horizontal, 28)
                        .padding(.vertical, 4)
                        .background(Color(hex: 0xFFDF00))
                    HStack {
                        diamond
                        Spacer()
                        diamond
                    }
                }
                lane(.b, white, Color(hex: 0xFFDF00), Color(hex: 0x002776))
                Text(status.isEmpty ? "AO VIVO" : status)
                    .font(.caption.weight(.heavy)).tracking(1.4).foregroundStyle(.white)
            }
            .padding(10)
            HStack(spacing: 0) { Color(hex: 0xFFDF00); Color(hex: 0x009C3B) }.frame(height: 8)
        }
        .background(Color(hex: 0x002776))
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }

    private var diamond: some View {
        Rectangle().fill(Color(hex: 0x002776)).frame(width: 10, height: 10).rotationEffect(.degrees(45))
    }

    private func lane(_ corner: Corner, _ athlete: BoardAthlete, _ bg: Color, _ ink: Color) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: ink, fontName: nil, enabled: interactive) { onName(corner) }
            HStack(spacing: 6) {
                ScorePress(value: athlete.points, label: "PTS", color: .white, ink: Color(hex: 0x002776), fontName: nil, radius: 4, big: true, enabled: interactive,
                           onAdd: { onBump(corner, .points, 1) }, onSub: { onBump(corner, .points, -1) })
                ScorePress(value: athlete.advantages, label: "ADV", color: Color(hex: 0xFFDF00), ink: Color(hex: 0x002776), fontName: nil, radius: 4, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .advantages, 1) }, onSub: { onBump(corner, .advantages, -1) })
                ScorePress(value: athlete.penalties, label: "PEN", color: paint.penalty, ink: .white, fontName: nil, radius: 4, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .penalties, 1) }, onSub: { onBump(corner, .penalties, -1) })
            }
        }
        .padding(8)
        .background(bg)
    }
}

private struct ArcadeFighterBoard: View {
    var paint: SkinPaint
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var mat: String
    var division: String
    var status: String
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void

    var body: some View {
        VStack(spacing: 6) {
            fighter(.a, blue, "1P")
            VStack(spacing: 2) {
                Text("MATCH").font(.custom("RussoOne-Regular", size: 14)).foregroundStyle(Color(hex: 0xFFD23F))
                Text(clock).font(.custom("RussoOne-Regular", size: 36)).foregroundStyle(.white)
                HStack(spacing: 4) {
                    ForEach(0..<max(1, mat.count % 5 + 3), id: \.self) { _ in
                        Circle().fill(Color(hex: 0xFFD23F)).frame(width: 6, height: 6)
                    }
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 6)
            .background(Color(hex: 0x120A18))
            fighter(.b, white, "2P")
        }
        .padding(8)
        .background {
            ZStack {
                if let name = BoardCatalog.wallpaper("arcade-fighter") {
                    Image(name).resizable().scaledToFill()
                }
                Color(hex: 0x07060C).opacity(0.82)
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 8))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(Color(hex: 0xFFD23F), lineWidth: 2))
    }

    private func fighter(_ corner: Corner, _ athlete: BoardAthlete, _ tag: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(tag).font(.custom("RussoOne-Regular", size: 14)).foregroundStyle(Color(hex: 0xFFD23F))
                    .padding(.horizontal, 8).padding(.vertical, 2)
                    .overlay(RoundedRectangle(cornerRadius: 4).stroke(Color(hex: 0xFFD23F), lineWidth: 1))
                NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym,
                           ink: corner == .a ? .white : Color(hex: 0x140818),
                           fontName: "RussoOne-Regular", enabled: interactive) {
                    onName(corner)
                }
            }
            HStack(spacing: 6) {
                ScorePress(value: athlete.points, label: "PTS", color: paint.points, ink: Color(hex: 0x140818), fontName: "RussoOne-Regular", radius: 4, big: true, enabled: interactive,
                           onAdd: { onBump(corner, .points, 1) }, onSub: { onBump(corner, .points, -1) })
                ScorePress(value: athlete.advantages, label: "ADV", color: paint.advantage, ink: Color(hex: 0x061018), fontName: "RussoOne-Regular", radius: 4, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .advantages, 1) }, onSub: { onBump(corner, .advantages, -1) })
                ScorePress(value: athlete.penalties, label: "PEN", color: paint.penalty, ink: .white, fontName: "RussoOne-Regular", radius: 4, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .penalties, 1) }, onSub: { onBump(corner, .penalties, -1) })
            }
        }
        .padding(8)
        .background(corner == .a ? Color(hex: 0x1C46CC).opacity(0.9) : Color(hex: 0xF4F1EA))
    }
}

private struct PosterBoard: View {
    var skinID: String
    var paint: SkinPaint
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var mat: String
    var division: String
    var status: String
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void

    var body: some View {
        VStack(spacing: 6) {
            HStack {
                Image("AdvantageMark").resizable().scaledToFit().frame(width: 26, height: 26)
                Text("Advantage")
                    .font(face(18))
                    .foregroundStyle(paint.accent)
                Spacer()
                VStack(alignment: .trailing, spacing: 0) {
                    Text(mat.isEmpty ? "ROUND" : mat).font(face(14)).foregroundStyle(paint.ink).lineLimit(1)
                    Text(division.isEmpty ? "OPEN" : division).font(.caption2.weight(.bold)).foregroundStyle(paint.muted).lineLimit(1)
                }
            }
            posterRow(.a, blue, "BLUE")
            HStack {
                Text(status.isEmpty ? "LIVE" : status).font(.caption.weight(.heavy)).tracking(1).foregroundStyle(paint.ink).lineLimit(1)
                Spacer()
                Text(clock)
                    .font(face(34))
                    .foregroundStyle(clockOver ? paint.penalty : paint.digit)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 2)
                    .background(paint.field, in: RoundedRectangle(cornerRadius: 6))
                    .overlay(RoundedRectangle(cornerRadius: 6).stroke(paint.accent, lineWidth: 2))
                Spacer()
                Text(clockOver ? "FINAL" : "GO")
                    .font(.caption.weight(.heavy)).tracking(1).foregroundStyle(paint.accent)
            }
            posterRow(.b, white, "WHITE")
        }
        .padding(10)
        .background {
            if let name = BoardCatalog.wallpaper(skinID) {
                ZStack {
                    Image(name).resizable().scaledToFill()
                    paint.bg.opacity(0.55)
                }
            } else {
                paint.bg
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(paint.accent.opacity(0.8), lineWidth: 2))
    }

    private func posterRow(_ corner: Corner, _ athlete: BoardAthlete, _ side: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(side).font(.caption.weight(.black)).tracking(1).foregroundStyle(paint.accent)
                NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym,
                           ink: corner == .a ? paint.laneAInk : paint.laneBInk,
                           fontName: BoardCatalog.wordFace(skinID), enabled: interactive) {
                    onName(corner)
                }
            }
            HStack(spacing: 6) {
                ScorePress(value: athlete.points, label: "PTS", color: paint.points, ink: .white, fontName: BoardCatalog.numberFace(skinID), radius: 4, big: true, enabled: interactive,
                           onAdd: { onBump(corner, .points, 1) }, onSub: { onBump(corner, .points, -1) })
                ScorePress(value: athlete.advantages, label: "ADV", color: paint.advantage, ink: Color(hex: 0x102018), fontName: BoardCatalog.numberFace(skinID), radius: 4, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .advantages, 1) }, onSub: { onBump(corner, .advantages, -1) })
                ScorePress(value: athlete.penalties, label: "PEN", color: paint.penalty, ink: .white, fontName: BoardCatalog.numberFace(skinID), radius: 4, big: false, enabled: interactive,
                           onAdd: { onBump(corner, .penalties, 1) }, onSub: { onBump(corner, .penalties, -1) })
            }
        }
        .padding(8)
        .background((corner == .a ? paint.laneA : paint.laneB).opacity(0.92), in: RoundedRectangle(cornerRadius: 8))
    }

    private func face(_ size: CGFloat) -> Font {
        if let name = BoardCatalog.wordFace(skinID) { return .custom(name, size: size) }
        return .system(size: size, weight: .heavy)
    }
}

// MARK: - Kids wallpapers

private struct KidsWallpaperBoard: View {
    var skinID: String
    var blue: BoardAthlete
    var white: BoardAthlete
    var clock: String
    var clockOver: Bool
    var showMascot: Bool
    var interactive: Bool
    var onBump: (Corner, ScoreState.Field, Int) -> Void
    var onName: (Corner) -> Void

    var body: some View {
        ZStack(alignment: .bottomLeading) {
            VStack(spacing: 8) {
                lane(.a, blue, Color(hex: 0x004EBA))
                Text(clock)
                    .font(.system(size: 40, weight: .heavy).monospacedDigit())
                    .foregroundStyle(Color(hex: 0x1B2433))
                    .padding(.horizontal, 16)
                    .padding(.vertical, 4)
                    .background(.white.opacity(0.92), in: Capsule())
                lane(.b, white, Color(hex: 0xD7DEEA))
            }
            .padding(10)
            if showMascot {
                Image("GrandmasterD")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 72, height: 100)
                    .accessibilityHidden(true)
                    .padding(4)
            }
        }
        .background {
            Image(skinID).resizable().scaledToFill()
        }
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    private func lane(_ corner: Corner, _ athlete: BoardAthlete, _ rail: Color) -> some View {
        HStack(spacing: 0) {
            rail.frame(width: 12)
            VStack(alignment: .leading, spacing: 4) {
                NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: Color(hex: 0x1B2433), fontName: nil, enabled: interactive) {
                    onName(corner)
                }
                HStack(spacing: 6) {
                    ScorePress(value: athlete.points, label: "PTS", color: Color(hex: 0x4AAF45), ink: .white, fontName: nil, radius: 8, big: false, enabled: interactive,
                               onAdd: { onBump(corner, .points, 1) }, onSub: { onBump(corner, .points, -1) })
                    ScorePress(value: athlete.advantages, label: "ADV", color: Color(hex: 0xFC9C36), ink: .white, fontName: nil, radius: 8, big: false, enabled: interactive,
                               onAdd: { onBump(corner, .advantages, 1) }, onSub: { onBump(corner, .advantages, -1) })
                    ScorePress(value: athlete.penalties, label: "PEN", color: Color(hex: 0xC8102E), ink: .white, fontName: nil, radius: 8, big: false, enabled: interactive,
                               onAdd: { onBump(corner, .penalties, 1) }, onSub: { onBump(corner, .penalties, -1) })
                }
            }
            .padding(8)
        }
        .background(Color.white.opacity(0.92), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}
