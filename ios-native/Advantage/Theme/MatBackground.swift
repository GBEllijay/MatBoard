import SwiftUI

/// The tatami mat, drawn in code (no image), re-tinted to the 2036 navy with two soft corner glows.
///
/// Measured from public/home-mat-tatami.png (one 720 x 960 tile): flat navy and
/// steel-blue rectangles on a #0f1c2c seam colour, seams 10 px wide. The site
/// tiles it at min(100vw, 24rem) wide, 4:3 tall, centred, repeating.
struct MatBackground: View {
    static let fill = Theme.Mat.fill
    static let seam = Theme.Mat.seam

    /// A rectangle in tile pixels (720 x 960), inclusive bounds.
    struct Panel {
        let x0: CGFloat, y0: CGFloat, x1: CGFloat, y1: CGFloat
        let color: Color
    }

    static let tileW: CGFloat = 720
    static let tileH: CGFloat = 960
    static let steel = Theme.Mat.steel
    static let steel2 = Theme.Mat.steel2
    static let navy = Theme.Mat.navy
    static let navy2 = Theme.Mat.navy2

    static let panels: [Panel] = [
        Panel(x0: 5, y0: 5, x1: 234, y1: 474, color: steel),
        Panel(x0: 245, y0: 5, x1: 474, y1: 474, color: navy),
        Panel(x0: 485, y0: 0, x1: 714, y1: 234, color: navy2),
        Panel(x0: 485, y0: 245, x1: 714, y1: 714, color: steel2),
        Panel(x0: 5, y0: 485, x1: 474, y1: 714, color: navy2),
        Panel(x0: 5, y0: 725, x1: 474, y1: 954, color: steel2),
        Panel(x0: 485, y0: 725, x1: 714, y1: 959, color: navy2),
    ]

    var body: some View {
        Canvas { context, size in
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(Self.fill))
            // --mat-tile: min(100vw, 24rem); height is 4/3 of the width.
            let w = min(size.width, 384)
            let h = w * 4 / 3
            let scale = w / Self.tileW
            // background-position: center.
            let originX = (size.width - w) / 2
            let originY = (size.height - h) / 2
            let startX = originX - ceil(originX / w) * w
            let startY = originY - ceil(originY / h) * h
            var ty = startY
            while ty < size.height {
                var tx = startX
                while tx < size.width {
                    context.fill(Path(CGRect(x: tx, y: ty, width: w, height: h)), with: .color(Self.seam))
                    for p in Self.panels {
                        let rect = CGRect(
                            x: tx + p.x0 * scale,
                            y: ty + p.y0 * scale,
                            width: (p.x1 - p.x0 + 1) * scale,
                            height: (p.y1 - p.y0 + 1) * scale
                        )
                        context.fill(Path(rect), with: .color(p.color))
                    }
                    tx += w
                }
                ty += h
            }
        }
        .overlay {
            // 2036 preview background: cyan glow top-left, blue glow top-right.
            GeometryReader { geo in
                ZStack {
                    RadialGradient(colors: [Theme.Mat.glowCyan, .clear], center: UnitPoint(x: 0, y: -0.1),
                                   startRadius: 0, endRadius: max(geo.size.width, 400) * 0.9)
                    RadialGradient(colors: [Theme.Mat.glowBlue, .clear], center: UnitPoint(x: 1, y: 0),
                                   startRadius: 0, endRadius: max(geo.size.width, 400) * 0.85)
                }
            }
            .allowsHitTesting(false)
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

#Preview {
    MatBackground()
}
