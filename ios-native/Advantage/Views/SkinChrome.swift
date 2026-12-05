import SwiftUI

/// The fanned Skins button and the Advantage skins grid.
/// Hidden until Advantage is unlocked. Scoreboard and timer each pass their own list.
struct SkinTray: View {
    var ids: [String]
    var role: SkinRole
    @Binding var selection: String
    var unlocked: Bool
    @State private var open = false
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass

    var body: some View {
        if unlocked {
            Button { open = true } label: { fan }
                .buttonStyle(.plain)
                .accessibilityLabel("Skins")
                .accessibilityHint("Opens Advantage skins. Current skin \(SkinCatalog.label(selection))")
                .sheet(isPresented: $open) { gridSheet }
        }
    }

    private var fan: some View {
        let faces = SkinCatalog.stackFaces(in: ids, selected: selection)
        return VStack(spacing: 4) {
            ZStack {
                ForEach(Array(faces.enumerated()), id: \.offset) { index, id in
                    let depth = faces.count - 1 - index
                    thumb(id, size: 54)
                        .rotationEffect(.degrees(depth == 0 ? 0 : (depth == 1 ? -10 : 8)))
                        .offset(x: CGFloat(depth) * -10, y: CGFloat(depth) * 3)
                        .zIndex(Double(index))
                }
            }
            .frame(width: 78, height: 62)
            Text("Skins")
                .font(.subheadline.weight(.bold))
                .foregroundStyle(Theme.ink)
        }
        .frame(minWidth: Theme.minTap, minHeight: Theme.minTap)
    }

    private var gridSheet: some View {
        NavigationStack {
            GeometryReader { geo in
                let columns = columnCount(geo.size.width)
                ScrollView {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("ADVANTAGE SKINS")
                            .font(.caption.weight(.heavy))
                            .tracking(0.6)
                            .foregroundStyle(Color(hex: 0xF7F4EE).opacity(0.72))
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: columns), spacing: 12) {
                            ForEach(ids, id: \.self) { id in
                                Button {
                                    selection = id
                                } label: {
                                    tile(id)
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel(SkinCatalog.label(id))
                                .accessibilityAddTraits(selection == id ? .isSelected : [])
                            }
                        }
                    }
                    .padding(12)
                }
                .scrollIndicators(.visible)
            }
            .background(Color(hex: 0x0E1624))
            .navigationTitle("Advantage skins")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { open = false }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
    }

    private func tile(_ id: String) -> some View {
        let on = selection == id
        return VStack(spacing: 6) {
            thumb(id, size: nil)
                .aspectRatio(16 / 10, contentMode: .fit)
                .overlay(
                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                        .stroke(on ? Theme.logoBlue : Color.white.opacity(0.18), lineWidth: on ? 3 : 1)
                )
            Text(SkinCatalog.label(id))
                .font(.caption.weight(.bold))
                .foregroundStyle(Color(hex: 0xF7F4EE))
                .multilineTextAlignment(.center)
                .lineLimit(2)
                .minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, minHeight: 32, alignment: .top)
        }
    }

    @ViewBuilder private func thumb(_ id: String, size: CGFloat?) -> some View {
        let name = SkinCatalog.thumbAsset(id, role: role)
        let shape = RoundedRectangle(cornerRadius: 8, style: .continuous)
        if let size {
            Image(name)
                .resizable()
                .scaledToFill()
                .frame(width: size, height: size * 0.72)
                .background(SkinCatalog.paint(id).field)
                .clipShape(shape)
        } else {
            Color.clear
                .aspectRatio(16.0 / 10.0, contentMode: .fit)
                .overlay {
                    Image(name)
                        .resizable()
                        .scaledToFill()
                }
                .background(SkinCatalog.paint(id).field)
                .clipShape(shape)
        }
    }

    /// Phone 3, iPad 4, wide iPad 5. Same breakpoints as the website picker.
    private func columnCount(_ width: CGFloat) -> Int {
        if width >= 1100 { return 5 }
        if width >= 720 || horizontalSizeClass == .regular { return 4 }
        return 3
    }
}

/// Round-timer clock painted in the selected skin.
struct SkinnedTimerFace: View {
    var paint: SkinPaint
    var title: String
    var time: String
    var detail: String
    var progress: Double
    var color: Color
    var wide: Bool
    var urgent: Bool

