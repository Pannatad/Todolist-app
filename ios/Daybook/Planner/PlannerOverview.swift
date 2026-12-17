import Foundation
import WidgetKit

extension PlannerStore {
    private func reloadPlannerWidgets() {
        WidgetCenter.shared.reloadTimelines(ofKind: Overview.kind)
        WidgetCenter.shared.reloadTimelines(ofKind: Overview.nextKind)
    }

    private var overviewOwner: String { account?.id.uuidString ?? "guest" }

    func publishOverview(now: Date = .now) {
        guard let file = Overview.file else { return }
        let previous = Overview.read()
        if account != nil && lastSynced == nil {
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
            return Overview.Day(start: date, events: events(on: date, calendar: calendar).map {
                Overview.Event(title: $0.title, start: $0.start, end: $0.end)
            })
        }
        let cutoff = calendar.date(byAdding: .day, value: 3, to: today) ?? now
        let items = tasks.filter { !$0.isComplete && (!$0.hasDueDate || $0.start < cutoff) }
            .map { Overview.Item(id: identifier(for: $0), title: $0.title, due: $0.hasDueDate ? $0.start : nil) }
        let overview = Overview(owner: overviewOwner, days: days, tasks: items)
        guard previous != overview else { return }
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
