import SwiftUI
import UIKit

/// DQ walk-off. The website file is VP9 with alpha (`ALPHA_MODE` 1). This builder cannot
/// encode Apple HEVC-with-alpha, and H.264 cannot keep that alpha, so the phone plays the
/// original transparent frames. Reduced motion uses the still, as `DqDisappointedPopup` does.
enum DqWalkoff {
    static let frameCount = 186
    static let framesPerSecond: Double = 24
    static let stillSeconds: TimeInterval = 2.4
    static let safetySeconds: TimeInterval = 12

    static func shouldPlay(easterEggs: Bool, method: WinMethod) -> Bool {
        easterEggs && method == .disqualification
    }

    static func frameIndex(elapsed: TimeInterval) -> Int {
        let index = Int(elapsed * framesPerSecond) + 1
        return min(frameCount, max(1, index))
    }

    static func frameURL(_ index: Int) -> URL? {
        let name = String(format: "f%03d", index)
        if let nested = Bundle.main.url(forResource: name, withExtension: "webp", subdirectory: "Media/dq-walkoff") {
            return nested
        }
        return Bundle.main.url(forResource: name, withExtension: "webp")
    }
}

struct DqWalkoffView: View {
    var side: Corner
    var onFinished: () -> Void
    @State private var started = Date()
    @State private var image: UIImage?
    @State private var closed = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / DqWalkoff.framesPerSecond, paused: reduceMotion)) { context in
            let index = DqWalkoff.frameIndex(elapsed: context.date.timeIntervalSince(started))
            ZStack(alignment: side == .a ? .bottomLeading : .bottomTrailing) {
                Color.clear
                figure
                    .frame(width: 180, height: 256)
                    .padding(8)
            }
            .onChange(of: index) { _, new in
                show(new)
                if new >= DqWalkoff.frameCount { finish() }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("DQ reaction")
        .onAppear {
            started = Date()
            if reduceMotion {
                DispatchQueue.main.asyncAfter(deadline: .now() + DqWalkoff.stillSeconds) { finish() }
            } else {
                show(1)
                DispatchQueue.main.asyncAfter(deadline: .now() + DqWalkoff.safetySeconds) { finish() }
            }
        }
    }

    @ViewBuilder private var figure: some View {
        if reduceMotion {
            Image("DqDisappointed").resizable().scaledToFit()
        } else if let image {
            Image(uiImage: image).resizable().scaledToFit()
        }
    }

    private func show(_ index: Int) {
        guard let url = DqWalkoff.frameURL(index), let data = try? Data(contentsOf: url) else { return }
        image = UIImage(data: data)
    }

    private func finish() {
        guard !closed else { return }
        closed = true
        onFinished()
    }
}
