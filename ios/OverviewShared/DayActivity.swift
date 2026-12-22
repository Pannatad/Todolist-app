import ActivityKit
import Foundation

struct DayActivity: ActivityAttributes {
    let owner: String
    let day: Date

    struct ContentState: Codable, Hashable {
        let events: [Overview.Event]
        let priority: String?
        let token: String?
        let done: Bool
        let midnight: Date
        var hasMore: Bool?

        init(day: Overview.Day, now: Date) {
            midnight = Calendar.current.dateInterval(of: .day, for: now)!.end
            // An overlapping event that finishes before the headline never becomes next.
            var queue: [Overview.Event] = []
            var cursor = now
            for item in day.events where item.end > cursor {
                guard cursor < midnight, cursor < now + 8 * 3600 else { break }
                if queue.count == 16 { hasMore = true; break }
                queue.append(.init(title: Self.short(item.title), start: item.start, end: item.end))
                cursor = item.end
            }
            events = queue
            priority = day.priority.map(Self.short)
            token = day.priorityToken
            done = day.prioritiesDone == true
        }

        // Keep serialized titles (including escapes) within ActivityKit’s 4 KB budget.
        private static func short(_ text: String) -> String {
            if text.utf8.count <= 116, let size = try? JSONEncoder().encode(text).count, size <= 116 { return text }
            var result = ""
            for character in text {
                let candidate = result + String(character)
                guard candidate.utf8.count <= 116,
                      (try? JSONEncoder().encode(candidate).count) ?? 120 <= 116 else { return result + "…" }
                result = candidate
            }
            return result
        }

        var expiry: Date { midnight }
    }
}
