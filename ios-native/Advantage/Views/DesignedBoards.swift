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
    /// Empty board tap. On the website that opens the controller.
    var onBackground: () -> Void = {}
    /// Quick Result Win or DQ. The bool is true for DQ.
    var onOutcome: (Corner, Bool) -> Void = { _, _ in }

    var body: some View {
        SkinBoardView(
            skinID: skinID,
            role: "scoreboard",
            text: { field in
                switch field.role {
                case "blue.name": return blue.name
                case "blue.gym": return blue.gym
                case "blue.points": return "\(blue.points)"
                case "blue.advantages": return "\(blue.advantages)"
                case "blue.penalties": return "\(blue.penalties)"
                case "white.name": return white.name
                case "white.gym": return white.gym
                case "white.points": return "\(white.points)"
                case "white.advantages": return "\(white.advantages)"
                case "white.penalties": return "\(white.penalties)"
                case "clock": return clock
                case "status": return status
                case "round": return mat
                case "division": return division
                default: return ""
                }
            },
            onTap: { field in
                guard interactive else { return }
                switch field.role {
                case "blue.points": onBump(.a, .points, 1)
                case "blue.advantages": onBump(.a, .advantages, 1)
                case "blue.penalties": onBump(.a, .penalties, 1)
                case "white.points": onBump(.b, .points, 1)
                case "white.advantages": onBump(.b, .advantages, 1)
                case "white.penalties": onBump(.b, .penalties, 1)
                case "blue.name": onName(.a)
                case "white.name": onName(.b)
                case "clock", "status": onClock()
                case "blue.win": onOutcome(.a, false)
                case "white.win": onOutcome(.b, false)
                case "blue.dq": onOutcome(.a, true)
                case "white.dq": onOutcome(.b, true)
                default: onBackground()
                }
            },
            onHold: { field in
                guard interactive else { return }
                switch field.role {
                case "blue.points": onBump(.a, .points, -1)
                case "blue.advantages": onBump(.a, .advantages, -1)
                case "blue.penalties": onBump(.a, .penalties, -1)
                case "white.points": onBump(.b, .points, -1)
                case "white.advantages": onBump(.b, .advantages, -1)
                case "white.penalties": onBump(.b, .penalties, -1)
                default: break
                }
            },
            onBackground: { if interactive { onBackground() } }
        )
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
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
    var showBelt: Bool = true
    var enabled: Bool
    var action: () -> Void

    var body: some View {
        Button(action: { if enabled { action() } }) {
            HStack(spacing: 8) {
                if showBelt { BeltChip(belt: belt) }
                VStack(alignment: .leading, spacing: 0) {
                    Text(name)
                        .font(.custom(fontName ?? BoardCatalog.SiteFace.interExtraBold, size: 30))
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
                    .frame(height: geo.size.height * 0.40)
                clockBand(landscape: landscape)
                    .frame(maxHeight: .infinity)
                lane(.b, white, paint.laneB, paint.laneBInk, landscape: landscape)
                    .frame(height: geo.size.height * 0.40)
            }
            .padding(.horizontal, landscape ? 8 : 10)
            .padding(.vertical, landscape ? 6 : 8)
        }
    }

    private func clockBand(landscape: Bool) -> some View {
        let paused = status == "Paused"
        let size: CGFloat = landscape ? 64 : 84
        return VStack(spacing: 4) {
            Text("OPEN")
                .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 15))
                .italic()
                .tracking(2)
                .foregroundStyle(Color.white.opacity(0.92))
            Button(action: onClock) {
                Text(clock)
                    .font(.custom(BoardCatalog.SiteFace.interBlack, size: size))
                    .foregroundStyle(Color.white)
                    .minimumScaleFactor(0.4)
                    .lineLimit(1)
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Match clock \(clock). \(status)")
            HStack {
                Spacer()
                if paused {
                    Text("PAUSED")
                        .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 16))
                        .tracking(1.6)
                        .foregroundStyle(Color.white)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 6)
                        .background(Color(hex: 0xC41E1E), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .shadow(color: .black.opacity(0.35), radius: 6, y: 3)
                }
            }
            .padding(.trailing, 8)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func lane(_ corner: Corner, _ athlete: BoardAthlete, _ bg: Color, _ ink: Color, landscape: Bool) -> some View {
        let who = NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: ink, fontName: BoardCatalog.SiteFace.interExtraBold, showBelt: false, enabled: interactive) {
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
                .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 12))
                .tracking(1.4)
                .textCase(.uppercase)
                .foregroundStyle(Color.white)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            Text("\(value)")
                .font(.custom(BoardCatalog.SiteFace.interBlack, size: 56))
                .foregroundStyle(Color.white)
                .minimumScaleFactor(0.3)
                .lineLimit(1)
        }
        .padding(.vertical, 8)
        .frame(maxWidth: .infinity)
        .aspectRatio(0.86, contentMode: .fit)
        .background(color, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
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
            VStack(spacing: 4) {
                Text(clock)
                    .font(.custom(BoardCatalog.SiteFace.interBlack, size: 56))
                    .foregroundStyle(Color.white)
                Text("OPEN")
                    .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 12))
                    .italic()
                    .tracking(2)
                    .foregroundStyle(Color.white.opacity(0.8))
                Text("PAUSED")
                    .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 13))
                    .tracking(1.2)
                    .foregroundStyle(Color.white)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 4)
                    .background(Color(hex: 0xC41E1E), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            }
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
                flap(athlete.points, "POINTS", .points, corner, tall: true, card: pointCard(corner))
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                VStack(spacing: 6) {
                    flap(athlete.advantages, "ADV", .advantages, corner, tall: false, card: pointCard(corner).opacity(0.92))
                    flap(athlete.penalties, "PEN", .penalties, corner, tall: false, card: pointCard(corner).opacity(0.85))
                }
                .frame(maxWidth: 120)
            }
            .frame(minHeight: 180, maxHeight: .infinity)
        }
        .padding(8)
        .background(bg.opacity(split ? 1 : 0.25), in: RoundedRectangle(cornerRadius: 6))
    }

    /// Old School is blue and red. Split-Flap is blue and cream.
    private func pointCard(_ corner: Corner) -> Color {
        if split { return corner == .a ? Color(hex: 0x1A68D4) : Color(hex: 0xF4F1EA) }
        return corner == .a ? Color(hex: 0x1A68D4) : Color(hex: 0xE10600)
    }

    private func flap(_ value: Int, _ label: String, _ field: ScoreState.Field, _ corner: Corner, tall: Bool, card: Color) -> some View {
        VStack(spacing: 4) {
            Text(label).font(.caption2.weight(.heavy)).tracking(1).foregroundStyle(Color(hex: 0xF2F2F2))
            FlapDigits(value: value, tall: tall, card: card, lightInk: split && corner == .b, split: split)
                .frame(maxWidth: .infinity)
                .frame(height: tall ? 168 : 64)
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
                        .font(.custom(BoardCatalog.SiteFace.interBlack, size: tall ? 72 : 28))
                        .foregroundStyle(lightInk ? Color(hex: 0x102048) : .white)
                    Rectangle().fill(Color.black.opacity(0.34)).frame(height: 2)
                    FlipRingsView(variant: split ? .splitFlap : .oldSchool)
                        .frame(maxWidth: .infinity)
                        .frame(height: 22)
                        .frame(maxHeight: .infinity, alignment: .top)
                        .allowsHitTesting(false)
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
        VStack(spacing: 8) {
            strip(.a, blue, Color(hex: 0x1B4FD8), .white)
            VStack(spacing: 6) {
                Text("OPEN")
                    .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 13))
                    .italic()
                    .tracking(2)
                    .foregroundStyle(Color.white.opacity(0.8))
                Text(clock)
                    .font(.custom(BoardCatalog.SiteFace.interBlack, size: 64))
                    .foregroundStyle(Color.white)
                    .padding(.horizontal, 22)
                    .padding(.vertical, 6)
                    .background(Color(hex: 0x06101F), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Color(hex: 0x3D7EFF), lineWidth: 3))
                    .shadow(color: Color(hex: 0x3D7EFF).opacity(0.55), radius: 12)
                Text("PAUSED")
                    .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 15))
                    .tracking(1.4)
                    .foregroundStyle(Color.white)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 5)
                    .background(Color(hex: 0xC41E1E), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 8)
            .background(Color(hex: 0x07101C))
            strip(.b, white, Color(hex: 0xF4F1EA), Color(hex: 0x102048))
        }
        .background(Color(hex: 0x07101C))
    }

    private func strip(_ corner: Corner, _ athlete: BoardAthlete, _ bg: Color, _ ink: Color) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: ink, showBelt: false, enabled: interactive) {
                onName(corner)
            }
            equalTiles(athlete, corner)
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(bg)
    }

    private func equalTiles(_ athlete: BoardAthlete, _ corner: Corner) -> some View {
        HStack(spacing: 8) {
            tile(athlete.points, "POINTS", Color(hex: 0x1F8F4E), corner, .points)
            tile(athlete.advantages, "ADV", Color(hex: 0xE39B2B), corner, .advantages)
            tile(athlete.penalties, "PEN", Color(hex: 0xC8102E), corner, .penalties)
        }
    }

    private func tile(_ value: Int, _ label: String, _ color: Color, _ corner: Corner, _ field: ScoreState.Field) -> some View {
        VStack(spacing: 2) {
            Text(label).font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 11)).tracking(1).foregroundStyle(.white)
            Text("\(value)").font(.custom(BoardCatalog.SiteFace.interBlack, size: 44)).foregroundStyle(.white)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 10)
        .background(color, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .holdToAdjust(onTap: { if interactive { onBump(corner, field, 1) } }, onHold: { if interactive { onBump(corner, field, -1) } })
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
        VStack(spacing: 10) {
            lane(.a, blue, Color(hex: 0x1B4FD8), .white)
            VStack(spacing: 6) {
                Text(clock)
                    .font(.custom(BoardCatalog.SiteFace.interBlack, size: 56))
                    .foregroundStyle(Color(hex: 0x102048))
                    .padding(.horizontal, 28)
                    .padding(.vertical, 8)
                    .background(Color.white, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Color(hex: 0x102048), lineWidth: 3))
                Text("PAUSED")
                    .font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 14))
                    .tracking(1.2)
                    .foregroundStyle(Color.white)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 4)
                    .background(Color(hex: 0xC41E1E), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
            }
            .frame(maxWidth: .infinity)
            lane(.b, white, Color(hex: 0xFFFCF6), Color(hex: 0x14161C))
        }
        .padding(10)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(hex: 0xF3EFE4))
    }

    private func lane(_ corner: Corner, _ athlete: BoardAthlete, _ bg: Color, _ ink: Color) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym, ink: ink, showBelt: false, enabled: interactive) { onName(corner) }
            HStack(spacing: 8) {
                dayTile(athlete.points, "POINTS", Color(hex: 0x146C2E), corner, .points)
                dayTile(athlete.advantages, "ADV", Color(hex: 0xC2410C), corner, .advantages)
                dayTile(athlete.penalties, "PEN", Color(hex: 0x9F1239), corner, .penalties)
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(bg, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(Color(hex: 0x14161C), lineWidth: 2))
    }

    private func dayTile(_ value: Int, _ label: String, _ color: Color, _ corner: Corner, _ field: ScoreState.Field) -> some View {
        VStack(spacing: 2) {
            Text(label).font(.custom(BoardCatalog.SiteFace.interExtraBold, size: 11)).tracking(1).foregroundStyle(.white)
            Text("\(value)").font(.custom(BoardCatalog.SiteFace.interBlack, size: 40)).foregroundStyle(.white)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .background(color, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .holdToAdjust(onTap: { if interactive { onBump(corner, field, 1) } }, onHold: { if interactive { onBump(corner, field, -1) } })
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
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                Image("AdvantageMark").resizable().scaledToFit().frame(width: 36, height: 36)
                Text("Advantage")
                    .font(face(22))
                    .foregroundStyle(paint.ink)
                    .lineLimit(1)
                Spacer(minLength: 4)
                Circle()
                    .fill(paint.accent)
                    .frame(width: 44, height: 44)
                    .overlay(Text(crestMark).font(face(16)).foregroundStyle(paint.bg))
                Spacer(minLength: 4)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(mat.isEmpty ? "Round 1" : mat).font(face(16)).foregroundStyle(paint.ink).lineLimit(1)
                    Text(division.isEmpty ? "OPEN" : division)
                        .font(.caption.weight(.bold))
                        .tracking(1)
                        .foregroundStyle(paint.bg)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(paint.accent, in: Capsule())
                        .lineLimit(1)
                }
            }
            posterRow(.a, blue, sideWord(.a))
            clockPlate
            posterRow(.b, white, sideWord(.b))
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background { posterGround }
    }

    @ViewBuilder private var posterGround: some View {
        switch skinID {
        case "heavy-metal":
            ZStack {
                LinearGradient(colors: [Color(hex: 0x2A0A04), Color(hex: 0x070403)], startPoint: .top, endPoint: .bottom)
                VStack {
                    flame
                    Spacer()
                    flame
                }
            }
        case "kids-sticker":
            ZStack {
                Color(hex: 0xB9E2FF)
                Canvas { context, size in
                    for row in 0..<14 {
                        for col in 0..<8 {
                            let x = CGFloat(col) * 52 + (row % 2 == 0 ? 0 : 26)
                            let y = CGFloat(row) * 48
                            let dot = Path(ellipseIn: CGRect(x: x, y: y, width: 16, height: 16))
                            context.fill(dot, with: .color(Color.white.opacity(0.85)))
                        }
                    }
                }
            }
        case "brasil":
            ZStack {
                LinearGradient(colors: [Color(hex: 0x003399), Color(hex: 0x001A4D)], startPoint: .top, endPoint: .bottom)
                Canvas { context, size in
                    for i in 0..<18 {
                        let x = CGFloat((i * 47) % Int(size.width))
                        let y = CGFloat((i * 83) % Int(max(size.height, 1)))
                        let star = Path(ellipseIn: CGRect(x: x, y: y, width: 6, height: 6))
                        context.fill(star, with: .color(Color.white.opacity(0.7)))
                    }
                }
            }
        case "woodblock":
            ZStack {
                if let name = BoardCatalog.wallpaper(skinID) {
                    Image(name).resizable().scaledToFill()
                }
                Color(hex: 0x1A120C).opacity(0.25)
            }
        case "arcade-fighter":
            LinearGradient(colors: [Color(hex: 0x2A0A4A), Color(hex: 0x07060C), Color(hex: 0x041018)], startPoint: .top, endPoint: .bottom)
        default:
            paint.bg
        }
    }

    private var flame: some View {
        LinearGradient(colors: [Color(hex: 0xFF3B30), Color(hex: 0xFF8A22), Color(hex: 0xFFC53A), Color(hex: 0xFF3B30)], startPoint: .leading, endPoint: .trailing)
            .frame(height: 28)
            .mask(
                Canvas { context, size in
                    var path = Path()
                    path.move(to: .zero)
                    let step = size.width / 12
                    for i in 0...12 {
                        let x = CGFloat(i) * step
                        let y = i % 2 == 0 ? size.height : size.height * 0.15
                        path.addLine(to: CGPoint(x: x, y: y))
                    }
                    path.addLine(to: CGPoint(x: size.width, y: 0))
                    path.closeSubpath()
                    context.fill(path, with: .color(.white))
                }
            )
    }

    private var crestMark: String {
        switch skinID {
        case "heavy-metal": return "HM"
        case "brasil": return "BR"
        case "arcade-fighter": return "VS"
        case "kids-sticker": return "★"
        case "woodblock": return "木"
        default: return "A"
        }
    }

    private func sideWord(_ corner: Corner) -> String {
        if skinID == "arcade-fighter" { return corner == .a ? "1P" : "2P" }
        return corner == .a ? "BLUE" : "WHITE"
    }

    private var clockPlate: some View {
        VStack(spacing: 0) {
            Text(clockOver ? "FINAL" : (status.isEmpty ? "OPEN" : status.uppercased()))
                .font(.caption.weight(.heavy))
                .tracking(1.4)
                .foregroundStyle(paint.accent)
            Text(clock)
                .font(face(52))
                .foregroundStyle(clockOver ? paint.penalty : paint.digit)
                .minimumScaleFactor(0.4)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .background(paint.field, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(paint.accent, lineWidth: 3))
    }

    private func posterRow(_ corner: Corner, _ athlete: BoardAthlete, _ side: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                Text(side)
                    .font(face(13))
                    .foregroundStyle(paint.bg)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(paint.accent, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                NameButton(name: athlete.name, belt: athlete.belt, gym: athlete.gym,
                           ink: corner == .a ? paint.laneAInk : paint.laneBInk,
                           fontName: BoardCatalog.wordFace(skinID), showBelt: false, enabled: interactive) {
                    onName(corner)
                }
            }
            HStack(alignment: .bottom, spacing: 6) {
                posterTile(athlete.points, "POINTS", 0, corner, .points)
                posterTile(athlete.advantages, "ADVANTAGES", 1, corner, .advantages)
                posterTile(athlete.penalties, "PENALTIES", 2, corner, .penalties)
            }
            .frame(maxHeight: .infinity)
        }
        .padding(8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background((corner == .a ? paint.laneA : paint.laneB).opacity(0.94), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func posterTile(_ value: Int, _ label: String, _ index: Int, _ corner: Corner, _ field: ScoreState.Field) -> some View {
        let spec = tileSpec(index)
        return VStack(spacing: 2) {
            Text(label)
                .font(face(11))
                .tracking(0.6)
                .foregroundStyle(spec.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
            Text("\(value)")
                .font(face(48))
                .foregroundStyle(spec.ink)
                .shadow(color: spec.glow, radius: skinID == "heavy-metal" ? 8 : 0)
                .minimumScaleFactor(0.3)
                .lineLimit(1)
        }
        .padding(.vertical, 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(spec.fill, in: RoundedRectangle(cornerRadius: skinID == "kids-sticker" ? 18 : 10, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: skinID == "kids-sticker" ? 18 : 10, style: .continuous).stroke(spec.stroke, lineWidth: skinID == "kids-sticker" ? 3 : 0))
        .holdToAdjust(onTap: { if interactive { onBump(corner, field, 1) } }, onHold: { if interactive { onBump(corner, field, -1) } })
        .accessibilityLabel("\(label) \(value)")
    }

    private func tileSpec(_ index: Int) -> (fill: Color, ink: Color, glow: Color, stroke: Color) {
        switch skinID {
        case "brasil":
            let fills = [Color.white, Color(hex: 0x004EBA), Color(hex: 0xC8102E)]
            let inks = [Color(hex: 0x002776), Color.white, Color.white]
            return (fills[index], inks[index], .clear, .clear)
        case "heavy-metal":
            let glows = [Color(hex: 0xFFC53A), Color(hex: 0x6FD6FF), Color(hex: 0xFF3B30)]
            return (Color.black.opacity(0.55), .white, glows[index], glows[index].opacity(0.8))
        case "kids-sticker":
            let fills = [Color(hex: 0x3CB85A), Color(hex: 0xFF8A1E), Color(hex: 0xFF5C86)]
            return (fills[index], .white, .clear, .black)
        case "arcade-fighter":
            let fills = [Color(hex: 0xFFD23F), Color(hex: 0x35E0FF), Color(hex: 0xFF6B78)]
            return (fills[index], Color(hex: 0x140818), .clear, .clear)
        default:
            let fills = [paint.points, paint.advantage, paint.penalty]
            return (fills[index], .white, .clear, .clear)
        }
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
