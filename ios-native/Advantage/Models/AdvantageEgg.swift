import Foundation

/// Website rule from src/lib/advantageWinEgg.ts and decideClockEnd.
/// A recorded points win with the points tied, decided by more advantages.
/// Off unless the Easter egg toggle is on. A submission, a decision, a DQ,
/// a points lead, or tied advantages never plays it.
enum AdvantageEgg {
    static func isAdvantageWin(method: WinMethod, winner: Corner, a: SideScore, b: SideScore) -> Bool {
        guard method == .points || method == .advantage else { return false }
        guard a.points == b.points else { return false }
        let lead = winner == .a ? a.advantages : b.advantages
        let other = winner == .a ? b.advantages : a.advantages
        return lead > other
    }

    /// Kids belt saved as blue. Same check as the website's kids-belt to Blue confirmation.
    static func kidsBeltToBlue(from: Belt, to: Belt) -> Bool {
        from.isKids && to == .blue
    }
}
