import AudioToolbox
import UIKit

/// Sounds and haptics. System sounds only, so nothing is downloaded and nothing needs a licence.
@MainActor
enum Cues {
    static func tap() {
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    static func start() {
        AudioServicesPlaySystemSound(1304)
        UINotificationFeedbackGenerator().notificationOccurred(.success)
    }

    static func warning() {
        AudioServicesPlaySystemSound(1057)
        UINotificationFeedbackGenerator().notificationOccurred(.warning)
    }

    static func end() {
        AudioServicesPlaySystemSound(1005)
        AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
        UINotificationFeedbackGenerator().notificationOccurred(.error)
    }
}

/// Keeps the screen on while a clock runs.
@MainActor
enum ScreenAwake {
    static func set(_ on: Bool) { UIApplication.shared.isIdleTimerDisabled = on }
}
