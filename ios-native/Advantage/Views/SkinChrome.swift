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
                #if DEBUG
                // Debug-only screenshot hook: -openSkins opens the skins grid on launch.
                .onAppear {
                    let args = ProcessInfo.processInfo.arguments
                    if args.contains("-openSkins") { open = true }
                    if role == .timer && args.contains("-openTimerSkins") { open = true }
                }
                #endif
        }
    }

    /// One current thumbnail and the Skins label. The website picker is this button plus the grid, not a fanned stack.
    private var fan: some View {
        HStack(spacing: 8) {
            thumb(selection, size: 54)
            Text("Skins")
                .font(.subheadline.weight(.bold))
                .foregroundStyle(Theme.ink)
        }
        .padding(.horizontal, 8)
        .padding(.vertical, 6)
        .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Color.white.opacity(0.16), lineWidth: 1))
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
                .overlay { thumbMark(id) }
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
                .overlay { thumbMark(id) }
                .clipShape(shape)
        }
    }

    @ViewBuilder private func thumbMark(_ id: String) -> some View {
        if id == "classic" || id == "themed" || id == "OLD_SCHOOL" {
            Text("05:00")
                .font(.custom(BoardCatalog.SiteFace.interBlack, size: 18))
                .foregroundStyle(id == "OLD_SCHOOL" ? Color(hex: 0xEF3D2C) : .white)
        }
    }

    /// Phone 3, iPad 4, wide iPad 5. Same breakpoints as the website picker.
    private func columnCount(_ width: CGFloat) -> Int {
        if width >= 1100 { return 5 }
        if width >= 720 || horizontalSizeClass == .regular { return 4 }
        return 3
    }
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

/// Penalty-man Back mark. One tap goes back exactly one page. The centre logo is Home.
struct PenaltyBackButton: View {
    @EnvironmentObject var router: Router

    var body: some View {
        Button { router.back() } label: {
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
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Back")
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
