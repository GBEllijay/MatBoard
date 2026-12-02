import SwiftUI

/// Gentle reminder for someone who owns the unlock but whose monthly plan is still set to renew.
/// Apple only lets the person cancel, so the button opens Apple's own manage-subscriptions sheet.
struct CancelMonthlyBanner: View {
    let reminder: CancelReminder
    let monthlyPrice: String
    let onCancel: () -> Void
    let onDismiss: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 8) {
                Label("You own Advantage for good.", systemImage: "checkmark.seal.fill")
                    .font(.headline)
                    .foregroundStyle(Theme.padPoints)
                    .fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                Button(action: onDismiss) {
                    Image(systemName: "xmark")
                        .font(.subheadline.weight(.bold))
                        .foregroundStyle(Theme.muted)
                        .frame(minWidth: Theme.minTap, minHeight: Theme.minTap)
                }
                .accessibilityLabel("Dismiss")
            }
            Text("Cancel your monthly plan so you're not charged \(monthlyPrice) again.")
                .font(.body)
                .foregroundStyle(Theme.ink)
                .fixedSize(horizontal: false, vertical: true)
            if let renewsOn = reminder.renewsOn {
                Text("Next charge: \(renewsOn.formatted(date: .abbreviated, time: .omitted))")
                    .font(.footnote)
                    .foregroundStyle(Theme.muted)
            }
            Button("Cancel monthly plan", action: onCancel)
                .buttonStyle(GhostButtonStyle())
        }
        .advCard()
    }
}
