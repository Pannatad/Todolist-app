import Foundation
import Combine

enum EntryKind: String, Codable, CaseIterable, Identifiable {
    case task, event

    var id: Self { self }
    var title: String { rawValue.capitalized }
}

enum Energy: String, Codable, CaseIterable, Identifiable {
    case fulfilling, neutral, draining

    var id: Self { self }
    var title: String { rawValue.capitalized }
}

struct PlannerEntry: Identifiable, Codable {
    var id = UUID()
    var kind: EntryKind
    var title = ""
    var detail = ""
    var start: Date
    var end: Date
    var hasDueDate = true
    var energy: Energy = .neutral
    var isComplete = false
    var recurrence: EventRecurrence?
    var category: String?
    var estimate: Int?
    var subtasks: [TaskStep]?
    var sessions: [FocusSession]?
    var created: Date? = .now
    var priority: Int?
    var shell: Bool?
    var parent: String?
    var sourceTemplate: String?
    var sourceVersion: Int?
    var blockID: String?
    var applicationID: String?
    var isLearning: Bool?

    static func draft(_ kind: EntryKind, date: Date) -> Self {
        let calendar = Calendar.autoupdatingCurrent
        let start = calendar.date(bySettingHour: 9, minute: 0, second: 0, of: date) ?? date
        return Self(kind: kind, start: start, end: start.addingTimeInterval(3600))
    }

    var timeRange: String {
        let format = Date.FormatStyle.dateTime.hour().minute()
        return "\(start.formatted(format)) – \(end.formatted(format))"
    }
}

struct DayPriority: Codable, Equatable {
    var revision: UUID?
    var title: String
    var isComplete = false
    var taskID: String?
    var version: String?
}

@MainActor
final class PlannerStore: ObservableObject {
    static let shared = PlannerStore()
    private static let key = "daybook.entries.v1"
    private static let priorityKey = "daybook.priorities.v1"
    private let defaults: UserDefaults
    private let cloud: PlannerCloud?
    private let sessionStorage: PlannerSessionStorage?
    private var session: PlannerSession?
    private var desktopPlans: [String: DesktopPlan] = [:]
    private var guestEntries: [PlannerEntry] = []
    private var cloudIDs: [EntryKind: [String: UUID]] = [:]
    private var remoteIDs: [UUID: String] = [:]

    @Published private(set) var account: PlannerSession.User?
    @Published private(set) var isWorking = false
    @Published private(set) var lastSynced: Date?
    @Published var syncError: String?

    var cloudAvailable: Bool { cloud != nil }
    @Published private(set) var dailyPriorities: [String: [Int: DayPriority]]
    @Published private(set) var entries: [PlannerEntry]
    @Published private(set) var lastApplication: String?
    private var priorSeries: [PlannerEntry] = []
    @Published private(set) var templates: [DayTemplate] = []
    @Published private(set) var learning: [LearningPath] = []
    private let templateKey = "daybook.templates.v1"
    private(set) var loadFailed = false

    init(defaults: UserDefaults = .standard, now: Date = .now, cloud: PlannerCloud? = .configured()) {
        self.defaults = defaults
        self.cloud = cloud
        sessionStorage = cloud.map {
            PlannerSessionStorage(service: "com.pannatad.daybook.\($0.configuration.url.absoluteString)")
        }
        dailyPriorities = defaults.data(forKey: Self.priorityKey).flatMap {
            try? JSONDecoder().decode([String: [Int: DayPriority]].self, from: $0)
        } ?? [:]
        if let data = defaults.data(forKey: Self.key) {
            do {
                entries = try JSONDecoder().decode([PlannerEntry].self, from: data)
            } catch {
                entries = []
                loadFailed = true
            }
        } else {
            entries = Self.sampleEntries(now: now)
            persistGuestEntries(publish: false)
        }
        guestEntries = entries
        loadLocalTemplates()
        do {
            session = try sessionStorage?.read()
            if let session { showAccount(session.user) }
            publishOverview(now: now)
        } catch {
            syncError = error.localizedDescription
        }
    }

