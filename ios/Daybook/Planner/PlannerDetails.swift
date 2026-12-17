import Foundation

struct TaskStep: Codable, Equatable, Identifiable {
    var id = UUID().uuidString
    var title = ""
    var completed = false
    var estimatedTime = 0
    var subtasks: [TaskStep] = []

    var minutes: Int {
        subtasks.isEmpty ? max(0, estimatedTime) : subtasks.reduce(0) { $0 + $1.minutes }
    }

    init() {}

    enum CodingKeys: String, CodingKey { case id, title, completed, estimatedTime, subtasks }
    enum Legacy: String, CodingKey { case estimated_time }

    init(from decoder: Decoder) throws {
        let row = try decoder.container(keyedBy: CodingKeys.self)
        let legacy = try decoder.container(keyedBy: Legacy.self)
        if let key = try? row.decode(String.self, forKey: .id) { id = key }
        else if let number = try? row.decode(Int64.self, forKey: .id) { id = String(number) }
        title = try row.decodeIfPresent(String.self, forKey: .title) ?? ""
        completed = try row.decodeIfPresent(Bool.self, forKey: .completed) ?? false
        estimatedTime = (try? row.decode(Int.self, forKey: .estimatedTime))
            ?? (try? legacy.decode(Int.self, forKey: .estimated_time)) ?? 0
        subtasks = try row.decodeIfPresent([Self].self, forKey: .subtasks) ?? []
    }
}

struct FocusSession: Codable, Equatable {
    let minutes: Int
    let endedAt: String
}

extension PlannerEntry {
    var steps: [TaskStep] {
        get { subtasks ?? [] }
        set { subtasks = newValue }
    }

    var minutes: Int {
        let total = steps.reduce(0) { $0 + $1.minutes }
        return total > 0 ? total : estimate ?? 0
    }

    var duration: Int { max(1, Int((end.timeIntervalSince(start) / 60).rounded())) }
    var dateKey: String { CloudDate.dayKey(start, timeZone: .current) }
    var weekdayKey: String { "weekday-\(Calendar.current.component(.weekday, from: start) - 1)" }
    var clock: String {
        let calendar = Calendar.current
        return String(format: "%02d:%02d", calendar.component(.hour, from: start), calendar.component(.minute, from: start))
    }
}

extension Date {
    func shifted(days: Int) -> Date {
        Calendar.current.date(byAdding: .day, value: days, to: self) ?? self
    }

    var plannerWeek: [Date] {
        let calendar = Calendar.current
        let monday = calendar.startOfDay(for: self).shifted(days: -((calendar.component(.weekday, from: self) + 5) % 7))
        return (0..<7).map { monday.shifted(days: $0) }
    }

    func at(_ clock: String) -> Date? {
        let parts = clock.split(separator: ":").compactMap { Int($0) }
        guard parts.count >= 2, (0...23).contains(parts[0]), (0...59).contains(parts[1]) else { return nil }
        return Calendar.current.date(bySettingHour: parts[0], minute: parts[1], second: 0, of: self)
    }
}
