import Foundation

struct DayHighlight {
    let label: String
    let title: String
    let detail: String?
    let openTasks: Int
    let eventCount: Int

    // Events are already expanded for this day, including repeated and overnight events.
    init(day: Date, now: Date, events: [PlannerEntry], tasks: [PlannerEntry], calendar: Calendar) {
        let start = calendar.startOfDay(for: day)
        let tomorrow = calendar.date(byAdding: .day, value: 1, to: start) ?? start
        let cutoff = calendar.date(byAdding: .day, value: 3, to: tomorrow) ?? tomorrow
        let today = calendar.isDate(day, inSameDayAs: now)
        let pending = tasks.filter { $0.hasDueDate && !$0.isComplete && $0.start >= start && $0.start < cutoff }
        let due = pending.filter { $0.start < tomorrow }
        openTasks = due.count
        eventCount = events.count

        func preferred(_ a: PlannerEntry, _ b: PlannerEntry) -> Bool {
            if (a.priority ?? 2) != (b.priority ?? 2) { return (a.priority ?? 2) > (b.priority ?? 2) }
            return a.start < b.start
        }
        let relevant = events.filter { !today || $0.end > now }
        if let event = relevant.min(by: preferred) {
            label = today && event.start <= now ? "Happening now" : "On the schedule"
            title = event.title
            detail = event.timeRange
        } else if let task = due.min(by: preferred) {
            label = today ? "Due today" : "Due this day"
            title = task.title
            detail = calendar.startOfDay(for: task.start) == task.start ? nil : task.start.formatted(.dateTime.hour().minute())
        } else if let event = events.min(by: preferred) {
            label = "Earlier today"
            title = event.title
            detail = event.timeRange
        } else if let task = pending.min(by: { $0.start < $1.start }) {
            label = "Due soon"
            title = task.title
            detail = task.start.formatted(.dateTime.weekday().month().day())
        } else {
            label = "At a glance"
            title = "Clear day"
            detail = nil
        }
    }
}