    func priorities(on date: Date) -> [Int: DayPriority] {
        let key = priorityDateKey(date)
        guard account != nil, lastSynced != nil else { return dailyPriorities[key] ?? [:] }
        var resolved = desktopPlans[key]?.priorities ?? [:]
        for (rank, slot) in resolved {
            guard let remote = slot.taskID, let id = cloudIDs[.task]?[remote],
                  let task = entries.first(where: { $0.id == id }) else { continue }
            resolved[rank]?.title = task.title
            resolved[rank]?.isComplete = task.isComplete
        }
        return resolved
    }

    func setPriority(_ priority: DayPriority?, at rank: Int, on date: Date) {
        guard (1...3).contains(rank) else { return }
        if let owner = account?.id {
            let previous = priorities(on: date)[rank]
            Task {
                await saveDesktopPriority(priority, at: rank, on: date, owner: owner, previous: previous)
            }
            return
        }
        let key = priorityDateKey(date)
        var slots = dailyPriorities[key] ?? [:]
        slots[rank] = priority
        slots[rank]?.revision = UUID()
        dailyPriorities[key] = slots.isEmpty ? nil : slots
        if let data = try? JSONEncoder().encode(dailyPriorities) {
            defaults.set(data, forKey: priorityStorageKey)
        }
        publishOverview()
    }

    func saveDesktopPriority(_ priority: DayPriority?, at rank: Int, on date: Date,
                             owner: UUID, previous: DayPriority?) async {
        for _ in 0..<80 {
            if !isWorking { break }
            do { try await Task.sleep(for: .milliseconds(100)) } catch { return }
        }
        guard account?.id == owner, !isWorking else { return }
        if lastSynced == nil { await refresh() }
        guard account?.id == owner, lastSynced != nil else { return }
        guard priorities(on: date)[rank] == previous else {
            syncError = "Your priorities changed on another device. Check the updated list and try again."
            return
        }
        let key = priorityDateKey(date)
        let original = desktopPlans[key]
        if let remote = previous?.taskID, let priority,
           let id = cloudIDs[.task]?[remote], let task = entries.first(where: { $0.id == id }) {
            var changed = task
            changed.title = priority.title
            changed.isComplete = priority.isComplete
            _ = await save(changed, original: task, accountID: owner)
            return
        }
        await performSync { cloud in
            let plan = try await self.withSession(cloud) { session in
                try await cloud.savePriority(priority, rank: rank, day: key, original: original, session: session)
            }
            self.desktopPlans[key] = plan
        }
    }

