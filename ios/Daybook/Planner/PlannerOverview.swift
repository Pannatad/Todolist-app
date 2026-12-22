import Foundation
import CryptoKit
import WidgetKit

extension PlannerStore {
    private func reloadPlannerWidgets() {
        WidgetCenter.shared.reloadTimelines(ofKind: Overview.focusKind)
        WidgetCenter.shared.reloadTimelines(ofKind: Overview.kind)
        WidgetCenter.shared.reloadTimelines(ofKind: Overview.nextKind)
    }

    var overviewOwner: String { account?.id.uuidString ?? "guest" }

    private func topPriority(on day: Date) -> (rank: Int, value: DayPriority, token: String)? {
        let slots = priorities(on: day)
        for rank in 1...3 {
            guard let value = slots[rank], !value.isComplete else { continue }
            // Older priorities have no revision until their first edit.
            let revision: String
            if let version = value.version {
                let identity = [version, value.taskID ?? "", value.title].joined(separator: "|")
                revision = Data(SHA256.hash(data: Data(identity.utf8))).base64EncodedString()
            } else {
                revision = value.revision?.uuidString ?? "legacy"
            }
            return (rank, value, "\(day.timeIntervalSince1970)-\(rank)-\(revision)")
        }
        return nil
    }

    func completePriorityFromWidget(owner: String, token: String, now: Date = .now) async {
        guard owner == overviewOwner else { return }
        if account != nil {
            if !isWorking { await refresh() }
            guard syncError == nil else { return }
        }
        let day = Calendar.current.startOfDay(for: now)
        guard owner == overviewOwner, let current = topPriority(on: day),
              current.token == token else { return }
        var changed = current.value
        changed.isComplete = true
        if let id = account?.id {
            await saveDesktopPriority(changed, at: current.rank, on: day, owner: id, previous: current.value)
        } else {
            setPriority(changed, at: current.rank, on: day)
        }
    }

    private func overviewDay(start: Date, events: [Overview.Event]) -> Overview.Day {
        let pending = topPriority(on: start)
        return Overview.Day(start: start, events: events, priority: pending?.value.title,
                            priorityToken: pending?.token,
                            prioritiesDone: pending == nil && !priorities(on: start).isEmpty)
    }

    func publishOverview(now: Date = .now) {
        cacheDesktopPriorities()
        defer { Task { await self.refreshDayActivity() } }
        guard let file = Overview.file else { return }
        let previous = Overview.read()
        if account != nil && lastSynced == nil {
            // A cold start must not replace cached cloud data with empty local lists.
            if previous?.owner != overviewOwner {
                try? FileManager.default.removeItem(at: file)
                reloadPlannerWidgets()
            }
            return
        }

        let calendar = Calendar.current
        let today = calendar.startOfDay(for: now)
        let days = (0..<3).compactMap { offset -> Overview.Day? in
            guard let date = calendar.date(byAdding: .day, value: offset, to: today) else { return nil }
            var day = overviewDay(start: date, events: events(on: date, calendar: calendar).map {
                Overview.Event(title: $0.title, start: $0.start, end: $0.end)
            })
            if account != nil {
                day.attentionIDs = attentionTasks(on: date).filter { !$0.isComplete }.map { identifier(for: $0) }
            }
            return day
        }
        let attentionIDs = Set(days.flatMap { $0.attentionIDs ?? [] })
        let cutoff = calendar.date(byAdding: .day, value: 3, to: today) ?? now
        let items = tasks.filter { !$0.isComplete && (!$0.hasDueDate || $0.start < cutoff || attentionIDs.contains(identifier(for: $0))) }
            .map { Overview.Item(id: identifier(for: $0), title: $0.title, due: $0.hasDueDate ? $0.start : nil) }
        let overview = Overview(owner: overviewOwner, days: days, tasks: items)
        guard previous != overview else { return }
        writeOverview(overview, to: file)
    }

    private func writeOverview(_ overview: Overview, to file: URL) {
        do {
            try JSONEncoder().encode(overview).write(to: file, options: .atomic)
        } catch {
            try? FileManager.default.removeItem(at: file)
        }
        reloadPlannerWidgets()
    }

    func completeFromWidget(owner: String, id: String) async {
        guard owner == overviewOwner else { return }
        // A second tap can arrive while the first task is still saving.
        for _ in 0..<40 {
            if !isWorking { break }
            do { try await Task.sleep(for: .milliseconds(100)) }
            catch { return }
        }
        guard owner == overviewOwner, !isWorking else { return }
        if account != nil && lastSynced == nil { await refresh() }
        guard owner == overviewOwner, !isWorking,
              let original = tasks.first(where: { identifier(for: $0) == id }),
              !original.isComplete else { return }
        var updated = original
        updated.isComplete = true
        _ = await save(updated, original: original, accountID: account?.id)
    }
}