    var body: some View {
        VStack(spacing: 8) {
            Text(title)
                .font((wide ? Font.largeTitle : Font.title).weight(.heavy))
                .foregroundStyle(color)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            face
            if paint.digits == .led || paint.digits == .tatami || paint.digits == .flip || paint.digits == .splitFlap {
                bar
            }
        }
        .padding(wide ? 24 : 18)
        .frame(maxWidth: .infinity, maxHeight: wide ? .infinity : nil)
        .background(background)
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous).stroke(edge, lineWidth: 1))
        .themeShadow(Theme.Glow.card)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var face: some View {
        switch paint.digits {
        case .led: led
        case .flip, .splitFlap: flap
        default: ring
        }
    }

    private var ring: some View {
        ZStack {
            Circle().stroke(paint.track, lineWidth: wide ? Theme.Size.ringWidthWide : Theme.Size.ringWidth)
            Circle()
                .trim(from: 0, to: progress)
                .stroke(color, style: StrokeStyle(lineWidth: wide ? Theme.Size.ringWidthWide : Theme.Size.ringWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
            digits
        }
        .frame(maxWidth: wide ? .infinity : 340)
        .aspectRatio(1, contentMode: .fit)
    }

    private var led: some View {
        digits
            .padding(.vertical, 8)
            .padding(.horizontal, 18)
            .frame(maxWidth: .infinity)
            .background(Color(hex: 0x050608), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Color(hex: 0x262C38), lineWidth: 4))
            .shadow(color: color.opacity(urgent ? 0.9 : 0.45), radius: urgent ? 18 : 8)
            .opacity(urgent ? 0.82 : 1)
    }

    private var flap: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 12, style: .continuous).fill(paint.field)
            VStack(spacing: 0) {
                Color.black.opacity(0.28).frame(height: 1)
            }
            digits
        }
        .frame(maxWidth: .infinity, minHeight: wide ? 180 : 120)
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(paint.accent.opacity(0.45), lineWidth: 2))
    }

    private var digits: some View {
        VStack(spacing: 4) {
            Text(time)
                .font(Theme.Font.digits(wide ? Theme.Size.timerClockWide : Theme.Size.timerClock))
                .foregroundStyle(color)
                .shadow(color: color.opacity(paint.digits == .led ? 0.85 : 0.25), radius: paint.digits == .led ? 10 : 0)
                .minimumScaleFactor(0.3)
                .lineLimit(1)
            Text(detail)
                .font(.footnote.weight(.semibold))
                .foregroundStyle(paint.muted)
                .multilineTextAlignment(.center)
        }
        .padding(20)
    }

    private var bar: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(paint.track)
                Capsule().fill(color).frame(width: max(0, g.size.width * progress))
            }
        }
        .frame(height: 10)
        .accessibilityHidden(true)
    }

    private var background: some View {
        RoundedRectangle(cornerRadius: Theme.Radius.card, style: .continuous)
            .fill(paint.bg)
    }

    private var edge: Color { paint.light ? Color.black.opacity(0.18) : Color.white.opacity(0.16) }
}

/// Full-screen skin fill behind a TV board.
struct SkinFill: View {
    var paint: SkinPaint
    var body: some View {
        ZStack {
            paint.bg
            if paint.digits == .tatami || paint.id == "advantage" || paint.id == "MOCK_TOURNAMENT" {
                MatBackground().opacity(paint.id == "advantage" || paint.id == "WORK_REST_TATAMI" ? 1 : 0.35)
            }
            RadialGradient(colors: [paint.accent.opacity(0.22), .clear], center: .top, startRadius: 0, endRadius: 700)
        }
        .ignoresSafeArea()
    }
}

/// Penalty-man Back mark. Tap goes back. Hold goes Home, same as the website.
struct PenaltyBackButton: View {
    @EnvironmentObject var router: Router
    @State private var heldHome = false

    var body: some View {
        VStack(spacing: 0) {
            Image("PenaltyBack")
                .resizable()
                .scaledToFit()
                .frame(width: 36, height: 36)
                .accessibilityHidden(true)
            Text("Back")
                .font(.system(size: 11, weight: .heavy))
                .foregroundStyle(Theme.ink)
        }
        .frame(minWidth: Theme.minTap, minHeight: Theme.minTap)
        .contentShape(Rectangle())
        .onTapGesture {
            if heldHome {
                heldHome = false
                return
            }
            router.back()
        }
        .onLongPressGesture(minimumDuration: 0.48, maximumDistance: 12) {
            heldHome = true
            router.goHome()
        }
        .accessibilityLabel("Back")
        .accessibilityHint("Hold for Home")
    }
}

/// White pill under the timer options, matching the website's Reset session button.
struct ResetSessionButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.headline.weight(.bold))
            .foregroundStyle(Color(hex: 0x14161C))
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(Color.white, in: Capsule())
            .opacity(configuration.isPressed ? 0.82 : 1)
    }
}