    private func priorityDateKey(_ date: Date) -> String {
        if account != nil { return CloudDate.dayKey(date, timeZone: .current) }
        let parts = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: date)
        return "\(parts.year ?? 0)-\(parts.month ?? 0)-\(parts.day ?? 0)"
    }

    // Keep a separate cache for cold-start intents. The older device-only
    // priorities stay intact and are never uploaded over the desktop plan.
    func cacheDesktopPriorities() {
        guard account != nil, lastSynced != nil else { return }
        var cache = [String: [Int: DayPriority]]()
        for key in desktopPlans.keys {
            guard let date = CloudDate.parse(key) else { continue }
            cache[key] = priorities(on: date)
        }
        guard cache != dailyPriorities else { return }
        dailyPriorities = cache
        if let data = try? JSONEncoder().encode(cache) { defaults.set(data, forKey: priorityStorageKey) }
    }

    var tasks: [PlannerEntry] {
        entries.filter { $0.kind == .task }.sorted {
            if $0.hasDueDate != $1.hasDueDate { return $0.hasDueDate }
            if $0.start != $1.start { return $0.start < $1.start }
            return $0.id.uuidString < $1.id.uuidString
        }
    }

    // Desktop Today shows the first three unpinned tasks by local due day,
    // then creation time. Undated tasks come before dates beyond tomorrow.
    func attentionTasks(on date: Date, calendar: Calendar = .current) -> [PlannerEntry] {
        let pinned = Set(priorities(on: date).values.compactMap(\.taskID))
        let day = calendar.startOfDay(for: date)
        let afterTomorrow = calendar.date(byAdding: .day, value: 2, to: day) ?? day
        func rank(_ task: PlannerEntry) -> (Int, Date, Date) {
            let group = !task.hasDueDate ? 1 : task.start < afterTomorrow ? 0 : 2
            let due = task.hasDueDate ? calendar.startOfDay(for: task.start) : .distantFuture
            return (group, due, task.created ?? .distantPast)
        }
        let unpinned = tasks.filter { !pinned.contains(identifier(for: $0)) }
        let open = unpinned.filter { !$0.isComplete }.sorted { rank($0) < rank($1) }
        let done = unpinned.filter { $0.isComplete && $0.hasDueDate && calendar.isDate($0.start, inSameDayAs: date) }
        return Array(open.prefix(3)) + done
    }

    func events(on date: Date, calendar: Calendar = .autoupdatingCurrent) -> [PlannerEntry] {
        guard let day = calendar.dateInterval(of: .day, for: date) else { return [] }
        return entries.filter { $0.kind == .event }.compactMap { entry -> PlannerEntry? in
            if let rule = entry.recurrence {
                return rule.occurrence(of: entry, on: day.start, calendar: calendar)
            }
            return entry.start < day.end && entry.end > day.start ? entry : nil
        }.sorted { $0.start < $1.start }
    }

    func identifier(for entry: PlannerEntry) -> String {
        remoteIDs[entry.id] ?? entry.id.uuidString
    }

    func editableEntry(_ entry: PlannerEntry) -> PlannerEntry {
        entries.first { $0.id == entry.id } ?? entry
    }

    func save(_ entry: PlannerEntry, original: PlannerEntry?, accountID: UUID?) async -> Bool {
        guard account?.id == accountID else { return false }
        if account == nil {
            guard !loadFailed else { return false }
            replace(entry)
            persistGuestEntries()
            return true
        }
        return await performSync { cloud in
            // A row deleted on another device must never turn into a new insert.
            let remoteID = self.remoteIDs[entry.id]
            if original != nil && remoteID == nil { throw PlannerSyncError.missingRecord }
            let record = try await self.withSession(cloud) { session in
                try await cloud.save(entry, original: original, remoteID: remoteID, session: session)
            }
            if let record, let saved = record.entry(kind: entry.kind, id: entry.id) {
                self.cloudIDs[entry.kind, default: [:]][record.id] = entry.id
                self.remoteIDs[entry.id] = record.id
                self.replace(saved)
            }
        }
    }

    func toggle(_ id: UUID) {
        guard let original = entries.first(where: { $0.id == id && $0.kind == .task }) else { return }
        var updated = original
        updated.isComplete.toggle()
        let accountID = account?.id
        Task { await save(updated, original: original, accountID: accountID) }
    }

    func delete(_ entry: PlannerEntry, accountID: UUID?) async -> Bool {
        guard account?.id == accountID else { return false }
        if account == nil {
            guard !loadFailed else { return false }
            for index in entries.indices where entries[index].parent == entry.id.uuidString {
                entries[index].parent = nil
            }
            entries.removeAll { $0.id == entry.id }
            persistGuestEntries()
            return true
        }
        return await performSync { cloud in
            guard let remoteID = self.remoteIDs[entry.id] else { throw PlannerSyncError.missingRecord }
            try await self.withSession(cloud) { session in
                try await cloud.delete(entry.kind, remoteID: remoteID, session: session)
            }
            for index in self.entries.indices where self.entries[index].parent == remoteID {
                self.entries[index].parent = nil
            }
            self.entries.removeAll { $0.id == entry.id }
            self.remoteIDs[entry.id] = nil
            self.cloudIDs[entry.kind]?[remoteID] = nil
        }
    }

    func signIn(email: String, password: String) async {
        guard account == nil else { return }
        await performSync { cloud in
            let session = try await cloud.signIn(email: email, password: password)
            try self.sessionStorage?.save(session)
            self.session = session
            self.showAccount(session.user)
            try await self.fetchEntries(cloud)
        }
    }

    func signOut() async {
        // Clear this device even when the server is unreachable.
        await performSync { cloud in
            let session = self.session
            try self.sessionStorage?.clear()
            self.session = nil
            self.showAccount(nil)
            self.publishOverview()
            if let session { try? await cloud.signOut(session) }
        }
    }

    func refresh() async {
        guard account != nil, !isWorking else { return }
        await performSync { cloud in
            try await self.fetchEntries(cloud)
        }
    }

    private func fetchEntries(_ cloud: PlannerCloud) async throws {
        let (tasks, events, days) = try await withSession(cloud) { session in
            async let tasks = cloud.list(.task, session: session)
            async let events = cloud.list(.event, session: session)
            async let days = cloud.dayPlans(session: session)
            return try await (tasks, events, days)
        }

        var newIDs: [EntryKind: [String: UUID]] = [:]
        var newRemoteIDs: [UUID: String] = [:]
        var newEntries: [PlannerEntry] = []
        for (kind, records) in [(EntryKind.task, tasks), (.event, events)] {
            for record in records {
                guard newIDs[kind]?[record.id] == nil else { continue }
                let id = cloudIDs[kind]?[record.id] ?? UUID()
                guard let entry = record.entry(kind: kind, id: id) else { continue }
                newIDs[kind, default: [:]][record.id] = id
                newRemoteIDs[id] = record.id
                newEntries.append(entry)
            }
        }
        desktopPlans = Dictionary(uniqueKeysWithValues: days.map { ($0.day, $0) })
        cloudIDs = newIDs
        remoteIDs = newRemoteIDs
        entries = newEntries
        lastSynced = .now
        try await withSession(cloud) { session in
            async let plans: [DayTemplate] = cloud.extras("schedule_templates", fields: "id,name,blocks,version", session: session)
            async let paths: [LearningPath] = cloud.extras("learning_paths", fields: "name,archived,timetable", session: session)
            if let result = try? await plans { self.templates = result }
            if let result = try? await paths { self.learning = result }
        }
    }

    private func withSession<Result>(_ cloud: PlannerCloud,
                                     action: (PlannerSession) async throws -> Result) async throws -> Result {
        guard let session else { throw PlannerSyncError.sessionExpired }
        if session.expiresAt - Date.now.timeIntervalSince1970 < 60 {
            return try await action(renew(session, cloud: cloud))
        }
        do {
            return try await action(session)
        } catch PlannerSyncError.request(401, _) {
            return try await action(renew(session, cloud: cloud))
        }
    }

    private func renew(_ previous: PlannerSession, cloud: PlannerCloud) async throws -> PlannerSession {
        let fresh = try await cloud.refresh(previous)
        guard fresh.user.id == previous.user.id else { throw PlannerSyncError.sessionExpired }
        // Keep the rotated token in memory even if the Keychain is temporarily unavailable.
        session = fresh
        try sessionStorage?.save(fresh)
        return fresh
    }

    @discardableResult
    private func performSync(_ operation: (PlannerCloud) async throws -> Void) async -> Bool {
        guard let cloud else {
            syncError = PlannerSyncError.configuration.localizedDescription
            return false
        }
        guard !isWorking else { return false }
        isWorking = true
        syncError = nil
        defer {
            isWorking = false
            publishOverview()
        }
        do {
            try await operation(cloud)
            return true
        } catch PlannerSyncError.sessionExpired {
            try? sessionStorage?.clear()
            session = nil
            showAccount(nil)
            syncError = PlannerSyncError.sessionExpired.localizedDescription
        } catch is CancellationError {
            return false
        } catch let error as URLError where error.code == .cancelled {
            return false
        } catch is DecodingError {
            syncError = PlannerSyncError.response.localizedDescription
        } catch {
            syncError = error.localizedDescription
        }
        return false
    }

    private func showAccount(_ user: PlannerSession.User?) {
        lastApplication = nil
        priorSeries = []
        desktopPlans = [:]
        account = user
        learning = []
        templates = []
        if user == nil { loadLocalTemplates() }
        lastSynced = nil
        cloudIDs = [:]
        remoteIDs = [:]
        entries = user == nil ? guestEntries : []
        dailyPriorities = defaults.data(forKey: priorityStorageKey).flatMap {
            try? JSONDecoder().decode([String: [Int: DayPriority]].self, from: $0)
        } ?? [:]
    }

    private var priorityStorageKey: String {
        account.map { "daybook.desktop.v1.\($0.id.uuidString)" } ?? Self.priorityKey
    }

    private func replace(_ entry: PlannerEntry) {
        if let index = entries.firstIndex(where: { $0.id == entry.id }) {
            entries[index] = entry
        } else {
            entries.append(entry)
        }
    }

    private func persistGuestEntries(publish: Bool = true) {
        guestEntries = entries
        guard let data = try? JSONEncoder().encode(entries) else { return }
        defaults.set(data, forKey: Self.key)
        if publish { publishOverview() }
    }

    private static func sampleEntries(now: Date) -> [PlannerEntry] {
        let calendar = Calendar.autoupdatingCurrent
        let day = calendar.startOfDay(for: now)
        let tasks = [
            PlannerEntry(kind: .task, title: "Send project notes", detail: "Work", start: day, end: day),
            PlannerEntry(kind: .task, title: "Review next week’s deadlines", detail: "University", start: day, end: day),
            PlannerEntry(kind: .task, title: "Pack gym bag", detail: "Personal", start: day, end: day, isComplete: true)
        ]
        let events: [(Int, Int, String, String, Energy)] = [
            (9, 75, "Deep work", "Project outline", .draining),
            (12, 45, "Lunch break", "", .fulfilling),
            (16, 60, "Study session", "Library", .neutral)
        ]
        return tasks + events.compactMap { hour, duration, title, detail, energy in
            guard let start = calendar.date(bySettingHour: hour, minute: 0, second: 0, of: day) else { return nil }
            return PlannerEntry(kind: .event, title: title, detail: detail, start: start,
                                end: start.addingTimeInterval(Double(duration) * 60), energy: energy)
        }
    }
}

