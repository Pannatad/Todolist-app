import AppIntents
import Foundation
import WidgetKit

struct Overview: Codable, Equatable {
    struct Event: Codable, Hashable {
        let title: String
        let start: Date
        let end: Date
    }
    struct Item: Codable, Equatable {
        let id: String
        let title: String
        let due: Date?
    }
    struct Day: Codable, Equatable {
        let start: Date
        let events: [Event]
        var priority: String?
        var priorityToken: String?
        var prioritiesDone: Bool?
        var attentionIDs: [String]?
    }
    let owner: String
    let days: [Day]
    let tasks: [Item]

    static let kind = "DaybookDailyOverview"
    static let focusKind = "DaybookSchedulePriority"
    static let nextKind = "DaybookUpNext"
    static var file: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.com.pannatad.daybook")?
            .appendingPathComponent("overview.json")
    }

    static func read() -> Overview? {
        guard let file, let data = try? Data(contentsOf: file) else { return nil }
        return try? JSONDecoder().decode(Self.self, from: data)
    }

    func day(at date: Date) -> Day? {
        days.first { $0.start == Calendar.current.startOfDay(for: date) }
    }

    func checklist(at date: Date) -> [Item] {
        if let ids = day(at: date)?.attentionIDs {
            return ids.compactMap { id in tasks.first { $0.id == id } }
        }
        guard let end = Calendar.current.dateInterval(of: .day, for: date)?.end else { return [] }
        return tasks.filter { ($0.due ?? .distantPast) < end }
    }
}

// Run in Daybook so the widget never needs access to login credentials.
struct CompleteOverviewTask: LiveActivityIntent {
    static var title: LocalizedStringResource = "Complete Daybook task"
    static var isDiscoverable: Bool { false }
    @Parameter(title: "Account") var owner: String
    @Parameter(title: "Task") var taskID: String

    init() {}
    init(owner: String, taskID: String) {
        self.owner = owner
        self.taskID = taskID
    }

    @MainActor func perform() async throws -> some IntentResult {
        #if !WIDGET_EXTENSION
        await PlannerStore.shared.completeFromWidget(owner: owner, id: taskID)
        #endif
        return .result()
    }
}

struct CompleteOverviewPriority: LiveActivityIntent {
    static var title: LocalizedStringResource = "Complete Daybook priority"
    static var isDiscoverable: Bool { false }
    static var openAppWhenRun: Bool { false }
    @Parameter(title: "Account") var owner: String
    @Parameter(title: "Priority") var token: String

    init() {}
    init(owner: String, token: String) {
        self.owner = owner
        self.token = token
    }

    @MainActor func perform() async throws -> some IntentResult {
        #if !WIDGET_EXTENSION
        await PlannerStore.shared.completePriorityFromWidget(owner: owner, token: token)
        await PlannerStore.shared.refreshDayActivity()
        #endif
        return .result()
    }
}
