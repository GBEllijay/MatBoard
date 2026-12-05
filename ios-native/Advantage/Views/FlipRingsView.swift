import SwiftUI

/// Gunmetal hinge from `FlipRings` in `src/components/ScoreBox.tsx`.
/// Coordinates are the SVG viewBox `0 0 100 32`.
struct FlipRingsView: View {
    var variant: FlipRingVariant = .oldSchool

    var body: some View {
        Canvas { context, size in
            let sx = size.width / 100
            let sy = size.height / 32
            func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x * sx, y: y * sy) }
            func rect(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat) -> Path {
                Path(CGRect(x: x * sx, y: y * sy, width: w * sx, height: h * sy))
            }
            if variant == .splitFlap {
                context.fill(rect(2, 10.2, 96, 3.6), with: .color(Color(hex: 0x1E2530)))
                context.fill(rect(2, 10.2, 96, 0.8), with: .color(Color(hex: 0x3A4556)))
                for cx in [10.0, 90.0] {
                    var dot = Path()
                    dot.addEllipse(in: CGRect(x: (cx - 1.15) * sx, y: (12 - 1.15) * sy, width: 2.3 * sx, height: 2.3 * sy))
                    context.fill(dot, with: .color(Color(hex: 0x4B5769)))
                }
                return
            }

            let rings = [27.0, 73.0]
            let rx = 8.4
            let ry = 8.6
            let cy = 11.4
            let cardLine = 13.8
            let railY = 5.4
            let railH = 4.6
            let holeY = 20.2
            let holeR = 3.8

            for cx in rings {
                var rim = Path()
                rim.addEllipse(in: CGRect(x: (cx - holeR - 1.5) * sx, y: (holeY - holeR - 1.5) * sy, width: (holeR + 1.5) * 2 * sx, height: (holeR + 1.5) * 2 * sy))
                context.fill(rim, with: .linearGradient(
                    Gradient(colors: [Color(hex: 0x5A6370), Color(hex: 0x2C323B), Color(hex: 0x121519)]),
                    startPoint: p(cx - 4, holeY - 4), endPoint: p(cx + 4, holeY + 4)
                ))
                context.stroke(rim, with: .color(Color(hex: 0x0A0C0F)), lineWidth: 0.45 * sx)
                var hole = Path()
                hole.addEllipse(in: CGRect(x: (cx - holeR) * sx, y: (holeY - holeR) * sy, width: holeR * 2 * sx, height: holeR * 2 * sy))
                context.fill(hole, with: .color(Color(hex: 0x060709)))
            }

            var clip = Path()
            clip.addRect(CGRect(x: -8 * sx, y: 0, width: 116 * sx, height: (cardLine + 0.15) * sy))
            for cx in rings {
                clip.addRect(CGRect(x: (cx - rx - 2.4) * sx, y: cardLine * sy, width: (rx + 2.8) * sx, height: (holeY + holeR - cardLine) * sy))
                clip.addEllipse(in: CGRect(x: (cx - (holeR - 0.1)) * sx, y: (holeY - (holeR - 0.1)) * sy, width: (holeR - 0.1) * 2 * sx, height: (holeR - 0.1) * 2 * sy))
            }
            context.drawLayer { layer in
                layer.clip(to: clip)
                for cx in rings {
                    var wire = Path()
                    wire.addEllipse(in: CGRect(x: (cx - rx) * sx, y: (cy - ry) * sy, width: rx * 2 * sx, height: ry * 2 * sy))
                    layer.stroke(wire, with: .linearGradient(
                        Gradient(stops: [
                            .init(color: Color(hex: 0x697381), location: 0),
                            .init(color: Color(hex: 0x3C434D), location: 0.4),
                            .init(color: Color(hex: 0x1B1F25), location: 0.78),
                            .init(color: Color(hex: 0x48505C), location: 1),
                        ]),
                        startPoint: p(0, 0), endPoint: p(25, 32)
                    ), style: StrokeStyle(lineWidth: 2.8 * sx, lineCap: .butt))
                    var glint = Path()
                    glint.move(to: p(cx - rx * 0.55, cy - ry * 0.78))
                    glint.addQuadCurve(to: p(cx - rx * 0.9, cy + ry * 0.22), control: p(cx - rx * 0.95, cy - ry * 0.2))
                    layer.stroke(glint, with: .color(Color(red: 205/255, green: 218/255, blue: 232/255, opacity: 0.34)), lineWidth: 0.55 * sx)
                }
            }

            context.fill(rect(-6, railY, 112, railH), with: .linearGradient(
                Gradient(colors: [Color(hex: 0x464D58), Color(hex: 0x262B32), Color(hex: 0x121519)]),
                startPoint: p(0, railY), endPoint: p(0, railY + railH)
            ))
            context.fill(rect(-6, railY, 112, 0.8), with: .color(Color.white.opacity(0.25)))
            context.fill(rect(-6, railY + railH - 0.7, 112, 0.7), with: .color(Color(hex: 0x07090B)))
            for cx in [8.0, 92.0] {
                let rivetY = railY + railH / 2
                var rivet = Path()
                rivet.addEllipse(in: CGRect(x: (cx - 1.2) * sx, y: (rivetY - 1.2) * sy, width: 2.4 * sx, height: 2.4 * sy))
                context.fill(rivet, with: .color(Color(hex: 0x4F5866)))
                context.stroke(rivet, with: .color(Color(hex: 0x0C0E12)), lineWidth: 0.4 * sx)
            }
        }
        .aspectRatio(100 / 32, contentMode: .fit)
        .accessibilityHidden(true)
    }
}

enum FlipRingVariant {
    case oldSchool, splitFlap
}