extension PlannerStore {
    private func loadLocalTemplates() {
        templates = defaults.data(forKey: templateKey).flatMap { try? JSONDecoder().decode([DayTemplate].self, from: $0) } ?? []
    }

    func changeTemplate(_ template: DayTemplate, deleting: Bool = false) async -> Bool {
        let exists = templates.contains { $0.id == template.id }
        if account != nil {
            let success = await performSync { cloud in
                try await self.withSession(cloud) { session in
                    try await cloud.changeTemplate(template, method: deleting ? "DELETE" : exists ? "PATCH" : "POST", session: session)
                }
            }
            guard success else { return false }
        }
        templates.removeAll { $0.id == template.id }
        if !deleting { templates.append(template) }
        if account == nil { defaults.set(try? JSONEncoder().encode(templates), forKey: templateKey) }
        return true
    }

    func linkedSeries(for template: DayTemplate, on date: Date) -> [PlannerEntry] {
        let cutoff = CloudDate.dayKey(date, timeZone: .current)
        let matches = entries.filter {
            $0.sourceTemplate?.lowercased() == template.id.uuidString.lowercased() &&
            $0.applicationID != nil && $0.recurrence != nil && $0.dateKey < cutoff &&
            ($0.recurrence?.endDate ?? cutoff) >= cutoff
        }
        guard let application = matches.max(by: { $0.start < $1.start })?.applicationID else { return [] }
        return matches.filter { $0.applicationID == application }
    }

