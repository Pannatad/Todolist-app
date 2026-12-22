import Foundation

struct CloudRecord: Decodable {
    let id: String
    let title: String
    let description: String?
    let notes: String?
    let deadline: String?
    let startTime: String?
    let duration: Int?
    let color: String?
    let status: String?
    let completedAt: String?
    let completed: Bool?
    let archived: Bool?
    let recurrence: EventRecurrence?
    let category: String?
    let estimate: Int?
    let steps: [TaskStep]?
    let sessions: [FocusSession]?
    let created: Date?
    let priority: Int?
    let shell: Bool
    let parent: String?
    let sourceTemplate: String?
    let sourceVersion: Int?
    let blockID: String?
    let applicationID: String?

    private enum CodingKeys: String, CodingKey {
        case id, title, description, notes, deadline, duration, color, status, archived
        case subject, category, subtasks, priority, completed
        case estimate = "estimated_time"
        case sessions = "focus_sessions"
        case created = "created_at"
        case itemKind = "item_kind"
        case parent = "parent_item_id"
        case sourceTemplate = "source_template_id"
        case sourceVersion = "source_template_version"
        case blockID = "template_block_id"
        case applicationID = "template_application_id"
        case completedAt = "completed_at"
        case startTime = "start_time"
    }

    init(from decoder: Decoder) throws {
        let row = try decoder.container(keyedBy: CodingKeys.self)
        if let stringID = try? row.decode(String.self, forKey: .id) {
            id = stringID
        } else {
            id = String(try row.decode(Int64.self, forKey: .id))
        }
        title = try row.decode(String.self, forKey: .title)
        description = try row.decodeIfPresent(String.self, forKey: .description)
        notes = try row.decodeIfPresent(String.self, forKey: .notes)
        deadline = try row.decodeIfPresent(String.self, forKey: .deadline)
        startTime = try row.decodeIfPresent(String.self, forKey: .startTime)
        duration = try row.decodeIfPresent(Int.self, forKey: .duration)
        color = try row.decodeIfPresent(String.self, forKey: .color)
        status = try row.decodeIfPresent(String.self, forKey: .status)
        completed = try? row.decode(Bool.self, forKey: .completed)
        completedAt = try row.decodeIfPresent(String.self, forKey: .completedAt)
        archived = try row.decodeIfPresent(Bool.self, forKey: .archived)
        category = try row.decodeIfPresent(String.self, forKey: .subject) ?? row.decodeIfPresent(String.self, forKey: .category)
        estimate = try row.decodeIfPresent(Int.self, forKey: .estimate)
        steps = try row.decodeIfPresent([TaskStep].self, forKey: .subtasks)
        sessions = try? row.decode([FocusSession].self, forKey: .sessions)
        created = try row.decodeIfPresent(String.self, forKey: .created).flatMap(CloudDate.parse)
        priority = try row.decodeIfPresent(Int.self, forKey: .priority)
        shell = try row.decodeIfPresent(String.self, forKey: .itemKind) == "flexible_shell"
        parent = (try? row.decode(String.self, forKey: .parent)) ?? (try? row.decode(Int64.self, forKey: .parent)).map(String.init)
        sourceTemplate = try row.decodeIfPresent(String.self, forKey: .sourceTemplate)
        sourceVersion = try row.decodeIfPresent(Int.self, forKey: .sourceVersion)
        blockID = try row.decodeIfPresent(String.self, forKey: .blockID)
        applicationID = try row.decodeIfPresent(String.self, forKey: .applicationID)
        let rule = try EventRecurrence(from: decoder)
        recurrence = rule.type == "none" ? nil : rule
    }

