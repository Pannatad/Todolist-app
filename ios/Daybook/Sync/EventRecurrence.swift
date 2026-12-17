import Foundation

struct EventRecurrence: Codable, Equatable {
    var type: String
    var interval: Int
    var weekdays: [Int]
    var endDate: String?
    var exceptions: [String]
    var overrides: [String: Override]

    struct Override: Codable, Equatable {
        let title: String?
        let notes: String?
        let startTime: String?
        let duration: Int?
        let color: String?
        let category: String?
        let priority: Int?
    }

    private enum CodingKeys: String, CodingKey {
        case type = "recurrence_type"
        case interval = "recurrence_interval"
        case weekdays = "recurrence_days_of_week"
        case endDate = "recurrence_end_date"
        case exceptions = "recurrence_exceptions"
        case overrides = "recurrence_overrides"
    }

    init(type: String) {
        self.type = type
        interval = 1
        weekdays = []
        exceptions = []
        overrides = [:]
    }

    init(from decoder: Decoder) throws {
        let row = try decoder.container(keyedBy: CodingKeys.self)
        type = try row.decodeIfPresent(String.self, forKey: .type) ?? "none"
        interval = max(1, try row.decodeIfPresent(Int.self, forKey: .interval) ?? 1)
        weekdays = try row.decodeIfPresent([Int].self, forKey: .weekdays) ?? []
        endDate = try row.decodeIfPresent(String.self, forKey: .endDate)
        exceptions = try row.decodeIfPresent([String].self, forKey: .exceptions) ?? []
        overrides = try row.decodeIfPresent([String: Override].self, forKey: .overrides) ?? [:]
    }

    func occurrence(of entry: PlannerEntry, on date: Date, calendar currentCalendar: Calendar) -> PlannerEntry? {
        // The web planner uses Gregorian dates and Sunday = 0.
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = currentCalendar.timeZone
        let day = calendar.startOfDay(for: date)
        let originalDay = calendar.startOfDay(for: entry.start)
        let dateKey = CloudDate.dayKey(day, timeZone: calendar.timeZone)
        guard day >= originalDay, endDate.map({ dateKey <= $0 }) ?? true,
              !exceptions.contains(dateKey) else { return nil }

        let weekday = calendar.component(.weekday, from: day) - 1
        guard day == originalDay || matches(day, since: originalDay, weekday: weekday, calendar: calendar) else {
            return nil
        }

        var time = calendar.dateComponents([.hour, .minute, .second, .nanosecond], from: entry.start)
        var occurrence = entry
        var duration = entry.end.timeIntervalSince(entry.start)
        for rule in [overrides["weekday-\(weekday)"], overrides[dateKey]].compactMap({ $0 }) {
            if let category = rule.category { occurrence.category = category }
            if let priority = rule.priority { occurrence.priority = priority }
            if let title = rule.title, !title.isEmpty { occurrence.title = title }
            if let notes = rule.notes, !notes.isEmpty { occurrence.detail = notes }
            if let color = rule.color, !color.isEmpty {
                occurrence.energy = Energy.allCases.first { $0.cloudColor == color.lowercased() } ?? .neutral
            }
            if let minutes = rule.duration { duration = Double(max(1, minutes)) * 60 }
            if let custom = rule.startTime {
                let parts = custom.split(separator: ":").compactMap { Int($0) }
                if parts.count == 2, (0...23).contains(parts[0]), (0...59).contains(parts[1]) {
                    time = DateComponents(hour: parts[0], minute: parts[1], second: 0, nanosecond: 0)
                }
            }
        }

        guard let start = calendar.date(bySettingHour: time.hour ?? 0, minute: time.minute ?? 0,
                                        second: time.second ?? 0, of: day),
              calendar.isDate(start, inSameDayAs: day) else { return nil }
        occurrence.start = start
        occurrence.end = start.addingTimeInterval(duration)
        return occurrence
    }

    private func matches(_ day: Date, since originalDay: Date, weekday: Int, calendar: Calendar) -> Bool {
        let days = calendar.dateComponents([.day], from: originalDay, to: day).day ?? 0
        let original = calendar.dateComponents([.year, .month, .day, .weekday], from: originalDay)
        let target = calendar.dateComponents([.year, .month, .day], from: day)
        let years = (target.year ?? 0) - (original.year ?? 0)
        switch type {
        case "daily": return days % interval == 0
        case "weekly", "custom":
            let activeDays = weekdays.isEmpty && type == "weekly" ? [(original.weekday ?? 1) - 1] : weekdays
            return activeDays.contains(weekday) && (days / 7) % interval == 0
        case "monthly":
            let months = years * 12 + (target.month ?? 0) - (original.month ?? 0)
            return months > 0 && months % interval == 0 && target.day == original.day
        case "yearly":
            return years > 0 && years % interval == 0 && target.month == original.month && target.day == original.day
        default: return false
        }
    }
}