    private func restorePriorSeries(owner: UUID?) async -> Bool {
        while let item = priorSeries.last {
            guard owner == account?.id, let current = entries.first(where: { $0.id == item.id }) else { return false }
            var restored = current
            restored.recurrence?.endDate = item.recurrence?.endDate
            guard await save(restored, original: current, accountID: owner) else { return false }
            priorSeries.removeLast()
        }
        return true
    }

    func updateFuture(_ drafts: [PlannerEntry], replacing previous: [PlannerEntry], from date: Date, owner: UUID?) async -> Bool {
        let cutoff = CloudDate.dayKey(date, timeZone: .current)
        var proposals = drafts
        for index in proposals.indices {
            let block = proposals[index].blockID
            guard let old = previous.first(where: { $0.blockID == block })?.recurrence else { continue }
            proposals[index].recurrence?.exceptions = old.exceptions.filter { $0 >= cutoff }
            proposals[index].recurrence?.overrides = old.overrides
        }
        guard await applyEvents(proposals, owner: owner) else { return false }
        for item in previous {
            var shortened = item
            shortened.recurrence?.endDate = CloudDate.dayKey(date.shifted(days: -1), timeZone: .current)
            guard await save(shortened, original: item, accountID: owner) else {
                let message = syncError
                if account?.id == owner { await undoDay() }
                syncError = message ?? "Couldn’t update the series. Check your schedule."
                return false
            }
            priorSeries.append(item)
        }
        return true
    }

