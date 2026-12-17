import Foundation

struct LearningPath: Decodable {
    struct Slot: Decodable {
        let day: Int
        let start: String
        let end: String
        let startDate: String?
        let endDate: String?
    }
    let name: String
    let archived: Bool?
    let timetable: [Slot]?

    func events(_ day: Date) -> [PlannerEntry] {
        guard archived != true else { return [] }
        let key = CloudDate.dayKey(day, timeZone: .current)
        return (timetable ?? []).compactMap { slot in
            guard Calendar.current.component(.weekday, from: day) == slot.day + 1,
                  slot.startDate.map({ $0.isEmpty || key >= $0 }) ?? true,
                  slot.endDate.map({ $0.isEmpty || key <= $0 }) ?? true,
                  let start = day.at(slot.start), let end = day.at(slot.end) else { return nil }
            return PlannerEntry(kind: .event, title: name, start: start, end: max(end, start.addingTimeInterval(900)),
                                energy: .fulfilling, category: name, isLearning: true)
        }
    }
}

struct DayTemplate: Codable, Identifiable {
    var id = UUID()
    var name = ""
    var blocks: [PlanBlock] = []
    var version: Int? = 1
}

struct PlanBlock: Codable {
    var id: String?
    var title: String
    var startTime: String
    var duration: Int
    var category: String?
    var color: String?
    var notes: String?
    var priority: Int?
    var kind: String?
    var children: [PlanBlock]?

    init(_ entry: PlannerEntry) {
        id = entry.blockID ?? entry.id.uuidString
        title = entry.title
        startTime = entry.clock
        duration = entry.duration
        category = entry.category
        color = entry.energy.cloudColor
        notes = entry.detail
        priority = entry.priority
        kind = entry.shell == true ? "flexible_shell" : "event"
    }

    func event(on day: Date) -> PlannerEntry? {
        guard let start = day.at(startTime), duration > 0 && duration <= 1440 else { return nil }
        return PlannerEntry(kind: .event, title: title, detail: notes ?? "", start: start,
                            end: start.addingTimeInterval(Double(duration) * 60),
                            energy: Energy.allCases.first { $0.cloudColor == color } ?? .neutral,
                            category: category, priority: priority, shell: kind == "flexible_shell", blockID: id)
    }
}

enum DayPlacement {
    static func resolve(_ events: [PlannerEntry], around existing: [PlannerEntry], shift: Bool) -> [PlannerEntry] {
        var occupied = existing
        var result: [PlannerEntry] = []
        for var event in events.filter({ $0.parent == nil }).sorted(by: { $0.start < $1.start }) {
            let initial = event.start
            let length = event.end.timeIntervalSince(initial)
            let limit = Calendar.current.startOfDay(for: initial).shifted(days: 1)
            while let overlap = occupied.first(where: { $0.start < event.end && $0.end > event.start }) {
                guard shift else { break }
                event.start = overlap.end
                event.end = event.start.addingTimeInterval(length)
            }
            if event.end > limit || occupied.contains(where: { $0.start < event.end && $0.end > event.start }) { continue }
            occupied.append(event)
            result.append(event)
            let offset = event.start.timeIntervalSince(initial)
            for var child in events where child.parent == event.id.uuidString {
                child.start = child.start.addingTimeInterval(offset)
                child.end = child.end.addingTimeInterval(offset)
                result.append(child)
            }
        }
        return result
    }
}
