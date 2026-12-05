import SwiftUI
import UIKit

/// The website board: one exported PNG, with the live words placed on the measured rects.
/// Score pads use the 480ms hold. The round timer uses the 3 second hold.
struct SkinBoardView: View {
    var skinID: String
    var role: String
    var phase: String? = nil
    var digits: SkinDigitStyle = .text
    var digitColor: Color = .white
    var text: (SkinField) -> String
    var onTap: (SkinField) -> Void
    var onHold: (SkinField) -> Void = { _ in }
    var onBackground: () -> Void = {}

    enum SkinDigitStyle { case text, led, flip }

    var body: some View {
        GeometryReader { geo in
            let orientation = geo.size.width > geo.size.height ? "landscape" : "portrait"
            let idiom = UIDevice.current.userInterfaceIdiom == .pad ? "pad" : "phone"
            let size = SkinExport.sizeClass(idiom: idiom, view: geo.size)
            let layout = SkinExport.layout(id: skinID, role: role, size: size.id, orientation: orientation, phase: phase)
            ZStack {
                if let layout {
                    board(layout, in: geo.size)
                } else {
                    Color.black
                    Text(skinID)
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.white)
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
    }

    private func board(_ layout: SkinLayout, in size: CGSize) -> some View {
        let boardW = max(layout.viewport.w, 1)
        let boardH = max(layout.viewport.h, 1)
        let scale = max(size.width / boardW, size.height / boardH)
        let originX = (size.width - boardW * scale) / 2
        let originY = (size.height - boardH * scale) / 2
        return ZStack(alignment: .topLeading) {
            Image(layout.background)
                .resizable()
                .frame(width: boardW * scale, height: boardH * scale)
                .position(x: size.width / 2, y: size.height / 2)
                .contentShape(Rectangle())
                .onTapGesture(perform: onBackground)
            ForEach(Array(SkinExport.fields(layout).enumerated()), id: \.offset) { _, field in
                fieldView(field, scale: scale)
                    .frame(width: field.w * scale, height: field.h * scale, alignment: alignment(field))
                    .position(
                        x: originX + (field.x + field.w / 2) * scale,
                        y: originY + (field.y + field.h / 2) * scale
                    )
            }
        }
    }

    @ViewBuilder private func fieldView(_ field: SkinField, scale: CGFloat) -> some View {
        let value = text(field)
        let size = max(8, CGFloat(field.fontSize) * scale)
        let ink = SkinExport.cssColor(field.color)
        let label = Group {
            if field.role == "clock", digits == .led {
                HStack(spacing: size * 0.04) {
                    ForEach(Array(value.enumerated()), id: \.offset) { _, ch in
                        if ch == ":" {
                            Text(":").font(.custom(BoardCatalog.SiteFace.interBlack, size: size * 0.8)).foregroundStyle(digitColor)
                        } else {
                            LedDigit(character: ch, color: digitColor).frame(width: size * 0.55, height: size)
                        }
                    }
                }
            } else if field.role == "clock", digits == .flip {
                HStack(spacing: 2) {
                    ForEach(Array(value.enumerated()), id: \.offset) { _, ch in
                        if ch == ":" {
                            Text(":").font(.custom(BoardCatalog.SiteFace.interBlack, size: size * 0.7)).foregroundStyle(.white)
                        } else {
                            FlipDigitCard(character: ch, rest: false).frame(width: size * 0.7, height: size)
                        }
                    }
                }
            } else {
                Text(value)
                    .font(font(field, size: size))
                    .foregroundStyle(ink)
                    .tracking(SkinExport.tracking(field.letterSpacing, scale: scale))
                    .multilineTextAlignment(textAlignment(field))
                    .lineLimit(1)
                    .minimumScaleFactor(0.4)
                    .shadow(color: shadowColor(field), radius: shadowRadius(field) * scale)
            }
        }
        label
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: alignment(field))
            .contentShape(Rectangle())
            .modifier(FieldPress(field: field, timer: role == "timer", onTap: { onTap(field) }, onHold: { onHold(field) }))
    }

    private func font(_ field: SkinField, size: CGFloat) -> Font {
        if let name = SkinExport.face(family: field.fontFamily, weight: field.fontWeight) {
            return .custom(name, size: size)
        }
        let weight = Int(field.fontWeight) ?? 400
        return .system(size: size, weight: weight >= 800 ? .black : weight >= 600 ? .bold : .regular)
    }

    private func alignment(_ field: SkinField) -> Alignment {
        switch field.textAlign {
        case "center": return .center
        case "right", "end": return .trailing
        default: return .leading
        }
    }

    private func textAlignment(_ field: SkinField) -> TextAlignment {
        switch field.textAlign {
        case "center": return .center
        case "right", "end": return .trailing
        default: return .leading
        }
    }

    private func shadowColor(_ field: SkinField) -> Color {
        field.textShadow == "none" ? .clear : SkinExport.cssColor(field.textShadow)
    }

    private func shadowRadius(_ field: SkinField) -> CGFloat {
        guard field.textShadow != "none" else { return 0 }
        let numbers = field.textShadow.split { !$0.isNumber && $0 != "." }.compactMap { Double($0) }
        return CGFloat(numbers.last ?? 0)
    }
}

/// Score pads: release before 480ms adds, the hold itself subtracts.
/// Timer clock and phase: release within 500ms is the tap, 3 seconds completes, anything between does nothing.
private struct FieldPress: ViewModifier {
    var field: SkinField
    var timer: Bool
    var onTap: () -> Void
    var onHold: () -> Void

    func body(content: Content) -> some View {
        let score = field.role.hasSuffix(".points") || field.role.hasSuffix(".advantages") || field.role.hasSuffix(".penalties")
        let timed = timer && (field.role == "clock" || field.role == "phase")
        if score {
            content.holdToAdjust(onTap: onTap, onHold: onHold)
        } else if timed {
            content.timedHold(onTap: onTap, onHold: onHold)
        } else {
            content.onTapGesture(perform: onTap)
        }
    }
}