    func undoDay() async {
        guard let application = lastApplication else { return }
        guard await restorePriorSeries(owner: account?.id) else { return }
        if account != nil {
            let success = await performSync { cloud in
                try await self.withSession(cloud) { session in
                    try await cloud.removeApplication(application, session: session)
                }
            }
            guard success else { return }
        }
        for entry in entries where entry.applicationID?.lowercased() == application.lowercased() {
            if let id = remoteIDs.removeValue(forKey: entry.id) { cloudIDs[.event]?[id] = nil }
        }
        entries.removeAll { $0.applicationID?.lowercased() == application.lowercased() }
        lastApplication = nil
        if account == nil { persistGuestEntries() }
    }

    func applyEvents(_ drafts: [PlannerEntry], owner: UUID?) async -> Bool {
        guard owner == account?.id, !drafts.isEmpty else { return false }
        if account == nil {
            guard !loadFailed else { return false }
            priorSeries = []
            lastApplication = drafts.first?.applicationID
            entries += drafts
            persistGuestEntries()
            return true
        }
        return await performSync { cloud in
            // Supabase assigns numeric IDs. Resolve parent rows before inserting their children.
            let application = drafts.first?.applicationID
            var parents: [String: String] = [:]
            for nested in [false, true] {
                var batch: [PlannerEntry] = []
                for var draft in drafts where (draft.parent != nil) == nested {
                    if let application, let block = draft.blockID,
                       let existing = self.entries.first(where: { $0.applicationID?.lowercased() == application.lowercased() && $0.blockID == block }) {
                        parents[draft.id.uuidString] = self.identifier(for: existing)
                        continue
                    }
                    if let parent = draft.parent {
                        guard let remote = parents[parent] else { throw PlannerSyncError.missingRecord }
                        draft.parent = remote
                    }
                    batch.append(draft)
                }
                if batch.isEmpty { continue }
                let rows = try await self.withSession(cloud) { session in
                    try await cloud.insertEvents(batch, session: session)
                }
                for record in rows {
                    let id = record.blockID.flatMap { key in batch.first { $0.blockID == key }?.id } ?? UUID()
                    guard let item = record.entry(kind: .event, id: id) else { continue }
                    if self.lastApplication != application { self.priorSeries = [] }
                    self.lastApplication = application
                    parents[id.uuidString] = record.id
                    self.cloudIDs[.event, default: [:]][record.id] = id
                    self.remoteIDs[id] = record.id
                    self.replace(item)
                }
            }
        }
    }
}
