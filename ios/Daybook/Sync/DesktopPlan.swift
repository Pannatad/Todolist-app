import Foundation

// top_tasks is a JSON array owned by the desktop editor. Keep the original
// dictionaries so changing one slot never removes estimates, IDs or extra fields.
struct DesktopPlan {
    typealias Row = [String: Any]
    let day: String
    let version: String
    let slots: [Row]

    static func decode(_ data: Data) throws -> [DesktopPlan] {
        guard let rows = try JSONSerialization.jsonObject(with: data) as? [Row] else {
            throw PlannerSyncError.response
        }
        return try rows.map { row in
            guard let day = row["day"] as? String, let version = row["updated_at"] as? String,
                  let slots = row["top_tasks"] as? [Row] else { throw PlannerSyncError.response }
            return DesktopPlan(day: day, version: version, slots: slots)
        }
    }

    var priorities: [Int: DayPriority] {
        var values = [Int: DayPriority]()
        for (index, slot) in slots.prefix(3).enumerated() {
            let title = slot["title"] as? String ?? ""
            let taskID = (slot["taskId"] as? String) ?? (slot["taskId"] as? NSNumber)?.stringValue
            guard taskID != nil || !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { continue }
            let steps = (slot["subtasks"] as? [Row] ?? []).filter(Self.hasText)
            let done = steps.isEmpty ? slot["done"] as? Bool == true : steps.allSatisfy { $0["done"] as? Bool == true }
            values[index + 1] = DayPriority(title: title, isComplete: done, taskID: taskID, version: version)
        }
        return values
    }

    private static func hasText(_ step: Row) -> Bool {
        !(step["title"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    static func editing(_ original: DesktopPlan?, rank: Int, value: DayPriority?) -> [Row] {
        var rows = original?.slots ?? []
        while rows.count < 3 { rows.append(["id": "slot-\(rows.count + 1)", "title": "", "done": false]) }
        var slot = rows[rank - 1]
        if let value {
            slot["title"] = String(value.title.prefix(200))
            if original?.priorities[rank]?.isComplete != value.isComplete {
                var steps = slot["subtasks"] as? [Row] ?? []
                let saved = Set(slot["undoSteps"] as? [String] ?? [])
                let checked = steps.filter { $0["done"] as? Bool == true }.compactMap { $0["id"] as? String }
                slot["undoSteps"] = value.isComplete ? checked as Any : NSNull()
                for i in steps.indices where Self.hasText(steps[i]) {
                    steps[i]["done"] = value.isComplete || saved.contains(steps[i]["id"] as? String ?? "")
                }
                if !value.isComplete && steps.filter(Self.hasText).allSatisfy({ $0["done"] as? Bool == true }) {
                    for i in steps.indices { steps[i]["done"] = false }
                }
                slot["subtasks"] = steps
                slot["done"] = value.isComplete
            }
        } else {
            slot = ["id": slot["id"] as? String ?? "slot-\(rank)", "title": "", "done": false]
        }
        rows[rank - 1] = slot
        return rows
    }
}