    func entry(kind: EntryKind, id: UUID) -> PlannerEntry? {
        if kind == .task {
            guard archived != true else { return nil }
            let due = deadline.flatMap { CloudDate.parse($0) }
            return PlannerEntry(id: id, kind: .task, title: title, detail: description ?? "",
                                start: due ?? .distantFuture, end: due ?? .distantFuture, hasDueDate: due != nil,
                                isComplete: completed == true || status == "harvested" || status == "completed" || status == "done" || completedAt != nil,
                                category: category, estimate: estimate, subtasks: steps, sessions: sessions, created: created)
        }
        guard let start = startTime.flatMap({ CloudDate.parse($0) }) else { return nil }
        return PlannerEntry(id: id, kind: .event, title: title, detail: notes ?? "", start: start,
                            end: start.addingTimeInterval(Double(max(1, duration ?? 60)) * 60),
                            energy: Energy.allCases.first { $0.cloudColor == color?.lowercased() } ?? .neutral,
                            recurrence: recurrence, category: category, created: created, priority: priority,
                            shell: shell, parent: parent, sourceTemplate: sourceTemplate, sourceVersion: sourceVersion,
                            blockID: blockID, applicationID: applicationID)
    }
}

enum CloudDate {
    static func parse(_ text: String) -> Date? {
        if text.count == 10 {
            let parts = text.split(separator: "-").compactMap { Int($0) }
            guard parts.count == 3 else { return nil }
            return Calendar(identifier: .gregorian).date(from: DateComponents(
                year: parts[0], month: parts[1], day: parts[2], hour: 12))
        }
        return (try? Date.ISO8601FormatStyle(includingFractionalSeconds: true).parse(text))
            ?? (try? Date.ISO8601FormatStyle().parse(text))
    }

    static func dayKey(_ date: Date, timeZone: TimeZone) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }
}

extension Energy {
    var cloudColor: String {
        switch self {
        case .fulfilling: return "#22c55e"
        case .neutral: return "#eab308"
        case .draining: return "#ef4444"
        }
    }
}

extension PlannerEntry {
    func cloudChanges(from original: PlannerEntry?) -> [String: Any] {
        var values: [String: Any] = [:]
        if original?.title != title { values["title"] = title }
        if original?.detail != detail {
            values[kind == .task ? "description" : "notes"] = detail.isEmpty ? NSNull() : detail
        }

        if category != original?.category {
            values[kind == .task ? "subject" : "category"] = category as Any? ?? NSNull()
        }
        if kind == .task {
            if estimate != original?.estimate { values["estimated_time"] = estimate as Any? ?? NSNull() }
            if steps != (original?.steps ?? []) { values["subtasks"] = steps.jsonValue }
            if sessions != original?.sessions { values["focus_sessions"] = (sessions ?? []).jsonValue }
            if original?.hasDueDate != hasDueDate || (hasDueDate && original?.start != start) {
                values["deadline"] = hasDueDate ? start.ISO8601Format() : NSNull()
            }
            if original?.isComplete != isComplete {
                values["status"] = isComplete ? "harvested" : "growing"
                values["completed_at"] = isComplete ? Date.now.ISO8601Format() : NSNull()
            }
            if original == nil { values["difficulty"] = "easy" }
        } else {
            if priority != original?.priority { values["priority"] = priority ?? 2 }
            if shell != original?.shell { values["item_kind"] = shell == true ? "flexible_shell" : "event" }
            if parent != original?.parent { values["parent_item_id"] = parent as Any? ?? NSNull() }
            if original == nil {
                values["source_template_id"] = sourceTemplate
                values["source_template_version"] = sourceVersion
                values["template_block_id"] = blockID
                values["template_application_id"] = applicationID
            }
            if recurrence != original?.recurrence {
                let rule = recurrence ?? EventRecurrence(type: "none")
                values["recurrence_type"] = rule.type
                values["recurrence_interval"] = rule.interval
                values["recurrence_days_of_week"] = rule.weekdays
                values["recurrence_end_date"] = rule.endDate as Any? ?? NSNull()
                values["recurrence_exceptions"] = rule.exceptions
                values["recurrence_overrides"] = rule.overrides.jsonValue
            }
            if original?.start != start { values["start_time"] = start.ISO8601Format() }
            let duration = max(1, Int((end.timeIntervalSince(start) / 60).rounded()))
            if original.map({ $0.end.timeIntervalSince($0.start) }) != end.timeIntervalSince(start) {
                values["duration"] = duration
            }
            if original?.energy != energy { values["color"] = energy.cloudColor }
        }
        return values
    }
}

extension Encodable {
    var jsonValue: Any? {
        guard let data = try? JSONEncoder().encode(self) else { return nil }
        return try? JSONSerialization.jsonObject(with: data)
    }
}
